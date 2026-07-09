import type { PosData, StoreSettings } from "./types";

const KEY = "after-five-pos-data-v1";

export const defaultSettings: StoreSettings = {
  cafeName: "AFTER FIVE",
  logoDataUrl: "",
  instagram: "",
  contact: "",
  address: "",
  footerNote: "Terima kasih.",
  receiptSize: "80mm",
  autoOpenReceipt: true,
  receiptVisibility: {
    logo: true,
    cafeName: true,
    instagram: true,
    contact: true,
    address: true,
    cashier: true,
    paymentMethod: true,
    discounts: true,
    footerNote: true,
  },
};

export const blankData = (): PosData => ({
  categories: [],
  menuItems: [],
  promos: [],
  orders: [],
  settings: defaultSettings,
});

export const loadData = (): PosData => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blankData();
    const parsed = JSON.parse(raw) as Partial<PosData>;
    return {
      categories: parsed.categories ?? [],
      menuItems: parsed.menuItems ?? [],
      promos: parsed.promos ?? [],
      orders: parsed.orders ?? [],
      settings: { ...defaultSettings, ...(parsed.settings ?? {}), receiptVisibility: { ...defaultSettings.receiptVisibility, ...(parsed.settings?.receiptVisibility ?? {}) } },
    };
  } catch {
    return blankData();
  }
};

export const saveData = (data: PosData) => {
  localStorage.setItem(KEY, JSON.stringify(data));
};

export const clearStoredData = () => {
  localStorage.removeItem(KEY);
};
