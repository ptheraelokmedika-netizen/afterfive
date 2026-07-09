import type { CartItem, Discount, MenuCategory, MenuItem, Order, OrderTotals, Promo, ReceiptSize } from "./types";

export const uid = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const todayInput = () => new Date().toISOString().slice(0, 10);

export const formatDateLong = (value: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "long", year: "numeric" }).format(new Date(value));

export const rupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value || 0);

export const parseNumber = (value: string) => Number(value.replace(/[^\d]/g, "")) || 0;

export const calculateDiscount = (base: number, discount: Discount) => {
  const raw = discount.type === "percentage" ? (base * discount.amount) / 100 : discount.amount;
  return Math.max(0, Math.min(base, Math.round(raw || 0)));
};

export const isDrinkItem = (item: CartItem | MenuItem) => item.type === "drink";

const lineManualDiscount = (item: CartItem) => calculateDiscount(item.price * item.quantity, item.discount);

const lineAfterManualDiscount = (item: CartItem) => Math.max(0, item.price * item.quantity - lineManualDiscount(item));

export const calculateDrinkEligibleSubtotal = (items: CartItem[]) =>
  items.reduce((sum, item) => sum + (isDrinkItem(item) ? lineAfterManualDiscount(item) : 0), 0);

export const calculateSoftOpeningDiscount = (items: CartItem[], enabled = true) =>
  enabled ? calculateDiscount(calculateDrinkEligibleSubtotal(items), { type: "percentage", amount: 10 }) : 0;

export const calculateInstagramTagDiscount = (items: CartItem[], softOpeningDiscount: number, enabled = true) => {
  if (!enabled) return 0;
  const eligibleAfterSoftOpening = Math.max(0, calculateDrinkEligibleSubtotal(items) - softOpeningDiscount);
  return calculateDiscount(eligibleAfterSoftOpening, { type: "percentage", amount: 5 });
};

export const isPromoActive = (promo: Promo, date = todayInput()) => {
  if (!promo.active) return false;
  if (promo.startDate && promo.startDate > date) return false;
  if (promo.endDate && promo.endDate < date) return false;
  return true;
};

export const calculateTotals = (items: CartItem[], globalDiscount: Discount, promo?: Promo, softOpeningEnabled = false, tagInstagramEnabled = false): OrderTotals => {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const itemDiscount = items.reduce((sum, item) => sum + lineManualDiscount(item), 0);
  const afterItems = Math.max(0, subtotal - itemDiscount);
  const softOpeningDiscount = calculateSoftOpeningDiscount(items, softOpeningEnabled);
  const afterSoftOpening = Math.max(0, afterItems - softOpeningDiscount);
  const tagInstagramDiscount = calculateInstagramTagDiscount(items, softOpeningDiscount, tagInstagramEnabled);
  const afterTagInstagram = Math.max(0, afterSoftOpening - tagInstagramDiscount);
  const global = calculateDiscount(afterTagInstagram, globalDiscount);
  const afterGlobal = Math.max(0, afterTagInstagram - global);
  const promoDiscount = promo ? calculateDiscount(afterGlobal, promo.discount) : 0;
  const afterPromo = Math.max(0, afterGlobal - promoDiscount);
  // Example: Black drink 20k + Lemon Tea drink 18k + Croissant food 25k.
  // Soft Opening is 10% x 38k = 3.8k; Tag Instagram is 5% x (38k - 3.8k). Croissant is excluded from both.
  return {
    subtotal,
    itemDiscount,
    softOpeningDiscount,
    globalDiscount: global,
    promoDiscount,
    tagInstagramDiscount,
    finalTotal: afterPromo,
  };
};

export const makeOrderNumber = (orders: Order[], date = new Date()) => {
  const stamp = date.toISOString().slice(0, 10).replace(/-/g, "");
  const sameDay = orders.filter((order) => order.orderNumber.startsWith(`AF-${stamp}`)).length + 1;
  return `AF-${stamp}-${String(sameDay).padStart(3, "0")}`;
};

export const receiptClass = (size: ReceiptSize) => {
  if (size === "58mm") return "receipt receipt-58";
  if (size === "80mm") return "receipt receipt-80";
  if (size === "A5") return "receipt receipt-a5";
  return "receipt receipt-a4";
};

export const downloadFile = (filename: string, content: string, type = "application/json") => {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

export const readFileText = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("File could not be read."));
    reader.readAsText(file);
  });

export const readFileDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Image could not be read."));
    reader.readAsDataURL(file);
  });

export const makePreviewNumber = () => {
  const now = new Date();
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const time = now.toTimeString().slice(0, 8).replace(/:/g, "");
  return `AF-PREVIEW-${stamp}-${time}`;
};

