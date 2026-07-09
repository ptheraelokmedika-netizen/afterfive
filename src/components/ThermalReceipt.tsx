import type { Order, StoreSettings } from "../types";
import { rupiah } from "../utils";

export default function ThermalReceipt({ order, settings, sampleLabel, widthOverride }: { order: Order; settings: StoreSettings; sampleLabel?: string; widthOverride?: "58mm" | "80mm" }) {
  const show = settings.receiptVisibility;
  const printer = settings.printer;
  const width = widthOverride ?? printer.receiptWidth;
  const statusText = order.status === "Paid" ? "PAID" : order.status === "Partial" ? "PARTIAL" : order.status === "Hold" || order.status === "Draft" ? "BELUM LUNAS" : "BELUM LUNAS";
  return (
    <div className={`thermal-print-area thermal-${width === "58mm" ? "58" : "80"}`}>
      <div className={`receipt thermal-receipt ${printer.density}`}>
        {show.logo && printer.showThermalLogo && settings.logoDataUrl && <img className="receipt-logo" src={settings.logoDataUrl} alt="Logo" />}
        {show.cafeName && <h2>{settings.cafeName || "AFTER FIVE"}</h2>}
        {order.orderNumber === "TEST-PRINT" && <p className="receipt-test-title">TEST PRINT</p>}
        {sampleLabel && <p>{sampleLabel}</p>}
        {printer.showThermalContact && show.instagram && settings.instagram && <p>Instagram: {settings.instagram}</p>}
        {printer.showThermalContact && show.contact && settings.contact && <p>WA/Kontak: {settings.contact}</p>}
        {show.address && settings.address && <p>{settings.address}</p>}
        <hr />
        {printer.showQrOrderNumber && <p>No: {order.orderNumber}</p>}
        <p className={`receipt-status ${order.status.toLowerCase()}`}>{statusText}</p>
        <p>{new Date(order.createdAt).toLocaleString("id-ID")}</p>
        {order.customerName && <p>Pesanan: {order.customerName}</p>}
        {show.cashier && order.cashierName && <p>Kasir: {order.cashierName}</p>}
        {show.paymentMethod && <p>Status: {order.status}</p>}
        <hr />
        {order.items.map((item) => (
          <div className="thermal-item" key={item.id}>
            <span>{item.name}</span>
            <div className="receipt-line"><small>{item.quantity} x {rupiah(item.price)}</small><b>{rupiah(item.price * item.quantity)}</b></div>
          </div>
        ))}
        <hr />
        <div className="receipt-line"><span>Subtotal</span><b>{rupiah(order.totals.subtotal)}</b></div>
        {show.discounts && order.totals.itemDiscount > 0 && <div className="receipt-line"><span>Diskon Item</span><b>-{rupiah(order.totals.itemDiscount)}</b></div>}
        {show.discounts && order.totals.softOpeningDiscount > 0 && <div className="receipt-line"><span>Soft Opening 10% All Drinks</span><b>-{rupiah(order.totals.softOpeningDiscount)}</b></div>}
        {show.discounts && order.totals.tagInstagramDiscount > 0 && <div className="receipt-line"><span>Extra Tag Instagram 5%</span><b>-{rupiah(order.totals.tagInstagramDiscount)}</b></div>}
        {show.discounts && order.totals.globalDiscount > 0 && <div className="receipt-line"><span>Diskon Global</span><b>-{rupiah(order.totals.globalDiscount)}</b></div>}
        {show.discounts && order.totals.promoDiscount > 0 && <div className="receipt-line"><span>Promo Tambahan</span><b>-{rupiah(order.totals.promoDiscount)}</b></div>}
        <div className="receipt-total"><span>Total Akhir</span><b>{rupiah(order.totals.finalTotal)}</b></div>
        {order.instagramTagNote && <p>IG proof: {order.instagramTagNote}</p>}
        {!!order.payments?.length && (
          <>
            <hr />
            <p>Payment</p>
            {order.payments.map((payment) => <div className="receipt-line" key={payment.id}><span>{payment.method}{payment.note ? ` - ${payment.note}` : ""}</span><b>{rupiah(payment.amount)}</b></div>)}
            <div className="receipt-line"><span>Total Dibayar</span><b>{rupiah(order.totalPaid)}</b></div>
            <div className="receipt-line"><span>Sisa Pembayaran</span><b>{rupiah(order.remainingAmount)}</b></div>
            <div className="receipt-line"><span>Kembalian</span><b>{rupiah(order.changeAmount)}</b></div>
          </>
        )}
        {order.note && <p>Catatan: {order.note}</p>}
        {show.footerNote && settings.footerNote && <p className="thanks">{settings.footerNote}</p>}
      </div>
    </div>
  );
}
