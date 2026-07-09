import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, CreditCard, Download, FileText, History, Minus, Plus, Printer, Receipt, Save, Search, Settings, ShoppingCart, Tags, Trash2, Upload, X } from "lucide-react";
import { blankData, clearStoredData, loadData, saveData } from "./storage";
import type { CartItem, Discount, MenuCategory, MenuItem, Order, PaymentMethod, PaymentRow, PaymentStatus, PosData, Promo, ReceiptSize } from "./types";
import { calculateTotals, downloadFile, formatDateLong, isPromoActive, makeOrderNumber, makePreviewNumber, mergeAfterFiveDefaults, parseNumber, readFileDataUrl, readFileText, receiptClass, rupiah, todayInput, uid } from "./utils";
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "./lib/supabaseClient";
import { pullSupabaseToLocal, pushLocalToSupabase } from "./lib/storageAdapter";
import { connectThermalPrinter, directPrintThermal, isDirectThermalSupported } from "./lib/thermalPrinter";
import ThermalReceiptComponent from "./components/ThermalReceipt";

type Page = "pos" | "holds" | "recap" | "history" | "promos" | "menu" | "settings";

const emptyDiscount: Discount = { type: "nominal", amount: 0 };
const paymentMethods: PaymentMethod[] = ["Cash", "QRIS", "Debit", "Transfer", "E-wallet", "Other"];
const receiptSizes: ReceiptSize[] = ["58mm", "80mm"];
const emptyPayment = (method: PaymentMethod = "Cash", amount = 0): PaymentRow => ({ id: uid(), method, amount, note: "" });

