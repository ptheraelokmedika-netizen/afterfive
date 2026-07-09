import type { Order, StoreSettings } from "../types";
import { buildEscPosReceipt } from "./escposReceipt";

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
  const server = await withTimeout(device.gatt.connect());
  const characteristic = await findWritableCharacteristic(server);
  await withTimeout(characteristic.writeValue(new Uint8Array([0x1b, 0x40])));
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
  const server = await withTimeout(device.gatt.connect());
  const characteristic = await findWritableCharacteristic(server);
  await withTimeout(characteristic.writeValue(buildEscPosReceipt(order, settings, settings.printer.receiptWidth)));
};

const findWritableCharacteristic = async (server: BluetoothRemoteGATTServer) => {
  const services = await withTimeout(server.getPrimaryServices());
  for (const service of services) {
    const characteristics = await service.getCharacteristics();
    const writable = characteristics.find((characteristic) => characteristic.properties.write || characteristic.properties.writeWithoutResponse);
    if (writable) return writable;
  }
  throw new Error("Printer terlihat, tapi tidak menyediakan BLE write service yang bisa dipakai browser. Gunakan Browser Print atau Android print bridge.");
};
