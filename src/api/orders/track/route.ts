import { connectDB } from "@/lib/db";
import { Order } from "@/lib/models/Order";
import { clientIp, tooManyAttempts } from "@/lib/rate-limit";

/** POST /api/orders/track — { orderNumber, phone } → where to see that order. Both must match. */
export async function POST(req: Request) {
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const orderNumber = String(b.orderNumber ?? "").trim().toUpperCase();
  const phone = String(b.phone ?? "").replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "");
  if (!/^SS-\d{6}-[0-9A-F]{6}$/.test(orderNumber)) return Response.json({ error: "Order numbers look like SS-261218-A1B2C3. Please check yours." }, { status: 400 });
  if (!/^\d{10}$/.test(phone)) return Response.json({ error: "Enter the 10-digit mobile number used for the order" }, { status: 400 });

  const window = 15 * 60 * 1000;
  if (tooManyAttempts(`track-ip:${clientIp(req)}`, 20, window) || tooManyAttempts(`track-order:${orderNumber}`, 10, window)) {
    return Response.json({ error: "Too many tries. Please wait a few minutes." }, { status: 429 });
  }

  await connectDB();
  const order = await Order.findOne({ orderNumber, "customer.phone": phone, channel: { $ne: "offline" } }).select("accessKey").lean();
  if (!order) return Response.json({ error: "We couldn't find an order with those details" }, { status: 404 });
  return Response.json({ orderId: String(order._id), accessKey: order.accessKey });
}