function App() {
  const [data, setData] = useState<PosData>(() => loadData());
  const [page, setPage] = useState<Page>("pos");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [menuSearch, setMenuSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuView, setMenuView] = useState<"grid" | "list">("grid");
  const searchRef = useRef<HTMLDivElement>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [globalDiscount, setGlobalDiscount] = useState<Discount>(emptyDiscount);
  const [promoId, setPromoId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [cashierName, setCashierName] = useState("");
  const [note, setNote] = useState("");
  const [payments, setPayments] = useState<PaymentRow[]>([emptyPayment()]);
  const [softOpeningEnabled, setSoftOpeningEnabled] = useState(true);
  const [tagInstagramEnabled, setTagInstagramEnabled] = useState(false);
  const [instagramTagNote, setInstagramTagNote] = useState("");
  const [editingOrderId, setEditingOrderId] = useState("");
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [sampleReceiptOrder, setSampleReceiptOrder] = useState<Order | null>(null);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [draftMessage, setDraftMessage] = useState("");
  const [recapStart, setRecapStart] = useState(todayInput());
  const [recapEnd, setRecapEnd] = useState(todayInput());
  const [historyFilters, setHistoryFilters] = useState({ start: "", end: "", status: "all", method: "all", search: "" });
  const importInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const suppressAutoSaveRef = useRef(false);

  useEffect(() => saveData(data), [data]);

  const activePromo = useMemo(() => data.promos.find((promo) => promo.id === promoId && isPromoActive(promo)), [data.promos, promoId]);
  const totals = useMemo(() => calculateTotals(cart, globalDiscount, activePromo, softOpeningEnabled, tagInstagramEnabled), [cart, globalDiscount, activePromo, softOpeningEnabled, tagInstagramEnabled]);
  const totalPaid = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const remainingAmount = Math.max(0, totals.finalTotal - totalPaid);
  const changeAmount = Math.max(0, totalPaid - totals.finalTotal);
  const primaryPaymentMethod = payments[0]?.method || "Cash";
  const categoryName = (categoryId: string, fallback = "") => data.categories.find((category) => category.id === categoryId)?.name || fallback || "Tanpa Kategori";
  const isLegacyTypeCategory = (name: string) => ["drinks", "drink"].includes(name.trim().toLowerCase());
  const activeCategories = data.categories.filter((category) =>
    category.active &&
    !isLegacyTypeCategory(category.name) &&
    data.menuItems.some((item) => item.active && (item.categoryId === category.id || item.categoryName === category.name))
  );
  const normalizedSearch = menuSearch.trim().toLowerCase();
  const matchesSearch = (item: MenuItem) => {
    if (!normalizedSearch) return true;
    const haystack = `${item.name} ${categoryName(item.categoryId, item.categoryName)} ${item.type}`.toLowerCase();
    return haystack.includes(normalizedSearch);
  };
  const visibleItems = data.menuItems.filter((item) => item.active && (selectedCategory === "all" || item.categoryId === selectedCategory || item.categoryName === categoryName(selectedCategory)) && matchesSearch(item));
  const searchResults = data.menuItems.filter((item) => item.active && matchesSearch(item)).slice(0, 8);
  const heldOrders = data.orders.filter((order) => order.status === "Draft" || order.status === "Hold" || order.status === "Partial");

  const updateData = (next: Partial<PosData>) => setData((current) => ({ ...current, ...next }));

  const resetSale = () => {
    setCart([]);
    setGlobalDiscount(emptyDiscount);
    setPromoId("");
    setCustomerName("");
    setCashierName("");
    setNote("");
    setPayments([emptyPayment()]);
    setSoftOpeningEnabled(true);
    setTagInstagramEnabled(false);
    setInstagramTagNote("");
    setEditingOrderId("");
    setDraftMessage("");
  };

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) setSearchOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSearchOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const addToCart = (item: MenuItem, quantity = 1) => {
    const safeQuantity = Math.max(1, quantity);
    setCart((current) => {
      const existing = current.find((row) => row.menuItemId === item.id);
      if (existing) return current.map((row) => (row.menuItemId === item.id ? { ...row, quantity: row.quantity + safeQuantity } : row));
      return [...current, { id: uid(), menuItemId: item.id, name: item.name, categoryName: categoryName(item.categoryId, item.categoryName), price: item.price, quantity: safeQuantity, discount: emptyDiscount, type: item.type }];
    });
  };

  const patchCart = (id: string, patch: Partial<CartItem>) => setCart((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const removeCart = (id: string) => setCart((current) => {
    const next = current.filter((item) => item.id !== id);
    if (next.length === 0 && editingOrderId) {
      updateData({ orders: data.orders.filter((order) => !(order.id === editingOrderId && order.status === "Draft")) });
      setEditingOrderId("");
    }
    return next;
  });
  const changeCartQuantity = (item: CartItem, quantity: number) => {
    if (quantity < 1) {
      if (confirm(`Hapus ${item.name} dari pesanan?`)) removeCart(item.id);
      return;
    }
    patchCart(item.id, { quantity });
  };

  const buildOrder = (status: PaymentStatus, preview = false, options: { allowTempName?: boolean; silent?: boolean } = {}): Order | null => {
    if (cart.length === 0) {
      if (!options.silent) alert("Tambahkan item terlebih dahulu.");
      return null;
    }
    if ((status === "Hold" || status === "Partial") && !customerName.trim() && !options.allowTempName) {
      if (!options.silent) alert("Nama customer / nama pesanan wajib diisi untuk Hold / Partial.");
      return null;
    }
    const now = new Date().toISOString();
    const existing = data.orders.find((order) => order.id === editingOrderId);
    const orderPayments = payments.filter((payment) => payment.amount > 0 || payment.note.trim());
    const draftName = `Draft Order ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`;
    return {
      id: preview ? `preview-${uid()}` : existing?.id || uid(),
      orderNumber: existing?.orderNumber || (preview ? makePreviewNumber() : makeOrderNumber(data.orders)),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      customerName: customerName.trim() || (options.allowTempName ? draftName : ""),
      cashierName: cashierName.trim(),
      note: note.trim(),
      items: cart,
      globalDiscount,
      promoId: activePromo?.id,
      promoSnapshot: activePromo,
      paymentMethod: primaryPaymentMethod,
      payments: orderPayments,
      totalPaid,
      changeAmount,
      remainingAmount,
      softOpeningEnabled,
      tagInstagramEnabled,
      instagramTagNote: instagramTagNote.trim(),
      status,
      totals,
    };
  };

  const resolvePaymentStatus = (): PaymentStatus => {
    if (totalPaid >= totals.finalTotal && totals.finalTotal > 0) return "Paid";
    if (totalPaid > 0) return "Partial";
    return "Hold";
  };

  const saveOrder = (requestedStatus: PaymentStatus) => {
    suppressAutoSaveRef.current = true;
    const status = requestedStatus === "Paid" ? resolvePaymentStatus() : requestedStatus;
    const order = buildOrder(status);
    if (!order) {
      suppressAutoSaveRef.current = false;
      return;
    }
    const orders = data.orders.some((row) => row.id === order.id) ? data.orders.map((row) => (row.id === order.id ? order : row)) : [order, ...data.orders];
    updateData({ orders });
    resetSale();
    if (status === "Paid" && data.settings.autoOpenReceipt) setReceiptOrder(order);
    if (status === "Hold" || status === "Partial") setPage("holds");
    window.setTimeout(() => { suppressAutoSaveRef.current = false; }, 400);
  };

  const autoSaveDraftNow = (showToast = false) => {
    if (!data.settings.autoSaveUnpaidOrders || cart.length === 0 || suppressAutoSaveRef.current) return;
    const status: PaymentStatus = totalPaid > 0 && totalPaid < totals.finalTotal ? "Partial" : "Draft";
    const order = buildOrder(status, false, { allowTempName: true, silent: true });
    if (!order) return;
    const nextOrders = data.orders.some((row) => row.id === order.id) ? data.orders.map((row) => (row.id === order.id ? order : row)) : [order, ...data.orders];
    const nextData = { ...data, orders: nextOrders };
    setData(nextData);
    setEditingOrderId(order.id);
    saveData(nextData);
    if (showToast) {
      setDraftMessage("Pesanan otomatis disimpan sebagai draft.");
      window.setTimeout(() => setDraftMessage(""), 2200);
    }
    if (isSupabaseConfigured) {
      window.setTimeout(() => pushLocalToSupabase(nextData).catch(() => undefined), 1200);
    }
  };

  useEffect(() => {
    if (!data.settings.autoSaveUnpaidOrders || cart.length === 0 || suppressAutoSaveRef.current) return;
    const timer = window.setTimeout(() => autoSaveDraftNow(false), 2500);
    return () => window.clearTimeout(timer);
  }, [cart, globalDiscount, promoId, customerName, cashierName, note, payments, softOpeningEnabled, tagInstagramEnabled, instagramTagNote, data.settings.autoSaveUnpaidOrders]);

  useEffect(() => {
    const onBeforeUnload = () => {
      if (data.settings.autoSaveUnpaidOrders && cart.length > 0 && !suppressAutoSaveRef.current) autoSaveDraftNow(false);
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [data, cart, globalDiscount, promoId, customerName, cashierName, note, payments, softOpeningEnabled, tagInstagramEnabled, instagramTagNote]);

  const navigatePage = (nextPage: Page) => {
    if (nextPage !== "pos" && cart.length > 0) {
      if (data.settings.autoSaveUnpaidOrders) autoSaveDraftNow(true);
      else {
        if (!confirm("Pesanan belum disimpan. Simpan sebagai hold sebelum pindah halaman?")) return;
        saveOrder("Hold");
        return;
      }
    }
    setPage(nextPage);
  };

  const discardOrder = () => {
    if (!confirm("Buang pesanan ini? Data pesanan tidak akan disimpan.")) return;
    suppressAutoSaveRef.current = true;
    const nextOrders = editingOrderId ? data.orders.filter((order) => !(order.id === editingOrderId && order.status === "Draft")) : data.orders;
    updateData({ orders: nextOrders });
    resetSale();
    window.setTimeout(() => { suppressAutoSaveRef.current = false; }, 400);
  };

  const viewBill = (print = false) => {
    const status: PaymentStatus = totalPaid >= totals.finalTotal && totals.finalTotal > 0 ? "Paid" : totalPaid > 0 ? "Partial" : editingOrderId ? "Hold" : "Unpaid";
    const order = buildOrder(status, true);
    if (!order) return;
    setReceiptOrder(order);
    if (print) setTimeout(() => window.print(), data.settings.printer.autoOpenBillPreview ? 160 : 80);
  };

  const reopenOrder = (order: Order) => {
    setCart(order.items);
    setGlobalDiscount(order.globalDiscount);
    setPromoId(order.promoId || "");
    setCustomerName(order.customerName);
    setCashierName(order.cashierName);
    setNote(order.note);
    setPayments(order.payments?.length ? order.payments : [emptyPayment(order.paymentMethod, order.totalPaid || 0)]);
    setSoftOpeningEnabled(order.softOpeningEnabled);
    setTagInstagramEnabled(order.tagInstagramEnabled);
    setInstagramTagNote(order.instagramTagNote);
    setEditingOrderId(order.id);
    setPage("pos");
  };

  const cancelOrder = (order: Order) => {
    if (!confirm(`Batalkan transaksi ${order.orderNumber}? Data tetap tersimpan di riwayat.`)) return;
    updateData({ orders: data.orders.map((row) => (row.id === order.id ? { ...row, status: "Cancelled", updatedAt: new Date().toISOString() } : row)) });
  };

  const markPaid = (order: Order) => {
    const paid = { ...order, status: "Paid" as const, totalPaid: order.totals.finalTotal, remainingAmount: 0, changeAmount: 0, updatedAt: new Date().toISOString() };
    updateData({ orders: data.orders.map((row) => (row.id === order.id ? paid : row)) });
    setReceiptOrder(paid);
  };

  const exportBackup = () => downloadFile(`after-five-backup-${todayInput()}.json`, JSON.stringify(data, null, 2));

  const makeSampleReceipt = (): Order => {
    const items: CartItem[] = [
      { id: uid(), menuItemId: "sample-black", name: "Black", categoryName: "Coffee", price: 20000, quantity: 1, discount: emptyDiscount, type: "drink" },
      { id: uid(), menuItemId: "sample-matcha", name: "Matcha", categoryName: "Non Coffee", price: 35000, quantity: 1, discount: emptyDiscount, type: "drink" },
    ];
    const sampleTotals = calculateTotals(items, emptyDiscount, undefined, true, false);
    return {
      id: `sample-${uid()}`,
      orderNumber: "TEST-PRINT",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      customerName: "",
      cashierName: "Test",
      note: "Jika tulisan rapi dan tidak kepotong, printer setting sudah benar.",
      items,
      globalDiscount: emptyDiscount,
      paymentMethod: "Cash",
      payments: [{ id: uid(), method: "Cash", amount: sampleTotals.finalTotal, note: "Sample" }],
      totalPaid: sampleTotals.finalTotal,
      changeAmount: 0,
      remainingAmount: 0,
      softOpeningEnabled: true,
      tagInstagramEnabled: false,
      instagramTagNote: "",
      status: "Paid",
      totals: sampleTotals,
    };
  };

  const openSampleReceipt = (print = false) => {
    const sample = makeSampleReceipt();
    setSampleReceiptOrder(sample);
    if (print) setTimeout(() => window.print(), 120);
  };

  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await readFileText(file)) as PosData;
      if (!Array.isArray(parsed.orders) || !parsed.settings) throw new Error("Invalid backup");
      setData(parsed);
      alert("Backup berhasil diimpor.");
    } catch {
      alert("File backup tidak valid.");
    }
  };

  const clearAll = () => {
    const typed = prompt('Ketik "HAPUS SEMUA DATA" untuk mengosongkan POS.');
    if (typed !== "HAPUS SEMUA DATA") return;
    clearStoredData();
    setData(blankData());
    resetSale();
  };

  const restoreDefaultMenu = async () => {
    if (!confirm("Restore After Five Default Menu? Item yang sudah ada tidak akan diduplikasi.")) return;
    const merged = mergeAfterFiveDefaults(data);
    const nextData = { ...data, ...merged };
    setData(nextData);
    setSelectedCategory("all");
    if (isSupabaseConfigured) {
      try {
        await pushLocalToSupabase(nextData);
      } catch (error) {
        alert(error instanceof Error ? `Menu restored locally, but Supabase sync failed: ${error.message}` : "Menu restored locally, but Supabase sync failed.");
      }
    }
  };

  const dateInRange = (value: string, start?: string, end?: string) => {
    const date = value.slice(0, 10);
    if (start && date < start) return false;
    if (end && date > end) return false;
    return true;
  };

  const recapOrders = data.orders.filter((order) => dateInRange(order.createdAt, recapStart, recapEnd));
  const historyOrders = data.orders.filter((order) => {
    const search = historyFilters.search.toLowerCase();
    return (
      dateInRange(order.createdAt, historyFilters.start, historyFilters.end) &&
      (historyFilters.status === "all" || order.status === historyFilters.status) &&
      (historyFilters.method === "all" || order.paymentMethod === historyFilters.method || order.payments?.some((payment) => payment.method === historyFilters.method)) &&
      (!search || order.orderNumber.toLowerCase().includes(search) || order.customerName.toLowerCase().includes(search))
    );
  });

  return (
    <>
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand">
            <span>AF</span>
            <div>
              <strong>AFTER FIVE</strong>
              <small>Cafe POS</small>
            </div>
          </div>
          <nav>
            <NavButton active={page === "pos"} icon={<ShoppingCart />} label="Pesanan" onClick={() => navigatePage("pos")} />
            <NavButton active={page === "holds"} icon={<Save />} label={`Draft / Hold (${heldOrders.length})`} onClick={() => navigatePage("holds")} />
            <NavButton active={page === "recap"} icon={<CalendarDays />} label="Rekap Harian" onClick={() => navigatePage("recap")} />
            <NavButton active={page === "history"} icon={<History />} label="Riwayat" onClick={() => navigatePage("history")} />
            <NavButton active={page === "promos"} icon={<Tags />} label="Promo" onClick={() => navigatePage("promos")} />
            <NavButton active={page === "menu"} icon={<FileText />} label="Menu" onClick={() => navigatePage("menu")} />
            <NavButton active={page === "settings"} icon={<Settings />} label="Pengaturan" onClick={() => navigatePage("settings")} />
          </nav>
        </aside>

        <main className="main">
          {page === "pos" && (
            <section className="pos-grid">
              <div className="panel">
                <div className="panel-head">
                  <div>
                    <h1>Dashboard POS</h1>
                    <p>After Five menu siap dipakai. Tambahkan menu lain di Pengaturan &gt; Menu.</p>
                  </div>
                  {editingOrderId && <button className="ghost" onClick={resetSale}>Batalkan Edit</button>}
                </div>
                <div className="category-tabs">
                  <button className={selectedCategory === "all" ? "active" : ""} onClick={() => setSelectedCategory("all")}>Semua</button>
                  {activeCategories.map((category) => (
                    <button key={category.id} className={selectedCategory === category.id ? "active" : ""} onClick={() => setSelectedCategory(category.id)}>{category.name}</button>
                  ))}
                </div>
                <div className="menu-search" ref={searchRef}>
                  <Search size={18} />
                  <input
                    value={menuSearch}
                    onFocus={() => setSearchOpen(true)}
                    onChange={(event) => {
                      setMenuSearch(event.target.value);
                      setSearchOpen(true);
                    }}
                    placeholder="Cari menu, contoh: matcha, latte, black..."
                  />
                  {menuSearch && <button className="search-clear" onClick={() => { setMenuSearch(""); setSearchOpen(false); }}><X size={16} /></button>}
                  {searchOpen && menuSearch && (
                    <div className="search-results">
                      {searchResults.map((item) => (
                        <button key={item.id} className="search-result" onClick={() => { addToCart(item); setSearchOpen(false); }}>
                          <span><strong>{item.name}</strong><small>{categoryName(item.categoryId, item.categoryName)} • {rupiah(item.price)}</small></span>
                          <b>Tambah</b>
                        </button>
                      ))}
                      {searchResults.length === 0 && <div className="search-empty">Menu tidak ditemukan.</div>}
                    </div>
                  )}
                </div>
                <div className="view-toggle">
                  <button className={menuView === "grid" ? "active" : ""} onClick={() => setMenuView("grid")}>Grid</button>
                  <button className={menuView === "list" ? "active" : ""} onClick={() => setMenuView("list")}>Compact List</button>
                </div>
                <div className={menuView === "grid" ? "menu-grid compact-grid" : "menu-list"}>
                  {visibleItems.map((item) => (
                    <div key={item.id} className={`menu-card ${menuView === "list" ? "list-card" : ""} ${categoryName(item.categoryId, item.categoryName).toLowerCase().replace(/\s+/g, "-")}`}>
                      <div className="menu-card-top">
                        <span className="category-pill">{categoryName(item.categoryId, item.categoryName)}</span>
                      </div>
                      <strong>{item.name}</strong>
                      <b className="menu-price">{rupiah(item.price)}</b>
                      <div className="menu-card-actions">
                        <button className="primary add-menu" onClick={() => addToCart(item)}>Tambah</button>
                      </div>
                    </div>
                  ))}
                  {visibleItems.length === 0 && <EmptyState title="Belum ada menu aktif" text="Tambahkan kategori dan item di halaman Menu." />}
                </div>
              </div>

              <div className="panel cart-panel">
                <div className="panel-head">
                  <h2>Pesanan</h2>
                  <strong>{rupiah(totals.finalTotal)}</strong>
                </div>
                {draftMessage && <div className="draft-toast">{draftMessage}</div>}
                <div className="cart-list">
                  {cart.map((item) => (
                    <div className="cart-row" key={item.id}>
                      <div className="cart-line cart-line-title">
                        <div className="cart-item-main">
                          <strong>{item.name}</strong>
                          <small><span className={`cart-badge ${item.categoryName.toLowerCase().replace(/\s+/g, "-")}`}>{item.categoryName}</span> <span className="cart-badge type">{item.type === "drink" ? "Drink" : "Food"}</span></small>
                        </div>
                        <button className="icon danger" title="Hapus item" onClick={() => removeCart(item.id)}><Trash2 size={16} /></button>
                      </div>
                      <div className="cart-line cart-line-qty">
                        <span className="cart-meta-label">Qty</span>
                        <QuantityStepper value={item.quantity} onChange={(quantity) => changeCartQuantity(item, quantity)} />
                        <span className="cart-price"><b>Harga</b>{rupiah(item.price)}</span>
                      </div>
                      <div className="cart-line cart-line-money">
                        <div className="cart-discount">
                          <span className="cart-meta-label">Diskon</span>
                          {item.discount.amount > 0 ? <span>{item.discount.type === "percentage" ? `${item.discount.amount}%` : rupiah(item.discount.amount)}</span> : <span>-</span>}
                          <details>
                            <summary>Edit Diskon</summary>
                            <DiscountEditor value={item.discount} onChange={(discount) => patchCart(item.id, { discount })} label="Diskon Item" />
                          </details>
                        </div>
                        <strong className="line-total"><span>Total</span>{rupiah(item.price * item.quantity)}</strong>
                      </div>
                    </div>
                  ))}
                  {cart.length === 0 && <EmptyState title="Keranjang kosong" text="Pilih item menu untuk membuat pesanan." />}
                </div>
                <div className="form-grid">
                  <label>Nama Customer / Pesanan<input value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Wajib untuk Hold" /></label>
                  <label>Kasir<input value={cashierName} onChange={(event) => setCashierName(event.target.value)} placeholder="Opsional" /></label>
                  <label>Promo Tambahan<select value={promoId} onChange={(event) => setPromoId(event.target.value)}><option value="">Tanpa promo</option>{data.promos.filter((promo) => isPromoActive(promo) && promo.appliesTo !== "drink" && promo.appliesTo !== "tag-instagram").map((promo) => <option key={promo.id} value={promo.id}>{promo.name} ({promo.code})</option>)}</select></label>
                  <label className="check campaign"><input type="checkbox" checked={softOpeningEnabled} onChange={(event) => setSoftOpeningEnabled(event.target.checked)} /> Soft Opening 10% All Drinks</label>
                  <label className="check campaign"><input type="checkbox" checked={tagInstagramEnabled} onChange={(event) => setTagInstagramEnabled(event.target.checked)} /> Customer tag Instagram + extra 5%</label>
                  <label className="wide">Instagram username / proof note<input value={instagramTagNote} onChange={(event) => setInstagramTagNote(event.target.value)} placeholder="@username / bukti tag" /></label>
                  <label className="wide">Catatan<textarea value={note} onChange={(event) => setNote(event.target.value)} /></label>
                </div>
                <DiscountEditor value={globalDiscount} onChange={setGlobalDiscount} label="Diskon Global" />
                <TotalsBox totals={totals} />
                <div className="payment-box">
                  <div className="quick-pay">
                    <button onClick={() => setPayments([emptyPayment("Cash", totals.finalTotal)])}><CreditCard size={16} /> Full Cash</button>
                    <button onClick={() => setPayments([emptyPayment("QRIS", totals.finalTotal)])}><CreditCard size={16} /> Full QRIS</button>
                    <button onClick={() => setPayments([emptyPayment("Cash"), emptyPayment("QRIS")])}>Split Payment</button>
                  </div>
                  {payments.map((payment) => (
                    <div className="payment-row" key={payment.id}>
                      <label>Payment Method<select value={payment.method} onChange={(event) => setPayments((rows) => rows.map((row) => row.id === payment.id ? { ...row, method: event.target.value as PaymentMethod } : row))}>{paymentMethods.map((method) => <option key={method}>{method}</option>)}</select></label>
                      <label>Nominal Pembayaran<input className="payment-amount" inputMode="numeric" value={payment.amount || ""} placeholder="0" onChange={(event) => setPayments((rows) => rows.map((row) => row.id === payment.id ? { ...row, amount: parseNumber(event.target.value) } : row))} /></label>
                      <label>Reference / note<input value={payment.note} placeholder="Nomor referensi / catatan" onChange={(event) => setPayments((rows) => rows.map((row) => row.id === payment.id ? { ...row, note: event.target.value } : row))} /></label>
                      <div className="payment-remove"><button className="danger" onClick={() => setPayments((rows) => rows.length > 1 ? rows.filter((row) => row.id !== payment.id) : [emptyPayment()])}><Trash2 size={16} /> Remove</button></div>
                    </div>
                  ))}
                  <button onClick={() => setPayments((rows) => [...rows, emptyPayment("QRIS")])}>Tambah Pembayaran</button>
                  <div className="payment-summary">
                    <span>Total Akhir <b>{rupiah(totals.finalTotal)}</b></span>
                    <span>Total Dibayar <b>{rupiah(totalPaid)}</b></span>
                    <span>Sisa Pembayaran <b>{rupiah(remainingAmount)}</b></span>
                    <span>Kembalian <b>{rupiah(changeAmount)}</b></span>
                  </div>
                </div>
                <div className="actions">
                  <button onClick={() => viewBill(false)}>View Bill</button>
                  <button onClick={() => viewBill(true)}><Printer size={16} /> Print Bill</button>
                  <button className="ghost" onClick={discardOrder}>Jangan Simpan</button>
                  <button className="secondary" onClick={() => saveOrder("Hold")}>Hold Order</button>
                  <button className="primary" onClick={() => saveOrder("Paid")}>Bayar & Simpan</button>
                </div>
              </div>
            </section>
          )}

          {page === "holds" && <OrderTable title="Draft / Hold Orders" orders={heldOrders} onView={setDetailOrder} onPrint={setReceiptOrder} onEdit={reopenOrder} onPaid={markPaid} onCancel={cancelOrder} />}
          {page === "history" && (
            <section className="panel">
              <div className="panel-head"><h1>Riwayat Transaksi</h1></div>
              <div className="filters">
                <input type="date" value={historyFilters.start} onChange={(event) => setHistoryFilters({ ...historyFilters, start: event.target.value })} />
                <input type="date" value={historyFilters.end} onChange={(event) => setHistoryFilters({ ...historyFilters, end: event.target.value })} />
                <select value={historyFilters.status} onChange={(event) => setHistoryFilters({ ...historyFilters, status: event.target.value })}><option value="all">Semua Status</option><option>Draft</option><option>Paid</option><option>Hold</option><option>Partial</option><option>Cancelled</option></select>
                <select value={historyFilters.method} onChange={(event) => setHistoryFilters({ ...historyFilters, method: event.target.value })}><option value="all">Semua Metode</option>{paymentMethods.map((method) => <option key={method}>{method}</option>)}</select>
                <input placeholder="Cari order/customer" value={historyFilters.search} onChange={(event) => setHistoryFilters({ ...historyFilters, search: event.target.value })} />
              </div>
              <OrderTable title="" orders={historyOrders} onView={setDetailOrder} onPrint={setReceiptOrder} onEdit={reopenOrder} onPaid={markPaid} onCancel={cancelOrder} />
            </section>
          )}

          {page === "recap" && <RecapPage orders={recapOrders} start={recapStart} end={recapEnd} setStart={setRecapStart} setEnd={setRecapEnd} />}
          {page === "promos" && <PromoPage promos={data.promos} setPromos={(promos) => updateData({ promos })} />}
          {page === "menu" && <MenuPage categories={data.categories} items={data.menuItems} setCategories={(categories) => updateData({ categories })} setItems={(menuItems) => updateData({ menuItems })} onRestoreDefaults={restoreDefaultMenu} />}
          {page === "settings" && (
            <SettingsPage
              data={data}
              setData={setData}
              logoInput={logoInput}
              importInput={importInput}
              onLogo={async (file) => file && updateData({ settings: { ...data.settings, logoDataUrl: await readFileDataUrl(file) } })}
              onExport={exportBackup}
              onImport={importBackup}
              onClear={clearAll}
              onSync={async () => {
                try {
                  await pushLocalToSupabase(data);
                  alert("Local data synced to Supabase.");
                } catch (error) {
                  alert(error instanceof Error ? error.message : "Sync failed.");
                }
              }}
              onPull={async () => {
                try {
                  setData(await pullSupabaseToLocal());
                  alert("Supabase data pulled to local browser.");
                } catch (error) {
                  alert(error instanceof Error ? error.message : "Pull failed.");
                }
              }}
              onConnectPrinter={async () => {
                try {
                  const name = await connectThermalPrinter();
                  setData({ ...data, settings: { ...data.settings, printer: { ...data.settings.printer, lastConnectedPrinterName: name } } });
                  alert(`Printer connected: ${name}`);
                } catch (error) {
                  alert(error instanceof Error ? error.message : "Printer belum bisa connect via browser. Gunakan Browser Print 80mm.");
                }
              }}
              onTestPrint={() => openSampleReceipt(true)}
              onOpenSample={() => openSampleReceipt(false)}
            />
          )}
        </main>
      </div>

      {receiptOrder && (
        <ReceiptModal
          order={receiptOrder}
          settings={data.settings}
          onClose={() => setReceiptOrder(null)}
          onSwitchBrowserPrint={() => setData({ ...data, settings: { ...data.settings, printer: { ...data.settings.printer, profile: "browser-80", receiptWidth: "80mm" } } })}
        />
      )}
      {sampleReceiptOrder && (
        <ReceiptModal
          order={sampleReceiptOrder}
          settings={data.settings}
          onClose={() => setSampleReceiptOrder(null)}
          onSwitchBrowserPrint={() => setData({ ...data, settings: { ...data.settings, printer: { ...data.settings.printer, profile: "browser-80", receiptWidth: "80mm" } } })}
          sampleLabel={`Printer width: ${data.settings.printer.receiptWidth}`}
        />
      )}
      {detailOrder && <DetailModal order={detailOrder} onClose={() => setDetailOrder(null)} onPrint={() => setReceiptOrder(detailOrder)} />}
    </>
  );
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: React.ReactNode; label: string; onClick: () => void }) {
  return <button className={active ? "nav active" : "nav"} onClick={onClick}>{icon}<span>{label}</span></button>;
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="empty"><strong>{title}</strong><span>{text}</span></div>;
}

