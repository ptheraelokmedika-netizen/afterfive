import type { CartItem, Discount, Order, OrderTotals, Promo, ReceiptSize } from "./types";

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

export const isPromoActive = (promo: Promo, date = todayInput()) => {
  if (!promo.active) return false;
  if (promo.startDate && promo.startDate > date) return false;
  if (promo.endDate && promo.endDate < date) return false;
  return true;
};

export const calculateTotals = (items: CartItem[], globalDiscount: Discount, promo?: Promo): OrderTotals => {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const itemDiscount = items.reduce((sum, item) => sum + calculateDiscount(item.price * item.quantity, item.discount), 0);
  const afterItems = Math.max(0, subtotal - itemDiscount);
  const global = calculateDiscount(afterItems, globalDiscount);
  const afterGlobal = Math.max(0, afterItems - global);
  const promoDiscount = promo ? calculateDiscount(afterGlobal, promo.discount) : 0;
  return {
    subtotal,
    itemDiscount,
    globalDiscount: global,
    promoDiscount,
    finalTotal: Math.max(0, afterGlobal - promoDiscount),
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
