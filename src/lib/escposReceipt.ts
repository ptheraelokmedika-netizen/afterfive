import type { Order, StoreSettings } from "../types";
import { rupiah } from "../utils";

const encoder = new TextEncoder();
const ESC = "\x1b";
const GS = "\x1d";

const line = (width: number) => "-".repeat(width);
const center = (text: string, width: number) => text.length >= width ? text : `${" ".repeat(Math.floor((width - text.length) / 2))}${text}`;

export const formatThermalReceiptText = (order: Order, settings: StoreSettings, width: "58mm" | "80mm") => {
  const chars = width === "58mm" ? 32 : 42;
  const rows: string[] = [];
  rows.push(center(settings.cafeName || "AFTER FIVE POS", chars));
  if (order.orderNumber === "TEST-PRINT") rows.push(center("TEST PRINT", chars));
  rows.push(line(chars));
  rows.push(`No: ${order.orderNumber}`);
  rows.push(new Date(order.createdAt).toLocaleString("id-ID"));
  rows.push(`Status: ${order.status === "Paid" ? "PAID" : order.status === "Partial" ? "PARTIAL" : "BELUM LUNAS"}`);
  rows.push(line(chars));
  order.items.forEach((item) => {
    rows.push(item.name);
    rows.push(`${item.quantity} x ${rupiah(item.price)} = ${rupiah(item.quantity * item.price)}`);
  });
  rows.push(line(chars));
  if (order.totals.softOpeningDiscount > 0) rows.push(`Soft Opening -${rupiah(order.totals.softOpeningDiscount)}`);
  rows.push(`TOTAL ${rupiah(order.totals.finalTotal)}`);
  if (settings.footerNote) rows.push(center(settings.footerNote, chars));
  return rows.join("\n");
};

export const buildEscPosReceipt = (order: Order, settings: StoreSettings, width: "58mm" | "80mm") => {
  const text = formatThermalReceiptText(order, settings, width);
  const commands = [ESC + "@", ESC + "a" + "\x01", text, "\n\n\n", settings.printer.paperCut === "auto" ? GS + "V" + "\x00" : ""].join("");
  return encoder.encode(commands);
};
