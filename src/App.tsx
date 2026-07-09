import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Download, FileText, History, Printer, Receipt, Save, Settings, ShoppingCart, Tags, Trash2, Upload } from "lucide-react";
import { blankData, clearStoredData, loadData, saveData } from "./storage";
import type { CartItem, Discount, MenuCategory, MenuItem, Order, PaymentMethod, PaymentStatus, PosData, Promo, ReceiptSize } from "./types";
import { calculateTotals, downloadFile, formatDateLong, isPromoActive, makeOrderNumber, parseNumber, readFileDataUrl, readFileText, receiptClass, rupiah, todayInput, uid } from "./utils";

type Page = "pos" | "holds" | "recap" | "history" | "promos" | "menu" | "settings";

const emptyDiscount: Discount = { type: "nominal", amount: 0 };
const paymentMethods: PaymentMethod[] = ["Cash", "QRIS", "Debit", "Transfer", "E-wallet", "Other"];
const receiptSizes: ReceiptSize[] = ["58mm", "80mm", "A5", "A4"];

function App() {
  const [data, setData] = useState<PosData>(() => loadData());
  const [page, setPage] = useState<Page>("pos");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [globalDiscount, setGlobalDiscount] = useState<Discount>(emptyDiscount);
  const [promoId, setPromoId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [cashierName, setCashierName] = useState("");
  const [note, setNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Cash");
  const [editingOrderId, setEditingOrderId] = useState("");
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [recapStart, setRecapStart] = useState(todayInput());
  const [recapEnd, setRecapEnd] = useState(todayInput());
  const [historyFilters, setHistoryFilters] = useState({ start: "", end: "", status: "all", method: "all", search: "" });
  const importInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);

  useEffect(() => saveData(data), [data]);

  const activePromo = useMemo(() => data.promos.find((promo) => promo.id === promoId && isPromoActive(promo)), [data.promos, promoId]);
  const totals = useMemo(() => calculateTotals(cart, globalDiscount, activePromo), [cart, globalDiscount, activePromo]);
  const activeCategories = data.categories.filter((category) => category.active);
  const visibleItems = data.menuItems.filter((item) => item.active && (selectedCategory === "all" || item.categoryId === selectedCategory));
  const heldOrders = data.orders.filter((order) => order.status === "Hold");

  const updateData = (next: Partial<PosData>) => setData((current) => ({ ...current, ...next }));

  const resetSale = () => {
    setCart([]);
    setGlobalDiscount(emptyDiscount);
    setPromoId("");
    setCustomerName("");
    setCashierName("");
    setNote("");
    setPaymentMethod("Cash");
    setEditingOrderId("");
  };

  const categoryName = (categoryId: string) => data.categories.find((category) => category.id === categoryId)?.name || "Tanpa Kategori";

  const addToCart = (item: MenuItem) => {
    setCart((current) => {
      const existing = current.find((row) => row.menuItemId === item.id);
      if (existing) return current.map((row) => (row.menuItemId === item.id ? { ...row, quantity: row.quantity + 1 } : row));
      return [...current, { id: uid(), menuItemId: item.id, name: item.name, categoryName: categoryName(item.categoryId), price: item.price, quantity: 1, discount: emptyDiscount }];
    });
  };

  const patchCart = (id: string, patch: Partial<CartItem>) => setCart((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const removeCart = (id: string) => setCart((current) => current.filter((item) => item.id !== id));

  const buildOrder = (status: PaymentStatus): Order | null => {
    if (cart.length === 0) {
      alert("Tambahkan item terlebih dahulu.");
      return null;
    }
    if (status === "Hold" && !customerName.trim()) {
      alert("Nama customer / nama pesanan wajib diisi untuk Hold.");
      return null;
    }
    const now = new Date().toISOString();
    const existing = data.orders.find((order) => order.id === editingOrderId);
    return {
      id: existing?.id || uid(),
      orderNumber: existing?.orderNumber || makeOrderNumber(data.orders),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      customerName: customerName.trim(),
      cashierName: cashierName.trim(),
      note: note.trim(),
      items: cart,
      globalDiscount,
      promoId: activePromo?.id,
      promoSnapshot: activePromo,
      paymentMethod,
      status,
      totals,
    };
  };

  const saveOrder = (status: PaymentStatus) => {
    const order = buildOrder(status);
    if (!order) return;
    const orders = data.orders.some((row) => row.id === order.id) ? data.orders.map((row) => (row.id === order.id ? order : row)) : [order, ...data.orders];
    updateData({ orders });
    resetSale();
    if (status === "Paid" && data.settings.autoOpenReceipt) setReceiptOrder(order);
    if (status === "Hold") setPage("holds");
  };

  const reopenOrder = (order: Order) => {
    setCart(order.items);
    setGlobalDiscount(order.globalDiscount);
    setPromoId(order.promoId || "");
    setCustomerName(order.customerName);
    setCashierName(order.cashierName);
    setNote(order.note);
    setPaymentMethod(order.paymentMethod);
    setEditingOrderId(order.id);
    setPage("pos");
  };

  const cancelOrder = (order: Order) => {
    if (!confirm(`Batalkan transaksi ${order.orderNumber}? Data tetap tersimpan di riwayat.`)) return;
    updateData({ orders: data.orders.map((row) => (row.id === order.id ? { ...row, status: "Cancelled", updatedAt: new Date().toISOString() } : row)) });
  };

  const markPaid = (order: Order) => {
    const paid = { ...order, status: "Paid" as const, updatedAt: new Date().toISOString() };
    updateData({ orders: data.orders.map((row) => (row.id === order.id ? paid : row)) });
    setReceiptOrder(paid);
  };

  const exportBackup = () => downloadFile(`after-five-backup-${todayInput()}.json`, JSON.stringify(data, null, 2));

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

  const loadSampleData = () => {
    if (!confirm("Muat data contoh? Data yang ada akan tetap disimpan.")) return;
    const drinks = { id: uid(), name: "Drinks", active: true };
    const food = { id: uid(), name: "Food", active: true };
    updateData({
      categories: [...data.categories, drinks, food],
      menuItems: [
        ...data.menuItems,
        { id: uid(), name: "Americano", categoryId: drinks.id, price: 25000, type: "drink", active: true },
        { id: uid(), name: "Croissant", categoryId: food.id, price: 28000, type: "food", active: true },
      ],
    });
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
      (historyFilters.method === "all" || order.paymentMethod === historyFilters.method) &&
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
            <NavButton active={page === "pos"} icon={<ShoppingCart />} label="Pesanan" onClick={() => setPage("pos")} />
            <NavButton active={page === "holds"} icon={<Save />} label={`Hold Orders (${heldOrders.length})`} onClick={() => setPage("holds")} />
            <NavButton active={page === "recap"} icon={<CalendarDays />} label="Rekap Harian" onClick={() => setPage("recap")} />
            <NavButton active={page === "history"} icon={<History />} label="Riwayat" onClick={() => setPage("history")} />
            <NavButton active={page === "promos"} icon={<Tags />} label="Promo" onClick={() => setPage("promos")} />
            <NavButton active={page === "menu"} icon={<FileText />} label="Menu" onClick={() => setPage("menu")} />
            <NavButton active={page === "settings"} icon={<Settings />} label="Pengaturan" onClick={() => setPage("settings")} />
          </nav>
        </aside>

        <main className="main">
          {page === "pos" && (
            <section className="pos-grid">
              <div className="panel">
                <div className="panel-head">
                  <div>
                    <h1>Dashboard POS</h1>
                    <p>Menu mulai kosong. Tambahkan menu di Pengaturan &gt; Menu.</p>
                  </div>
                  {editingOrderId && <button className="ghost" onClick={resetSale}>Batalkan Edit</button>}
                </div>
                <div className="category-tabs">
                  <button className={selectedCategory === "all" ? "active" : ""} onClick={() => setSelectedCategory("all")}>Semua</button>
                  {activeCategories.map((category) => (
                    <button key={category.id} className={selectedCategory === category.id ? "active" : ""} onClick={() => setSelectedCategory(category.id)}>{category.name}</button>
                  ))}
                </div>
                <div className="menu-grid">
                  {visibleItems.map((item) => (
                    <button key={item.id} className="menu-card" onClick={() => addToCart(item)}>
                      <span>{item.type === "drink" ? "Drink" : "Food"}</span>
                      <strong>{item.name}</strong>
                      <small>{categoryName(item.categoryId)}</small>
                      <b>{rupiah(item.price)}</b>
                    </button>
                  ))}
                  {visibleItems.length === 0 && <EmptyState title="Belum ada menu aktif" text="Tambahkan kategori dan item di halaman Menu." />}
                </div>
              </div>

              <div className="panel cart-panel">
                <div className="panel-head">
                  <h2>Pesanan</h2>
                  <strong>{rupiah(totals.finalTotal)}</strong>
                </div>
                <div className="cart-list">
                  {cart.map((item) => (
                    <div className="cart-row" key={item.id}>
                      <div>
                        <strong>{item.name}</strong>
                        <small>{rupiah(item.price)} x {item.quantity}</small>
                      </div>
                      <input className="qty" type="number" min={1} value={item.quantity} onChange={(event) => patchCart(item.id, { quantity: Math.max(1, Number(event.target.value)) })} />
                      <DiscountEditor value={item.discount} onChange={(discount) => patchCart(item.id, { discount })} label="Diskon Item" />
                      <button className="icon danger" title="Hapus item" onClick={() => removeCart(item.id)}><Trash2 size={16} /></button>
                    </div>
                  ))}
                  {cart.length === 0 && <EmptyState title="Keranjang kosong" text="Pilih item menu untuk membuat pesanan." />}
                </div>
                <div className="form-grid">
                  <label>Nama Customer / Pesanan<input value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Wajib untuk Hold" /></label>
                  <label>Kasir<input value={cashierName} onChange={(event) => setCashierName(event.target.value)} placeholder="Opsional" /></label>
                  <label>Metode Pembayaran<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}>{paymentMethods.map((method) => <option key={method}>{method}</option>)}</select></label>
                  <label>Promo Tambahan<select value={promoId} onChange={(event) => setPromoId(event.target.value)}><option value="">Tanpa promo</option>{data.promos.filter((promo) => isPromoActive(promo)).map((promo) => <option key={promo.id} value={promo.id}>{promo.name} ({promo.code})</option>)}</select></label>
                  <label className="wide">Catatan<textarea value={note} onChange={(event) => setNote(event.target.value)} /></label>
                </div>
                <DiscountEditor value={globalDiscount} onChange={setGlobalDiscount} label="Diskon Global" />
                <TotalsBox totals={totals} />
                <div className="actions">
                  <button className="secondary" onClick={() => saveOrder("Hold")}>Simpan / Hold</button>
                  <button className="primary" onClick={() => saveOrder("Paid")}>Bayar & Simpan</button>
                </div>
              </div>
            </section>
          )}

          {page === "holds" && <OrderTable title="Hold Orders" orders={heldOrders} onView={setDetailOrder} onPrint={setReceiptOrder} onEdit={reopenOrder} onPaid={markPaid} onCancel={cancelOrder} />}
          {page === "history" && (
            <section className="panel">
              <div className="panel-head"><h1>Riwayat Transaksi</h1></div>
              <div className="filters">
                <input type="date" value={historyFilters.start} onChange={(event) => setHistoryFilters({ ...historyFilters, start: event.target.value })} />
                <input type="date" value={historyFilters.end} onChange={(event) => setHistoryFilters({ ...historyFilters, end: event.target.value })} />
                <select value={historyFilters.status} onChange={(event) => setHistoryFilters({ ...historyFilters, status: event.target.value })}><option value="all">Semua Status</option><option>Paid</option><option>Hold</option><option>Cancelled</option></select>
                <select value={historyFilters.method} onChange={(event) => setHistoryFilters({ ...historyFilters, method: event.target.value })}><option value="all">Semua Metode</option>{paymentMethods.map((method) => <option key={method}>{method}</option>)}</select>
                <input placeholder="Cari order/customer" value={historyFilters.search} onChange={(event) => setHistoryFilters({ ...historyFilters, search: event.target.value })} />
              </div>
              <OrderTable title="" orders={historyOrders} onView={setDetailOrder} onPrint={setReceiptOrder} onEdit={reopenOrder} onPaid={markPaid} onCancel={cancelOrder} />
            </section>
          )}

          {page === "recap" && <RecapPage orders={recapOrders} start={recapStart} end={recapEnd} setStart={setRecapStart} setEnd={setRecapEnd} />}
          {page === "promos" && <PromoPage promos={data.promos} setPromos={(promos) => updateData({ promos })} />}
          {page === "menu" && <MenuPage categories={data.categories} items={data.menuItems} setCategories={(categories) => updateData({ categories })} setItems={(menuItems) => updateData({ menuItems })} />}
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
              onSample={loadSampleData}
            />
          )}
        </main>
      </div>

      {receiptOrder && <ReceiptModal order={receiptOrder} settings={data.settings} onClose={() => setReceiptOrder(null)} />}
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

function TotalsBox({ totals }: { totals: ReturnType<typeof calculateTotals> }) {
  return (
    <div className="totals">
      <span>Subtotal <b>{rupiah(totals.subtotal)}</b></span>
      <span>Diskon Item <b>-{rupiah(totals.itemDiscount)}</b></span>
      <span>Diskon Global <b>-{rupiah(totals.globalDiscount)}</b></span>
      <span>Promo Tambahan <b>-{rupiah(totals.promoDiscount)}</b></span>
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
                <td>{order.paymentMethod}</td>
                <td>{rupiah(order.totals.finalTotal)}</td>
                <td className="row-actions">
                  <button onClick={() => onView(order)}>Detail</button>
                  <button onClick={() => onPrint(order)}>View Receipt</button>
                  {order.status === "Hold" && <button onClick={() => onEdit(order)}>Edit</button>}
                  {order.status === "Hold" && <button onClick={() => onPaid(order)}>Mark Paid</button>}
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

function ReceiptModal({ order, settings, onClose }: { order: Order; settings: PosData["settings"]; onClose: () => void }) {
  return (
    <div className="modal">
      <div className="modal-card receipt-modal">
        <div className="modal-actions no-print">
          <button onClick={onClose}>Tutup</button>
          <button className="primary" onClick={() => setTimeout(() => window.print(), 50)}><Printer size={16} /> Cetak Struk</button>
        </div>
        <PrintableReceipt order={order} settings={settings} />
      </div>
    </div>
  );
}

function PrintableReceipt({ order, settings }: { order: Order; settings: PosData["settings"] }) {
  const show = settings.receiptVisibility;
  return (
    <div className="print-area">
      <div className={receiptClass(settings.receiptSize)}>
        {show.logo && settings.logoDataUrl && <img className="receipt-logo" src={settings.logoDataUrl} alt="Logo" />}
        {show.cafeName && <h2>{settings.cafeName || "AFTER FIVE"}</h2>}
        {show.instagram && settings.instagram && <p>Instagram: {settings.instagram}</p>}
        {show.contact && settings.contact && <p>WA/Kontak: {settings.contact}</p>}
        {show.address && settings.address && <p>{settings.address}</p>}
        <hr />
        <p>No: {order.orderNumber}</p>
        <p>{new Date(order.createdAt).toLocaleString("id-ID")}</p>
        {order.customerName && <p>Pesanan: {order.customerName}</p>}
        {show.cashier && order.cashierName && <p>Kasir: {order.cashierName}</p>}
        {show.paymentMethod && <p>Bayar: {order.paymentMethod}</p>}
        <hr />
        {order.items.map((item) => (
          <div className="receipt-line" key={item.id}>
            <span>{item.name}<small>{item.quantity} x {rupiah(item.price)}</small></span>
            <b>{rupiah(item.price * item.quantity)}</b>
          </div>
        ))}
        <hr />
        <div className="receipt-line"><span>Subtotal</span><b>{rupiah(order.totals.subtotal)}</b></div>
        {show.discounts && <div className="receipt-line"><span>Diskon Item</span><b>-{rupiah(order.totals.itemDiscount)}</b></div>}
        {show.discounts && <div className="receipt-line"><span>Diskon Global</span><b>-{rupiah(order.totals.globalDiscount)}</b></div>}
        {show.discounts && <div className="receipt-line"><span>Promo Tambahan</span><b>-{rupiah(order.totals.promoDiscount)}</b></div>}
        <div className="receipt-total"><span>Total</span><b>{rupiah(order.totals.finalTotal)}</b></div>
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
    global: acc.global + order.totals.globalDiscount,
    promo: acc.promo + order.totals.promoDiscount,
    net: acc.net + order.totals.finalTotal,
  }), { gross: 0, item: 0, global: 0, promo: 0, net: 0 });
  const byPayment = paymentMethods.map((method) => ({ method, total: paid.filter((order) => order.paymentMethod === method).reduce((sum, order) => sum + order.totals.finalTotal, 0) })).filter((row) => row.total > 0);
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
          <Stat label="Unpaid/Hold" value={orders.filter((order) => order.status === "Hold").length} />
          <Stat label="Cancelled" value={orders.filter((order) => order.status === "Cancelled").length} />
          <Stat label="Gross Sales" value={rupiah(totals.gross)} />
          <Stat label="Diskon Item" value={rupiah(totals.item)} />
          <Stat label="Diskon Global" value={rupiah(totals.global)} />
          <Stat label="Promo Tambahan" value={rupiah(totals.promo)} />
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

function MenuPage({ categories, items, setCategories, setItems }: { categories: MenuCategory[]; items: MenuItem[]; setCategories: (categories: MenuCategory[]) => void; setItems: (items: MenuItem[]) => void }) {
  const [catName, setCatName] = useState("");
  const [draft, setDraft] = useState<MenuItem>({ id: "", name: "", categoryId: "", price: 0, type: "drink", active: true });
  const saveCategory = () => {
    if (!catName.trim()) return;
    setCategories([...categories, { id: uid(), name: catName.trim(), active: true }]);
    setCatName("");
  };
  const saveItem = () => {
    if (!draft.name.trim() || !draft.categoryId || draft.price <= 0) return alert("Lengkapi nama, kategori, dan harga.");
    const next = { ...draft, id: draft.id || uid() };
    setItems(items.some((item) => item.id === next.id) ? items.map((item) => (item.id === next.id ? next : item)) : [next, ...items]);
    setDraft({ id: "", name: "", categoryId: "", price: 0, type: "drink", active: true });
  };
  return (
    <section className="panel">
      <div className="panel-head"><h1>Settings &gt; Menu</h1></div>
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
          <div className="form-grid">
            <label>Item Name<input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
            <label>Category<select value={draft.categoryId} onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}><option value="">Pilih</option>{categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}</select></label>
            <label>Price<input value={draft.price || ""} onChange={(event) => setDraft({ ...draft, price: parseNumber(event.target.value) })} /></label>
            <label>Type<select value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value as MenuItem["type"] })}><option value="drink">Drink</option><option value="food">Food</option></select></label>
            <label className="check"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} /> Active</label>
          </div>
          <button className="primary" onClick={saveItem}>Simpan Item</button>
          <SimpleTable rows={items.map((item) => ({ ...item, category: categories.find((cat) => cat.id === item.categoryId)?.name || "-" }))} columns={["name", "category", "price", "type", "active"]} onEdit={(item) => setDraft(item)} onDelete={(item) => confirm("Hapus menu item?") && setItems(items.filter((row) => row.id !== item.id))} />
        </div>
      </div>
    </section>
  );
}

function SettingsPage({ data, setData, logoInput, importInput, onLogo, onExport, onImport, onClear, onSample }: { data: PosData; setData: (data: PosData) => void; logoInput: React.RefObject<HTMLInputElement | null>; importInput: React.RefObject<HTMLInputElement | null>; onLogo: (file?: File) => void; onExport: () => void; onImport: (file?: File) => void; onClear: () => void; onSample: () => void }) {
  const settings = data.settings;
  const patch = (next: Partial<typeof settings>) => setData({ ...data, settings: { ...settings, ...next } });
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
            <button onClick={onSample}>Load Sample Data</button>
            <button className="danger" onClick={onClear}>Clear All Data</button>
          </div>
        </div>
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
