export type DiscountType = "percentage" | "nominal";
export type PaymentMethod = "Cash" | "QRIS" | "Debit" | "Transfer" | "E-wallet" | "Other";
export type PaymentStatus = "Draft" | "Paid" | "Hold" | "Partial" | "Cancelled" | "Unpaid";
export type ReceiptSize = "58mm" | "80mm" | "A5" | "A4";
export type MenuItemType = "food" | "drink";
export type PrinterProfile = "browser-80" | "browser-58" | "direct" | "android-bridge" | "browser" | "iware-q280";
export type ReceiptDensity = "compact" | "normal";
export type PaperCutMode = "auto" | "manual";

export interface MenuCategory {
  id: string;
  name: string;
  active: boolean;
  type?: MenuItemType;
  sortOrder?: number;
}

export interface MenuItem {
  id: string;
  name: string;
  categoryId: string;
  categoryName?: string;
  price: number;
  type: MenuItemType;
  active: boolean;
  sortOrder?: number;
}

export interface Discount {
  type: DiscountType;
  amount: number;
}

export interface Promo {
  id: string;
  name: string;
  code: string;
  discount: Discount;
  active: boolean;
  appliesTo?: "all" | "drink" | "food" | "tag-instagram";
  startDate?: string;
  endDate?: string;
}

export interface CartItem {
  id: string;
  menuItemId: string;
  name: string;
  categoryName: string;
  price: number;
  quantity: number;
  discount: Discount;
  type?: MenuItemType;
}

export interface PaymentRow {
  id: string;
  method: PaymentMethod;
  amount: number;
  note: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  createdAt: string;
  updatedAt: string;
  customerName: string;
  cashierName: string;
  note: string;
  items: CartItem[];
  globalDiscount: Discount;
  promoId?: string;
  promoSnapshot?: Promo;
  paymentMethod: PaymentMethod;
  payments: PaymentRow[];
  totalPaid: number;
  changeAmount: number;
  remainingAmount: number;
  softOpeningEnabled: boolean;
  tagInstagramEnabled: boolean;
  instagramTagNote: string;
  status: PaymentStatus;
  totals: OrderTotals;
}

export interface OrderTotals {
  subtotal: number;
  itemDiscount: number;
  softOpeningDiscount: number;
  globalDiscount: number;
  promoDiscount: number;
  tagInstagramDiscount: number;
  finalTotal: number;
}

export interface ReceiptVisibility {
  logo: boolean;
  cafeName: boolean;
  instagram: boolean;
  contact: boolean;
  address: boolean;
  cashier: boolean;
  paymentMethod: boolean;
  discounts: boolean;
  footerNote: boolean;
}

export interface StoreSettings {
  cafeName: string;
  logoDataUrl: string;
  instagram: string;
  contact: string;
  address: string;
  footerNote: string;
  receiptSize: ReceiptSize;
  autoOpenReceipt: boolean;
  autoSaveUnpaidOrders: boolean;
  printer: PrinterSettings;
  receiptVisibility: ReceiptVisibility;
}

export interface PrinterSettings {
  profile: PrinterProfile;
  receiptWidth: "58mm" | "80mm";
  density: ReceiptDensity;
  autoOpenBillPreview: boolean;
  showThermalLogo: boolean;
  showThermalContact: boolean;
  showQrOrderNumber: boolean;
  paperCut: PaperCutMode;
  lastConnectedPrinterName: string;
}

export interface PosData {
  categories: MenuCategory[];
  menuItems: MenuItem[];
  promos: Promo[];
  orders: Order[];
  settings: StoreSettings;
}
