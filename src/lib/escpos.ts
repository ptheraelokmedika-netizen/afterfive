import type { Order, StoreSettings } from "../types";
import { rupiah } from "../utils";

const encoder = new TextEncoder();
const ESC = "\x1b";
const GS = "\x1d";

const line = (width: number) => "-".repeat(width);
const center = (text: string, width: number) => text.length >= width ? text : `${" ".repeat(Math.floor((width - text.length) / 2))}${text}`;

export const orderToEscposText = (order: Order, settings: StoreSettings) => {
  const width = settings.printer.receiptWidth === "58mm" ? 32 : 42;
  const rows: string[] = [];
  rows.push(center(settings.cafeName || "AFTER FIVE", width));
  if (settings.printer.showThermalContact) {
    if (settings.instagram) rows.push(center(settings.instagram, width));
    if (settings.contact) rows.push(center(settings.contact, width));
  }
  rows.push(line(width));
  rows.push(`No: ${order.orderNumber}`);
  rows.push(new Date(order.createdAt).toLocaleString("id-ID"));
  rows.push(`Status: ${order.status === "Paid" ? "PAID" : "BELUM LUNAS"}`);
  if (order.customerName) rows.push(`Pesanan: ${order.customerName}`);
  if (order.cashierName) rows.push(`Kasir: ${order.cashierName}`);
  rows.push(line(width));
  order.items.forEach((item) => {
    rows.push(item.name);
    rows.push(`${item.quantity} x ${rupiah(item.price)} = ${rupiah(item.quantity * item.price)}`);
  });
  rows.push(line(width));
  rows.push(`Subtotal ${rupiah(order.totals.subtotal)}`);
  if (order.totals.itemDiscount > 0) rows.push(`Diskon Item -${rupiah(order.totals.itemDiscount)}`);
  if (order.totals.softOpeningDiscount > 0) rows.push(`Soft Opening -${rupiah(order.totals.softOpeningDiscount)}`);
  if (order.totals.tagInstagramDiscount > 0) rows.push(`Tag Instagram -${rupiah(order.totals.tagInstagramDiscount)}`);
  if (order.totals.globalDiscount > 0) rows.push(`Diskon Global -${rupiah(order.totals.globalDiscount)}`);
  if (order.totals.promoDiscount > 0) rows.push(`Promo -${rupiah(order.totals.promoDiscount)}`);
  rows.push(line(width));
  rows.push(`TOTAL ${rupiah(order.totals.finalTotal)}`);
  if (order.payments?.length) {
    rows.push(line(width));
    rows.push("Payment:");
    order.payments.forEach((payment) => rows.push(`${payment.method} ${rupiah(payment.amount)}`));
    rows.push(`Dibayar ${rupiah(order.totalPaid)}`);
    rows.push(`Sisa ${rupiah(order.remainingAmount)}`);
    rows.push(`Kembalian ${rupiah(order.changeAmount)}`);
  }
  if (settings.footerNote) {
    rows.push(line(width));
    rows.push(center(settings.footerNote, width));
  }
  return rows.join("\n");
};

export const buildEscposBytes = (order: Order, settings: StoreSettings) => {
  const commands = [
    ESC + "@",
    ESC + "a" + "\x01",
    orderToEscposText(order, settings),
    "\n\n\n",
    settings.printer.paperCut === "auto" ? GS + "V" + "\x00" : "",
  ].join("");
  return encoder.encode(commands);
};
