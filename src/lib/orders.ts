import crypto from "node:crypto";
import { recordCouponUse } from "./coupons";
import { Order } from "./models/Order";
import { Product } from "./models/Product";
import { sendOrderMessages, sendShopAlert } from "./notify";

export function makeOrderNumber() {
  const d = new Date(Date.now() + 5.5 * 3600e3); // India's date, read below as UTC
  const ymd = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  return `SS-${ymd}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

export const makeAccessKey = () => crypto.randomBytes(16).toString("hex");

/**
 * Marks the order for a Razorpay order as paid and takes its items out of stock.
 * Safe to call twice (browser callback + webhook): only the first call changes anything.
 */
export async function markPaid(razorpayOrderId: string, paymentId: string, signature?: string) {
  const payment = { "payment.razorpayPaymentId": paymentId, ...(signature ? { "payment.razorpaySignature": signature } : {}) };
  const order = await Order.findOneAndUpdate(
    { "payment.razorpayOrderId": razorpayOrderId, status: "pending" },
    { $set: { status: "paid", paidAt: new Date(), ...payment } },
    { new: true },
  );
  if (order) {
    await adjustStock(order.items, -1);
    await recordCouponUse(order.couponCode);
    // In the background: the shopper shouldn't wait for emails. Runs once, as only the first call gets here.
    void sendOrderMessages(order, "paid");
    void sendShopAlert(order);
    return order;
  }
  // Already paid, or cancelled while the buyer was paying: still note the payment so it can be refunded.
  await Order.updateOne({ "payment.razorpayOrderId": razorpayOrderId, "payment.razorpayPaymentId": null }, { $set: payment });
  return Order.findOne({ "payment.razorpayOrderId": razorpayOrderId });
}

/** Adds (sign 1) or removes (sign -1) the items' quantities from stock, never below zero. */
export async function adjustStock(items: { product: unknown; qty: number }[], sign: 1 | -1) {
  await Promise.all(
    items.map((i) =>
      Product.updateOne({ _id: i.product }, [{ $set: { stock: { $max: [0, { $add: ["$stock", sign * i.qty] }] } } }]),
    ),
  );
}
