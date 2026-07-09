import type { PosData, StoreSettings } from "./types";
import { afterFiveDefaults, mergeAfterFiveDefaults } from "./utils";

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
  autoSaveUnpaidOrders: true,
  printer: {
    profile: "browser-80",
    receiptWidth: "80mm",
    density: "compact",
    autoOpenBillPreview: true,
    showThermalLogo: true,
    showThermalContact: true,
    showQrOrderNumber: true,
    paperCut: "manual",
    lastConnectedPrinterName: "",
  },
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

const withCoreCategories = (data: Pick<PosData, "categories" | "menuItems" | "promos">) => {
  const categories = [...data.categories];
  const ensure = (name: "Coffee" | "Non Coffee" | "Food", type: "drink" | "food", sortOrder: number) => {
    if (categories.some((category) => category.name.trim().toLowerCase() === name.toLowerCase())) return;
    categories.push({ id: crypto.randomUUID(), name, active: true, type, sortOrder });
  };
  ensure("Coffee", "drink", 1);
  ensure("Non Coffee", "drink", 2);
  ensure("Food", "food", 3);
  return { ...data, categories };
};

export const loadData = (): PosData => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const seeded = afterFiveDefaults();
      return { ...blankData(), ...seeded };
    }
    const parsed = JSON.parse(raw) as Partial<PosData>;
    const seeded = withCoreCategories(!parsed.menuItems?.length ? mergeAfterFiveDefaults(parsed) : {
      categories: parsed.categories ?? [],
      menuItems: parsed.menuItems ?? [],
      promos: parsed.promos ?? [],
    });
    return {
      categories: seeded.categories,
      menuItems: seeded.menuItems,
      promos: seeded.promos,
      orders: (parsed.orders ?? []).map((order) => ({
        ...order,
        payments: order.payments ?? [{ id: "legacy-payment", method: order.paymentMethod ?? "Cash", amount: order.totals?.finalTotal ?? 0, note: "" }],
        totalPaid: order.totalPaid ?? (order.status === "Paid" ? order.totals?.finalTotal ?? 0 : 0),
        changeAmount: order.changeAmount ?? 0,
        remainingAmount: order.remainingAmount ?? Math.max(0, (order.totals?.finalTotal ?? 0) - (order.totalPaid ?? 0)),
        softOpeningEnabled: order.softOpeningEnabled ?? false,
        tagInstagramEnabled: order.tagInstagramEnabled ?? false,
        instagramTagNote: order.instagramTagNote ?? "",
        totals: {
          subtotal: order.totals?.subtotal ?? 0,
          itemDiscount: order.totals?.itemDiscount ?? 0,
          softOpeningDiscount: order.totals?.softOpeningDiscount ?? 0,
          globalDiscount: order.totals?.globalDiscount ?? 0,
          promoDiscount: order.totals?.promoDiscount ?? 0,
          tagInstagramDiscount: order.totals?.tagInstagramDiscount ?? 0,
          finalTotal: order.totals?.finalTotal ?? 0,
        },
      })),
      settings: {
        ...defaultSettings,
        ...(parsed.settings ?? {}),
        printer: { ...defaultSettings.printer, ...(parsed.settings?.printer ?? {}) },
        receiptVisibility: { ...defaultSettings.receiptVisibility, ...(parsed.settings?.receiptVisibility ?? {}) },
      },
    };
  } catch {
    const seeded = afterFiveDefaults();
    return { ...blankData(), ...seeded };
  }
};

export const saveData = (data: PosData) => {
  localStorage.setItem(KEY, JSON.stringify(data));
};

export const clearStoredData = () => {
  localStorage.removeItem(KEY);
};
