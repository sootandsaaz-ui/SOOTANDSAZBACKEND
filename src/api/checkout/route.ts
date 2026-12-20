import { isValidObjectId } from "mongoose";
import { MAX_QTY_PER_LINE, STORE_NAME } from "@/lib/constants";
import { evaluateCoupon } from "@/lib/coupons";
import { currentCustomer } from "@/lib/customer-auth";
import { connectDB } from "@/lib/db";
import { shippingFor } from "@/lib/format";
import { Customer } from "@/lib/models/Customer";
import { Order } from "@/lib/models/Order";
import { Product } from "@/lib/models/Product";
import { makeAccessKey, makeOrderNumber } from "@/lib/orders";
import { clientIp, tooManyAttempts } from "@/lib/rate-limit";
import { razorpay, razorpayKeyId, razorpayReady, timed } from "@/lib/razorpay";
import { parseCustomer } from "@/lib/validate";

const bad = (error: string, status = 400) => Response.json({ error }, { status });

/**
 * POST /api/checkout — { items: [{ productId, size, qty }], customer: {...}, coupon? }
 * Shoppers must be logged in.
 * Saves a "pending" order and creates a Razorpay order for it; the browser then opens the payment window.
 * The order becomes "paid" (and stock is reduced) only once Razorpay's signature is verified.
 * Prices and stock come from the database, never the browser.
 */
export async function POST(req: Request) {
  const account = await currentCustomer();
  if (!account) return Response.json({ error: "Please log in to place your order", login: true }, { status: 401 });

  let body: { items?: unknown; customer?: unknown; coupon?: unknown };
  try {
    body = await req.json();
  } catch {
    return bad("Invalid request");
  }

  const raw = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [];
  if (!raw.length) return bad("Your cart is empty");
  if (raw.length > 50) return bad("Too many items in one order");

  const customer = parseCustomer(body.customer);
  if ("error" in customer) return bad(customer.error);

  if (!razorpayReady()) {
    console.error("Checkout: add your Razorpay keys (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) to backend/.env");
    return bad("Online payment isn't available right now. Please try again later.", 503);
  }

  // Unpaid orders cost nothing to create, so cap them per visitor and per phone number to stop spam.
  if (tooManyAttempts(`pay-ip:${clientIp(req)}`, 30, 60 * 60 * 1000) || tooManyAttempts(`pay-phone:${customer.data.phone}`, 12, 60 * 60 * 1000)) {
    return bad("Too many tries in a short time. Please wait a little and try again.", 429);
  }

  const ids = raw.map((i) => String(i.productId ?? ""));
  if (!ids.every((id) => isValidObjectId(id))) return bad("Your cart has an invalid item");

  await connectDB();
  const products = await Product.find({ _id: { $in: ids }, active: true }).lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const wanted = new Map<string, number>();
  const items = [];
  for (const r of raw) {
    const p = byId.get(String(r.productId));
    if (!p) return bad("An item in your cart is no longer available. Please remove it and try again.");
    const qty = Math.floor(Number(r.qty));
    if (!(qty >= 1 && qty <= MAX_QTY_PER_LINE)) return bad(`Please choose 1–${MAX_QTY_PER_LINE} of ${p.name}`);
    const size = typeof r.size === "string" ? r.size : "";
    if (p.sizes.length && !p.sizes.includes(size)) return bad(`Please choose a size for ${p.name}`);
    const id = String(p._id);
    wanted.set(id, (wanted.get(id) ?? 0) + qty);
    if (wanted.get(id)! > p.stock) return bad(p.stock ? `Only ${p.stock} left of ${p.name}` : `${p.name} is out of stock`);
    items.push({ product: p._id, name: p.name, price: p.price, size: size || undefined, qty, image: p.images[0] });
  }

  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);

  // Discount code: re-checked here from the database, never trusted from the browser.
  let discount = 0;
  let couponCode: string | undefined;
  if (typeof body.coupon === "string" && body.coupon.trim()) {
    const c = await evaluateCoupon(body.coupon, subtotal);
    if ("error" in c) return bad(c.error);
    discount = c.discount;
    couponCode = c.code;
  }

  const shipping = shippingFor(subtotal - discount);
  const total = subtotal - discount + shipping;

  const order = await Order.create({
    orderNumber: makeOrderNumber(),
    accessKey: makeAccessKey(),
    items,
    customer: customer.data,
    subtotal,
    discount,
    couponCode,
    shipping,
    total,
    status: "pending",
    channel: "online",
    paymentMethod: "razorpay",
    customerId: account._id,
  });

  // Remember the delivery details for next time, if the account doesn't have them yet.
  if (!account.address?.address) {
    const { address, city, state, pincode, phone } = customer.data;
    await Customer.updateOne({ _id: account._id }, { $set: { address: { address, city, state, pincode }, phone: account.phone || phone } });
  }

  try {
    const rp = await timed(razorpay().orders.create({
      amount: Math.round(total * 100), // paise
      currency: "INR",
      receipt: order.orderNumber,
      notes: { orderId: String(order._id) },
    }));
    order.set("payment.razorpayOrderId", rp.id);
    await order.save();
    return Response.json(
      {
        orderId: String(order._id),
        accessKey: order.accessKey,
        orderNumber: order.orderNumber,
        razorpayOrderId: rp.id,
        amount: rp.amount,
        currency: "INR",
        keyId: razorpayKeyId(),
        storeName: STORE_NAME,
        prefill: { name: customer.data.name, email: customer.data.email, contact: `+91${customer.data.phone}` },
      },
      { status: 201 },
    );
  } catch (e) {
    console.error("Razorpay order create failed", e);
    order.status = "failed";
    await order.save();
    return bad("Could not start the payment. Please try again.", 502);
  }
}