function DiscountEditor({ value, onChange, label }: { value: Discount; onChange: (discount: Discount) => void; label: string }) {
  return (
    <div className="discount-editor">
      <label>{label}</label>
      <select value={value.type} onChange={(event) => onChange({ ...value, type: event.target.value as Discount["type"] })}>
        <option value="nominal">Rp</option>
        <option value="percentage">%</option>
      </select>
      <input value={value.amount || ""} inputMode="numeric" onChange={(event) => onChange({ ...value, amount: parseNumber(event.target.value) })} placeholder="0" />
    </div>
  );
}

function QuantityStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="qty-stepper">
      <button type="button" onClick={() => onChange(value - 1)}><Minus size={14} /></button>
      <input value={value} inputMode="numeric" onChange={(event) => onChange(Math.max(1, parseNumber(event.target.value)))} />
      <button type="button" onClick={() => onChange(value + 1)}><Plus size={14} /></button>
    </div>
  );
}

function TotalsBox({ totals }: { totals: ReturnType<typeof calculateTotals> }) {
  return (
    <div className="totals">
      <span>Subtotal <b>{rupiah(totals.subtotal)}</b></span>
      <span>Diskon Item <b>-{rupiah(totals.itemDiscount)}</b></span>
      {totals.softOpeningDiscount > 0 && <span>Soft Opening 10% All Drinks <b>-{rupiah(totals.softOpeningDiscount)}</b></span>}
      <span>Diskon Global <b>-{rupiah(totals.globalDiscount)}</b></span>
      <span>Promo Tambahan <b>-{rupiah(totals.promoDiscount)}</b></span>
      {totals.tagInstagramDiscount > 0 && <span>Extra Tag Instagram 5% <b>-{rupiah(totals.tagInstagramDiscount)}</b></span>}
      <strong>Total Akhir <b>{rupiah(totals.finalTotal)}</b></strong>
    </div>
  );
}