export const afterFiveDefaults = () => {
  const coffee: MenuCategory = { id: uid(), name: "Coffee", active: true, type: "drink", sortOrder: 1 };
  const nonCoffee: MenuCategory = { id: uid(), name: "Non Coffee", active: true, type: "drink", sortOrder: 2 };
  const food: MenuCategory = { id: uid(), name: "Food", active: true, type: "food", sortOrder: 3 };
  const makeItem = (name: string, price: number, category: MenuCategory, sortOrder: number): MenuItem => ({
    id: uid(),
    name,
    categoryId: category.id,
    categoryName: category.name,
    price,
    type: "drink",
    active: true,
    sortOrder,
  });
  const menuItems = [
    makeItem("Black", 20000, coffee, 1),
    makeItem("White", 25000, coffee, 2),
    makeItem("Cappuccino", 25000, coffee, 3),
    makeItem("Citrus Black", 35000, coffee, 4),
    makeItem("Butterscotch Seasalt Latte", 35000, coffee, 5),
    makeItem("Cheetos Latte", 35000, coffee, 6),
    makeItem("Pistachio Latte", 35000, coffee, 7),
    makeItem("After Five Classic", 30000, coffee, 8),
    makeItem("Classic Brown", 30000, coffee, 9),
    makeItem("Wafer Latte", 35000, coffee, 10),
    makeItem("After Five Signature", 48000, coffee, 11),
    makeItem("Matcha", 35000, nonCoffee, 1),
    makeItem("Strawberry Matcha", 40000, nonCoffee, 2),
    makeItem("Mango Matcha", 40000, nonCoffee, 3),
    makeItem("Chocolate", 35000, nonCoffee, 4),
    makeItem("Pistachio Chocolate", 40000, nonCoffee, 5),
    makeItem("Taro", 30000, nonCoffee, 6),
    makeItem("Lemon Tea", 18000, nonCoffee, 7),
    makeItem("Mango Yogurt", 38000, nonCoffee, 8),
    makeItem("Strawberry Yogurt", 38000, nonCoffee, 9),
    makeItem("Orange Yogurt", 38000, nonCoffee, 10),
  ];
  const promos: Promo[] = [
    { id: uid(), name: "Soft Opening Drinks 10%", code: "SOFTOPENING10", discount: { type: "percentage", amount: 10 }, appliesTo: "drink", active: true },
    { id: uid(), name: "Tag Instagram Extra 5%", code: "TAGIG5", discount: { type: "percentage", amount: 5 }, appliesTo: "tag-instagram", active: true },
  ];
  return { categories: [coffee, nonCoffee, food], menuItems, promos };
};

export const mergeAfterFiveDefaults = <T extends { categories?: MenuCategory[]; menuItems?: MenuItem[]; promos?: Promo[] }>(data: T) => {
  const defaults = afterFiveDefaults();
  const categories = [...(data.categories ?? [])];
  const findCategory = (name: string) => categories.find((category) => category.name.trim().toLowerCase() === name.toLowerCase());
  const ensureCategory = (name: "Coffee" | "Non Coffee" | "Food", sortOrder: number, type: "drink" | "food") => {
    const existing = findCategory(name);
    if (existing) {
      existing.active = true;
      existing.type = type;
      existing.sortOrder = existing.sortOrder ?? sortOrder;
      return existing;
    }
    const created: MenuCategory = { id: uid(), name, active: true, type, sortOrder };
    categories.push(created);
    return created;
  };
  const coffee = ensureCategory("Coffee", 1, "drink");
  const nonCoffee = ensureCategory("Non Coffee", 2, "drink");
  ensureCategory("Food", 3, "food");
  const categoryForDefault = (index: number) => (index > 10 ? nonCoffee : coffee);
  const existingItems = new Set((data.menuItems ?? []).map((item) => item.name.trim().toLowerCase()));
  const menuItems = [
    ...(data.menuItems ?? []).map((item) => ({
      ...item,
      categoryName: item.categoryName ?? categories.find((category) => category.id === item.categoryId)?.name ?? "",
    })),
    ...defaults.menuItems
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => !existingItems.has(item.name.trim().toLowerCase()))
      .map(({ item, index }) => {
        const category = categoryForDefault(index);
        return { ...item, id: uid(), categoryId: category.id, categoryName: category.name, type: "drink" as const, active: true };
      }),
  ];
  const existingPromos = new Set((data.promos ?? []).map((promo) => promo.code.trim().toLowerCase()));
  const promos = [
    ...(data.promos ?? []),
    ...defaults.promos.filter((promo) => !existingPromos.has(promo.code.trim().toLowerCase())).map((promo) => ({ ...promo, id: uid() })),
  ];
  return { categories, menuItems, promos };
};
