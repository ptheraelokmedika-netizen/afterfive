import type { Order, StoreSettings } from "../types";
import { buildEscposBytes } from "./escpos";

type BluetoothDeviceWithName = BluetoothDevice & { name?: string };
const FALLBACK_MESSAGE = "Printer belum bisa connect via browser. Gunakan Browser Print 80mm.";

export const isDirectThermalSupported = () => "bluetooth" in navigator && typeof navigator.bluetooth?.requestDevice === "function";

const withTimeout = async <T,>(promise: Promise<T>, timeoutMs = 12000) => {
  let timeoutId = 0;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = window.setTimeout(() => reject(new Error(FALLBACK_MESSAGE)), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    window.clearTimeout(timeoutId);
  }
};

export const connectThermalPrinter = async () => {
  if (!isDirectThermalSupported()) throw new Error("Direct print belum didukung di browser ini. Gunakan Browser Print.");
  const bluetooth = navigator.bluetooth!;
  const device = await withTimeout(bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [0xffe0, 0xfff0, "0000ffe0-0000-1000-8000-00805f9b34fb"],
  }));
  if (!device.gatt) throw new Error(FALLBACK_MESSAGE);
  await withTimeout(device.gatt.connect());
  return (device as BluetoothDeviceWithName).name || "Thermal printer";
};

export const directPrintThermal = async (order: Order, settings: StoreSettings) => {
  if (!isDirectThermalSupported()) throw new Error("Direct print belum didukung di browser ini. Gunakan Browser Print.");
  const bluetooth = navigator.bluetooth!;
  const device = await withTimeout(bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [0xffe0, 0xfff0, "0000ffe0-0000-1000-8000-00805f9b34fb"],
  }));
  if (!device.gatt) throw new Error(FALLBACK_MESSAGE);
  await withTimeout(device.gatt.connect());
  buildEscposBytes(order, settings);
  throw new Error(FALLBACK_MESSAGE);
};