function OrderTable({ title, orders, onView, onPrint, onEdit, onPaid, onCancel }: { title: string; orders: Order[]; onView: (order: Order) => void; onPrint: (order: Order) => void; onEdit: (order: Order) => void; onPaid: (order: Order) => void; onCancel: (order: Order) => void }) {
  return (
    <section className="panel">
      {title && <div className="panel-head"><h1>{title}</h1></div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Order</th><th>Tanggal</th><th>Customer</th><th>Status</th><th>Metode</th><th>Total</th><th>Aksi</th></tr></thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <td>{order.orderNumber}</td>
                <td>{new Date(order.createdAt).toLocaleString("id-ID")}</td>
                <td>{order.customerName || "-"}</td>
                <td><span className={`badge ${order.status.toLowerCase()}`}>{order.status}</span></td>
                <td>{order.payments?.length ? order.payments.map((payment) => payment.method).join(" + ") : order.paymentMethod}</td>
                <td>{rupiah(order.totals.finalTotal)}</td>
                <td className="row-actions">
                  <button onClick={() => onView(order)}>Detail</button>
                  <button onClick={() => onPrint(order)}>View Receipt</button>
                  {(order.status === "Draft" || order.status === "Hold" || order.status === "Partial") && <button onClick={() => onEdit(order)}>Edit</button>}
                  {(order.status === "Draft" || order.status === "Hold" || order.status === "Partial") && <button onClick={() => onPaid(order)}>Mark Paid</button>}
                  {order.status !== "Cancelled" && <button className="danger-text" onClick={() => onCancel(order)}>Cancel</button>}
                </td>
              </tr>
            ))}
            {orders.length === 0 && <tr><td colSpan={7}><EmptyState title="Belum ada transaksi" text="Data akan muncul setelah pesanan disimpan." /></td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ReceiptModal({ order, settings, onClose, onSwitchBrowserPrint, sampleLabel }: { order: Order; settings: PosData["settings"]; onClose: () => void; onSwitchBrowserPrint: () => void; sampleLabel?: string }) {
  const [directMessage, setDirectMessage] = useState("");
  const [printWidth, setPrintWidth] = useState<"58mm" | "80mm">(settings.printer.receiptWidth);
  const canBrowserPrint = typeof window !== "undefined" && typeof window.print === "function";
  const browserPrint = (width: "58mm" | "80mm") => {
    if (!canBrowserPrint) {
      setDirectMessage("Browser print tidak tersedia di browser ini. Gunakan Chrome Android atau Android print bridge.");
      return;
    }
    setPrintWidth(width);
    window.setTimeout(() => window.print(), 60);
  };
  return (
    <div className="modal">
      <div className="modal-card receipt-modal">
        <div className="modal-actions thermal-actions no-print">
          <button className="primary" disabled={!canBrowserPrint} onClick={() => browserPrint("80mm")}><Printer size={16} /> Print 80mm</button>
          <button disabled={!canBrowserPrint} onClick={() => browserPrint("58mm")}><Printer size={16} /> Print 58mm</button>
          <button onClick={() => browserPrint(settings.printer.receiptWidth)}><Printer size={16} /> Test Print</button>
          {isDirectThermalSupported() && (
            <button className="experimental-print" onClick={async () => {
              try {
                await directPrintThermal(order, settings);
              } catch (error) {
                setDirectMessage(error instanceof Error ? error.message : "Direct Bluetooth belum cocok di browser ini. Gunakan Print 80mm.");
                window.setTimeout(() => browserPrint("80mm"), 300);
              }
            }}>Coba Direct Bluetooth</button>
          )}
          <button onClick={onClose}>Close</button>
        </div>
        {!isDirectThermalSupported() && <p className="printer-note no-print">Direct print belum didukung di browser ini. Gunakan Browser Print.</p>}
        {directMessage && (
          <div className="printer-note printer-warning no-print">
            <p>{directMessage}</p>
            <button disabled={!canBrowserPrint} onClick={() => { onSwitchBrowserPrint(); browserPrint("80mm"); }}>Switch to Browser Print</button>
          </div>
        )}
        <ThermalReceiptComponent order={order} settings={settings} sampleLabel={sampleLabel} widthOverride={printWidth} />
      </div>
    </div>
  );
}

function ThermalReceipt({ order, settings, sampleLabel }: { order: Order; settings: PosData["settings"]; sampleLabel?: string }) {
  const show = settings.receiptVisibility;
  const printer = settings.printer;
  const statusText = order.status === "Paid" ? "PAID" : order.status === "Partial" ? "PARTIAL" : order.status === "Hold" || order.status === "Draft" ? "BELUM LUNAS" : "BELUM LUNAS";
  return (
    <div className={`thermal-print-area thermal-${printer.receiptWidth === "58mm" ? "58" : "80"}`}>
      <div className={`receipt thermal-receipt ${printer.density}`}>
        {show.logo && printer.showThermalLogo && settings.logoDataUrl && <img className="receipt-logo" src={settings.logoDataUrl} alt="Logo" />}
        {show.cafeName && <h2>{settings.cafeName || "AFTER FIVE"}</h2>}
        {order.orderNumber === "TEST-PRINT" && <p className="receipt-test-title">TEST PRINT</p>}
        {sampleLabel && <p>{sampleLabel}</p>}
        {printer.showThermalContact && show.instagram && settings.instagram && <p>Instagram: {settings.instagram}</p>}
        {printer.showThermalContact && show.contact && settings.contact && <p>WA/Kontak: {settings.contact}</p>}
        {show.address && settings.address && <p>{settings.address}</p>}
        <hr />
        {printer.showQrOrderNumber && <p>No: {order.orderNumber}</p>}
        <p className={`receipt-status ${order.status.toLowerCase()}`}>{statusText}</p>
        <p>{new Date(order.createdAt).toLocaleString("id-ID")}</p>
        {order.customerName && <p>Pesanan: {order.customerName}</p>}
        {show.cashier && order.cashierName && <p>Kasir: {order.cashierName}</p>}
        {show.paymentMethod && <p>Status: {order.status}</p>}
        <hr />
        {order.items.map((item) => (
          <div className="thermal-item" key={item.id}>
            <span>{item.name}</span>
            <div className="receipt-line"><small>{item.quantity} x {rupiah(item.price)}</small><b>{rupiah(item.price * item.quantity)}</b></div>
          </div>
        ))}
        <hr />
        <div className="receipt-line"><span>Subtotal</span><b>{rupiah(order.totals.subtotal)}</b></div>
        {show.discounts && <div className="receipt-line"><span>Diskon Item</span><b>-{rupiah(order.totals.itemDiscount)}</b></div>}
        {show.discounts && order.totals.softOpeningDiscount > 0 && <div className="receipt-line"><span>Soft Opening 10% All Drinks</span><b>-{rupiah(order.totals.softOpeningDiscount)}</b></div>}
        {show.discounts && <div className="receipt-line"><span>Diskon Global</span><b>-{rupiah(order.totals.globalDiscount)}</b></div>}
        {show.discounts && <div className="receipt-line"><span>Promo Tambahan</span><b>-{rupiah(order.totals.promoDiscount)}</b></div>}
        {show.discounts && order.totals.tagInstagramDiscount > 0 && <div className="receipt-line"><span>Extra Tag Instagram 5%</span><b>-{rupiah(order.totals.tagInstagramDiscount)}</b></div>}
        <div className="receipt-total"><span>Total</span><b>{rupiah(order.totals.finalTotal)}</b></div>
        {order.instagramTagNote && <p>IG proof: {order.instagramTagNote}</p>}
        {!!order.payments?.length && (
          <>
            <hr />
            <p>Payment</p>
            {order.payments.map((payment) => <div className="receipt-line" key={payment.id}><span>{payment.method}{payment.note ? ` - ${payment.note}` : ""}</span><b>{rupiah(payment.amount)}</b></div>)}
            <div className="receipt-line"><span>Total Dibayar</span><b>{rupiah(order.totalPaid)}</b></div>
            <div className="receipt-line"><span>Sisa</span><b>{rupiah(order.remainingAmount)}</b></div>
            <div className="receipt-line"><span>Kembalian</span><b>{rupiah(order.changeAmount)}</b></div>
          </>
        )}
        {order.note && <p>Catatan: {order.note}</p>}
        {show.footerNote && settings.footerNote && <p className="thanks">{settings.footerNote}</p>}
      </div>
    </div>
  );
}

function DetailModal({ order, onClose, onPrint }: { order: Order; onClose: () => void; onPrint: () => void }) {
  return (
    <div className="modal no-print">
      <div className="modal-card">
        <div className="panel-head"><h2>{order.orderNumber}</h2><button onClick={onClose}>Tutup</button></div>
        <TotalsBox totals={order.totals} />
        <div className="table-wrap"><table><tbody>{order.items.map((item) => <tr key={item.id}><td>{item.name}</td><td>{item.quantity}</td><td>{rupiah(item.price)}</td><td>{rupiah(item.price * item.quantity)}</td></tr>)}</tbody></table></div>
        <button className="primary" onClick={onPrint}>View Receipt</button>
      </div>
    </div>
  );
}

function RecapPage({ orders, start, end, setStart, setEnd }: { orders: Order[]; start: string; end: string; setStart: (value: string) => void; setEnd: (value: string) => void }) {
  const paid = orders.filter((order) => order.status === "Paid");
  const totals = paid.reduce((acc, order) => ({
    gross: acc.gross + order.totals.subtotal,
    item: acc.item + order.totals.itemDiscount,
    soft: acc.soft + order.totals.softOpeningDiscount,
    global: acc.global + order.totals.globalDiscount,
    promo: acc.promo + order.totals.promoDiscount,
    tag: acc.tag + order.totals.tagInstagramDiscount,
    net: acc.net + order.totals.finalTotal,
  }), { gross: 0, item: 0, soft: 0, global: 0, promo: 0, tag: 0, net: 0 });
  const byPayment = paymentMethods.map((method) => ({ method, total: paid.reduce((sum, order) => sum + (order.payments?.filter((payment) => payment.method === method).reduce((paidSum, payment) => paidSum + payment.amount, 0) ?? (order.paymentMethod === method ? order.totals.finalTotal : 0)), 0) })).filter((row) => row.total > 0);
  const topItems = Object.values(paid.flatMap((order) => order.items).reduce<Record<string, { name: string; qty: number; total: number }>>((acc, item) => {
    acc[item.name] = acc[item.name] || { name: item.name, qty: 0, total: 0 };
    acc[item.name].qty += item.quantity;
    acc[item.name].total += item.quantity * item.price;
    return acc;
  }, {})).sort((a, b) => b.qty - a.qty).slice(0, 8);
  const title = start === end ? `Daily Recap ${formatDateLong(start)}` : `Recap ${formatDateLong(start)} - ${formatDateLong(end)}`;

  return (
    <section className="panel">
      <div className="panel-head">
        <div><h1>Rekap Harian</h1><p>{title}</p></div>
        <div className="actions"><button onClick={() => window.print()}><Printer size={16} /> Print Rekap</button><button className="primary" onClick={() => window.print()}><Download size={16} /> Export PDF</button></div>
      </div>
      <div className="filters"><input type="date" value={start} onChange={(event) => setStart(event.target.value)} /><input type="date" value={end} onChange={(event) => setEnd(event.target.value)} /></div>
      <div className="print-area recap-print">
        <h2>{title}</h2>
        <div className="stat-grid">
          <Stat label="Total Orders" value={orders.length} />
          <Stat label="Paid Orders" value={paid.length} />
          <Stat label="Unpaid/Hold" value={orders.filter((order) => order.status === "Draft" || order.status === "Hold" || order.status === "Partial").length} />
          <Stat label="Cancelled" value={orders.filter((order) => order.status === "Cancelled").length} />
          <Stat label="Gross Sales" value={rupiah(totals.gross)} />
          <Stat label="Diskon Item" value={rupiah(totals.item)} />
          <Stat label="Soft Opening" value={rupiah(totals.soft)} />
          <Stat label="Diskon Global" value={rupiah(totals.global)} />
          <Stat label="Promo Tambahan" value={rupiah(totals.promo)} />
          <Stat label="Tag Instagram" value={rupiah(totals.tag)} />
          <Stat label="Net Sales" value={rupiah(totals.net)} />
        </div>
        <div className="split">
          <div><h3>Total by Payment</h3>{byPayment.map((row) => <p className="line" key={row.method}><span>{row.method}</span><b>{rupiah(row.total)}</b></p>)}</div>
          <div><h3>Top Selling Items</h3>{topItems.map((row) => <p className="line" key={row.name}><span>{row.name} x {row.qty}</span><b>{rupiah(row.total)}</b></p>)}</div>
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="stat"><span>{label}</span><b>{value}</b></div>;
}

function PromoPage({ promos, setPromos }: { promos: Promo[]; setPromos: (promos: Promo[]) => void }) {
  const [draft, setDraft] = useState<Promo>({ id: "", name: "", code: "", discount: emptyDiscount, active: true });
  const save = () => {
    if (!draft.name.trim() || !draft.code.trim()) return alert("Nama dan kode promo wajib diisi.");
    const next = { ...draft, id: draft.id || uid() };
    setPromos(promos.some((promo) => promo.id === next.id) ? promos.map((promo) => (promo.id === next.id ? next : promo)) : [next, ...promos]);
    setDraft({ id: "", name: "", code: "", discount: emptyDiscount, active: true });
  };
  return (
    <section className="panel">
      <div className="panel-head"><h1>Promo Settings</h1></div>
      <div className="form-grid">
        <label>Promo Name<input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
        <label>Promo Code/Tag<input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} /></label>
        <DiscountEditor label="Discount" value={draft.discount} onChange={(discount) => setDraft({ ...draft, discount })} />
        <label>Start Date<input type="date" value={draft.startDate || ""} onChange={(event) => setDraft({ ...draft, startDate: event.target.value })} /></label>
        <label>End Date<input type="date" value={draft.endDate || ""} onChange={(event) => setDraft({ ...draft, endDate: event.target.value })} /></label>
        <label className="check"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} /> Active</label>
      </div>
      <button className="primary" onClick={save}>Simpan Promo</button>
      <SimpleTable rows={promos} columns={["name", "code", "active"]} onEdit={setDraft} onDelete={(promo) => confirm("Hapus promo?") && setPromos(promos.filter((row) => row.id !== promo.id))} />
    </section>
  );
}

