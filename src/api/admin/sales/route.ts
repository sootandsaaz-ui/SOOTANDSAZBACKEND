import { isValidObjectId } from "mongoose";
import { adminGuard } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { Order } from "@/lib/models/Order";
import { Product } from "@/lib/models/Product";
import { adjustStock, makeAccessKey, makeOrderNumber } from "@/lib/orders";


const METHODS = ["cash", "upi", "card", "other"] as const;
const bad = (error: string) => Response.json({ error }, { status: 400 });

/**
 * Record an offline sale (shop counter, exhibition, WhatsApp order paid directly).
 * Body: { items: [{ productId, size?, qty, price? }], customer: { name?, phone?, email?, city? },
 *         paymentMethod, discount?, note?, date? }
 * Saved as an already-delivered order with channel "offline", and stock is reduced.
 */
export async function POST(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const b = await req.json().catch(() => null);
  if (!b) return bad("Invalid request");

  const raw = Array.isArray(b.items) ? (b.items as Record<string, unknown>[]) : [];
  if (!raw.length) return bad("Add at least one product");
  if (raw.length > 100) return bad("Too many lines");
  if (!raw.every((i) => isValidObjectId(String(i.productId)))) return bad("Pick a product on every line");

  await connectDB();
  const products = await Product.find({ _id: { $in: raw.map((i) => String(i.productId)) } }).lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const items = [];
  const warnings: string[] = [];
  const wanted = new Map<string, number>();
  for (const r of raw) {
    const p = byId.get(String(r.productId));
    if (!p) return bad("A product on this sale no longer exists");
    const qty = Math.floor(Number(r.qty));
    if (!(qty >= 1 && qty <= 999)) return bad(`Quantity for ${p.name} must be 1–999`);
    const price = r.price === undefined || r.price === "" ? p.price : Math.round(Number(r.price));
    if (!(price >= 0)) return bad(`Price for ${p.name} can't be negative`);
    const size = typeof r.size === "string" ? r.size.trim().slice(0, 20) : "";
    const id = String(p._id);
    wanted.set(id, (wanted.get(id) ?? 0) + qty);
    if (wanted.get(id)! > p.stock) warnings.push(`${p.name}: sold ${wanted.get(id)} but stock showed ${p.stock}. Stock set to 0, so please recount.`);
    items.push({ product: p._id, name: p.name, price, size: size || undefined, qty, image: p.images[0] });
  }

  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const discount = Math.min(subtotal, Math.max(0, Math.round(Number(b.discount) || 0)));
  const method = METHODS.includes(b.paymentMethod) ? b.paymentMethod : "cash";
  const c = (b.customer ?? {}) as Record<string, unknown>;
  const t = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
  const phone = t(c.phone, 20).replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "");
  if (phone && !/^\d{10}$/.test(phone)) return bad("Phone number should be 10 digits");
  const when = typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? new Date(`${b.date}T12:00:00+05:30`) : new Date();
  if (isNaN(+when) || when.getTime() > Date.now() + 86400000) return bad("Sale date can't be in the future");

  const order = await Order.create({
    orderNumber: makeOrderNumber().replace(/^SS-/, "SO-"),
    accessKey: makeAccessKey(),
    items,
    customer: { name: t(c.name, 80) || "Walk-in customer", phone, email: t(c.email, 120).toLowerCase(), city: t(c.city, 60) },
    subtotal,
    discount,
    shipping: 0,
    total: subtotal - discount,
    status: "delivered",
    channel: "offline",
    paymentMethod: method,
    paidAt: when,
    note: t(b.note, 300),
    createdAt: when,
  });
  await adjustStock(order.items, -1);
  return Response.json({ id: String(order._id), orderNumber: order.orderNumber, warnings }, { status: 201 });
}
