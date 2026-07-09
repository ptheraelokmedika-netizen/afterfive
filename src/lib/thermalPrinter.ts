import type { Order, StoreSettings } from "../types";
import { buildEscposBytes } from "./escpos";

type BluetoothDeviceWithName = BluetoothDevice & { name?: string };

export const isDirectThermalSupported = () => "bluetooth" in navigator && typeof navigator.bluetooth?.requestDevice === "function";

export const connectThermalPrinter = async () => {
  if (!isDirectThermalSupported()) throw new Error("Direct print belum didukung di browser ini. Gunakan Browser Print.");
  const bluetooth = navigator.bluetooth!;
  const device = await bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [0xffe0, 0xfff0, "0000ffe0-0000-1000-8000-00805f9b34fb"],
  });
  return (device as BluetoothDeviceWithName).name || "Thermal printer";
};

export const directPrintThermal = async (order: Order, settings: StoreSettings) => {
  if (!isDirectThermalSupported()) throw new Error("Direct print belum didukung di browser ini. Gunakan Browser Print.");
  const bluetooth = navigator.bluetooth!;
  await bluetooth.requestDevice({ acceptAllDevices: true });
  buildEscposBytes(order, settings);
  throw new Error("Direct ESC/POS masih experimental di browser ini. Gunakan Browser Print jika koneksi Bluetooth tidak menyediakan layanan tulis.");
};
