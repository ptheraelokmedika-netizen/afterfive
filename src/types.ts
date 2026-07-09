export type DiscountType = "percentage" | "nominal";
export type PaymentMethod = "Cash" | "QRIS" | "Debit" | "Transfer" | "E-wallet" | "Other";
export type PaymentStatus = "Paid" | "Hold" | "Cancelled";
export type ReceiptSize = "58mm" | "80mm" | "A5" | "A4";
export type MenuItemType = "food" | "drink";

export interface MenuCategory {
  id: string;
  name: string;
  active: boolean;
}

export interface MenuItem {
  id: string;
  name: string;
  categoryId: string;
  price: number;
  type: MenuItemType;
  active: boolean;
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
  status: PaymentStatus;
  totals: OrderTotals;
}

export interface OrderTotals {
  subtotal: number;
  itemDiscount: number;
  globalDiscount: number;
  promoDiscount: number;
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
  receiptVisibility: ReceiptVisibility;
}

export interface PosData {
  categories: MenuCategory[];
  menuItems: MenuItem[];
  promos: Promo[];
  orders: Order[];
  settings: StoreSettings;
}