function MenuPage({ categories, items, setCategories, setItems, onRestoreDefaults }: { categories: MenuCategory[]; items: MenuItem[]; setCategories: (categories: MenuCategory[]) => void; setItems: (items: MenuItem[]) => void; onRestoreDefaults: () => void }) {
  const [catName, setCatName] = useState("");
  const [menuFilter, setMenuFilter] = useState("");
  const [draft, setDraft] = useState<MenuItem>({ id: "", name: "", categoryId: "", price: 0, type: "drink", active: true });
  const categoryOptions = categories.filter((category) => !["drinks", "drink"].includes(category.name.trim().toLowerCase()));
  const filteredItems = items.filter((item) => `${item.name} ${categories.find((cat) => cat.id === item.categoryId)?.name || item.categoryName || ""} ${item.type}`.toLowerCase().includes(menuFilter.toLowerCase()));
  const saveCategory = () => {
    if (!catName.trim()) return;
    setCategories([...categories, { id: uid(), name: catName.trim(), active: true }]);
    setCatName("");
  };
  const saveItem = () => {
    if (!draft.name.trim() || !draft.categoryId || draft.price <= 0) return alert("Lengkapi nama, kategori, dan harga.");
    const next = { ...draft, id: draft.id || uid(), categoryName: categories.find((category) => category.id === draft.categoryId)?.name || draft.categoryName };
    setItems(items.some((item) => item.id === next.id) ? items.map((item) => (item.id === next.id ? next : item)) : [next, ...items]);
    setDraft({ id: "", name: "", categoryId: "", price: 0, type: "drink", active: true });
  };
  return (
    <section className="panel">
      <div className="panel-head"><h1>Settings &gt; Menu</h1><button className="secondary" onClick={onRestoreDefaults}>Restore After Five Default Menu</button></div>
      <div className="split">
        <div>
          <h3>Kategori Menu</h3>
          <div className="inline-form"><input value={catName} onChange={(event) => setCatName(event.target.value)} placeholder="Drinks / Food" /><button onClick={saveCategory}>Add Item</button></div>
          <SimpleTable rows={categories} columns={["name", "active"]} onEdit={(cat) => {
            const name = prompt("Nama kategori", cat.name);
            if (name) setCategories(categories.map((row) => (row.id === cat.id ? { ...row, name } : row)));
          }} onDelete={(cat) => confirm("Hapus kategori? Item terkait tidak ikut terhapus.") && setCategories(categories.filter((row) => row.id !== cat.id))} />
        </div>
        <div>
          <h3>Menu Items</h3>
          <input className="settings-search" value={menuFilter} onChange={(event) => setMenuFilter(event.target.value)} placeholder="Cari menu items..." />
          <div className="form-grid">
            <label>Item Name<input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
            <label>Category<select value={draft.categoryId} onChange={(event) => setDraft({ ...draft, categoryId: event.target.value, categoryName: categories.find((cat) => cat.id === event.target.value)?.name })}><option value="">Pilih</option>{categoryOptions.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}</select></label>
            <label>Price<input value={draft.price || ""} onChange={(event) => setDraft({ ...draft, price: parseNumber(event.target.value) })} /></label>
            <label>Type<select value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value as MenuItem["type"] })}><option value="drink">Drink</option><option value="food">Food</option></select></label>
            <label className="check"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} /> Active</label>
          </div>
          <button className="primary" onClick={saveItem}>Simpan Item</button>
          <SimpleTable rows={filteredItems.map((item) => ({ ...item, category: categories.find((cat) => cat.id === item.categoryId)?.name || item.categoryName || "-" }))} columns={["name", "category", "price", "type", "active"]} onEdit={(item) => setDraft(item)} onDelete={(item) => confirm("Hapus menu item?") && setItems(items.filter((row) => row.id !== item.id))} />
        </div>
      </div>
    </section>
  );
}

function SettingsPage({ data, setData, logoInput, importInput, onLogo, onExport, onImport, onClear, onSync, onPull, onConnectPrinter, onTestPrint, onOpenSample }: { data: PosData; setData: (data: PosData) => void; logoInput: React.RefObject<HTMLInputElement | null>; importInput: React.RefObject<HTMLInputElement | null>; onLogo: (file?: File) => void; onExport: () => void; onImport: (file?: File) => void; onClear: () => void; onSync: () => void; onPull: () => void; onConnectPrinter: () => void; onTestPrint: () => void; onOpenSample: () => void }) {
  const settings = data.settings;
  const patch = (next: Partial<typeof settings>) => setData({ ...data, settings: { ...settings, ...next } });
  const patchPrinter = (next: Partial<typeof settings.printer>) => patch({ printer: { ...settings.printer, ...next } });
  const patchVisible = (key: keyof typeof settings.receiptVisibility, value: boolean) => patch({ receiptVisibility: { ...settings.receiptVisibility, [key]: value } });
  return (
    <section className="panel">
      <div className="panel-head"><h1>Pengaturan</h1></div>
      <div className="split">
        <div className="form-grid">
          <label>Cafe Name<input value={settings.cafeName} onChange={(event) => patch({ cafeName: event.target.value })} /></label>
          <label>Instagram<input value={settings.instagram} onChange={(event) => patch({ instagram: event.target.value })} /></label>
          <label>WhatsApp / Contact<input value={settings.contact} onChange={(event) => patch({ contact: event.target.value })} /></label>
          <label>Address<textarea value={settings.address} onChange={(event) => patch({ address: event.target.value })} /></label>
          <label>Receipt Footer Note<textarea value={settings.footerNote} onChange={(event) => patch({ footerNote: event.target.value })} /></label>
          <label>Default Receipt Size<select value={settings.receiptSize} onChange={(event) => patch({ receiptSize: event.target.value as ReceiptSize })}>{receiptSizes.map((size) => <option key={size}>{size}</option>)}</select></label>
          <label className="check"><input type="checkbox" checked={settings.autoOpenReceipt} onChange={(event) => patch({ autoOpenReceipt: event.target.checked })} /> Auto-open receipt after payment</label>
        </div>
        <div>
          <h3>Receipt Checklist</h3>
          {Object.entries(settings.receiptVisibility).map(([key, value]) => (
            <label className="check" key={key}><input type="checkbox" checked={value} onChange={(event) => patchVisible(key as keyof typeof settings.receiptVisibility, event.target.checked)} /> Show {key}</label>
          ))}
          <div className="actions stacked">
            <input ref={logoInput} hidden type="file" accept="image/*" onChange={(event) => onLogo(event.target.files?.[0])} />
            <button onClick={() => logoInput.current?.click()}><Upload size={16} /> Upload Logo</button>
            <button onClick={onExport}><Download size={16} /> Export Backup JSON</button>
            <input ref={importInput} hidden type="file" accept="application/json" onChange={(event) => onImport(event.target.files?.[0])} />
            <button onClick={() => importInput.current?.click()}><Upload size={16} /> Import Backup JSON</button>
            <button className="danger" onClick={onClear}>Clear All Data</button>
          </div>
        </div>
      </div>
      <div className="data-panel">
        <h2>Settings &gt; Data</h2>
        <div className="stat-grid">
          <Stat label="Storage mode" value={isSupabaseConfigured ? "Supabase connected" : "Local only"} />
          <Stat label="Supabase URL exists" value={supabaseUrl ? "Yes" : "No"} />
          <Stat label="Supabase key exists" value={supabasePublishableKey ? "Yes" : "No"} />
        </div>
        <div className="actions">
          <button disabled={!isSupabaseConfigured} onClick={onSync}>Sync local to Supabase</button>
          <button disabled={!isSupabaseConfigured} onClick={onPull}>Pull Supabase to local</button>
          <button onClick={onExport}><Download size={16} /> Export backup JSON</button>
          <button onClick={() => importInput.current?.click()}><Upload size={16} /> Import backup JSON</button>
        </div>
      </div>
      <div className="data-panel">
        <h2>Settings &gt; POS</h2>
        <label className="check"><input type="checkbox" checked={settings.autoSaveUnpaidOrders} onChange={(event) => patch({ autoSaveUnpaidOrders: event.target.checked })} /> Auto-save unpaid order when leaving page</label>
      </div>
      <div className="data-panel printer-panel">
        <h2>Settings &gt; Printer</h2>
        <div className="form-grid">
          <label>Printer profile<select value={settings.printer.profile} onChange={(event) => {
            const profile = event.target.value as typeof settings.printer.profile;
            patchPrinter({ profile, receiptWidth: profile === "browser-58" ? "58mm" : "80mm" });
          }}><option value="browser-80">iWare Q280 Browser Print 80mm - Recommended</option><option value="browser-58">iWare Q280 Browser Print 58mm</option><option value="direct">Direct Bluetooth ESC/POS - Experimental</option><option value="android-bridge">Android Print Bridge - Optional / future</option></select></label>
          <label>Default receipt width<select value={settings.printer.receiptWidth} onChange={(event) => patchPrinter({ receiptWidth: event.target.value as "58mm" | "80mm", })}><option value="80mm">80mm</option><option value="58mm">58mm</option></select></label>
          <label>Receipt density<select value={settings.printer.density} onChange={(event) => patchPrinter({ density: event.target.value as typeof settings.printer.density })}><option value="compact">Compact</option><option value="normal">Normal</option></select></label>
          <label>Paper cut instruction<select value={settings.printer.paperCut} onChange={(event) => patchPrinter({ paperCut: event.target.value as typeof settings.printer.paperCut })}><option value="auto">Auto cut if supported</option><option value="manual">Manual tear</option></select></label>
          <label className="check"><input type="checkbox" checked={settings.printer.autoOpenBillPreview} onChange={(event) => patchPrinter({ autoOpenBillPreview: event.target.checked })} /> Auto open bill preview before print</label>
          <label className="check"><input type="checkbox" checked={settings.printer.showThermalLogo} onChange={(event) => patchPrinter({ showThermalLogo: event.target.checked })} /> Show logo on thermal receipt</label>
          <label className="check"><input type="checkbox" checked={settings.printer.showThermalContact} onChange={(event) => patchPrinter({ showThermalContact: event.target.checked })} /> Show Instagram/contact</label>
          <label className="check"><input type="checkbox" checked={settings.printer.showQrOrderNumber} onChange={(event) => patchPrinter({ showQrOrderNumber: event.target.checked })} /> Show QR/order number</label>
        </div>
        <div className="stat-grid">
          <Stat label="Printer mode" value={settings.printer.profile === "direct" ? "Direct Bluetooth experimental" : settings.printer.profile === "browser-58" ? "Browser Print 58mm active" : "Browser Print 80mm active"} />
          <Stat label="ESC/POS support" value={isDirectThermalSupported() ? "Detected" : "Not detected"} />
          <Stat label="Last printer" value={settings.printer.lastConnectedPrinterName || "-"} />
        </div>
        <div className="actions">
          <button className="primary" onClick={onTestPrint}><Printer size={16} /> Test Print</button>
          <button onClick={onOpenSample}>Open Sample Receipt Preview</button>
          <button onClick={() => patchPrinter({ profile: "browser-80", receiptWidth: "80mm" })}>Switch to Browser Print</button>
          <button className="experimental-print" disabled={!isDirectThermalSupported()} onClick={onConnectPrinter}>Coba Direct Bluetooth (Experimental)</button>
          <button onClick={() => patchPrinter({ profile: "browser-80", receiptWidth: "80mm", density: "compact", lastConnectedPrinterName: "" })}>Reset Printer Settings</button>
        </div>
        <p className="help-text">Untuk iWare Q280 di Android tablet, pair printer dari Bluetooth Settings terlebih dahulu. Mode paling stabil dari web adalah Browser Print 80mm. Jika Direct Bluetooth bolak-balik pair atau gagal connect, printer kemungkinan memakai Bluetooth Classic/SPP yang tidak bisa diakses langsung oleh Web Bluetooth.</p>
        <p className="help-text warning-text">Mode direct Bluetooth masih experimental. Banyak printer thermal Bluetooth seperti iWare Q280 memakai Bluetooth Classic/SPP sehingga mungkin tidak bisa connect langsung dari browser. Jika pairing bolak-balik atau gagal, gunakan Browser Print.</p>
        <p className="help-text">Untuk HP Android: pair iWare Q280 dari Bluetooth Settings HP terlebih dahulu. Lalu gunakan Print Bill/Print Receipt dan pilih printer di print dialog Android. Jika printer tidak muncul, install/aktifkan print service/driver thermal printer yang mendukung iWare Q280.</p>
        <p className="help-text">Jika Chrome menampilkan URL/tanggal di struk, matikan headers/footers pada dialog print.</p>
      </div>
    </section>
  );
}

function SimpleTable<T extends { id: string }>({ rows, columns, onEdit, onDelete }: { rows: T[]; columns: string[]; onEdit: (row: T) => void; onDelete: (row: T) => void }) {
  return (
    <div className="table-wrap compact">
      <table>
        <thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}<th>Aksi</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {columns.map((column) => {
                const value = (row as Record<string, unknown>)[column];
                return <td key={column}>{typeof value === "boolean" ? (value ? "Active" : "Inactive") : column === "price" ? rupiah(Number(value)) : String(value ?? "")}</td>;
              })}
              <td className="row-actions"><button onClick={() => onEdit(row)}>Edit</button><button className="danger-text" onClick={() => onDelete(row)}>Delete</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default App;
