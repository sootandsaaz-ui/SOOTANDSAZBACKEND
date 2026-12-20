import { adminGuard } from "@/lib/admin";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Order } from "@/lib/models/Order";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** GET /api/admin/orders?status=paid&channel=online|offline&q=search */
export async function GET(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const sp = new URL(req.url).searchParams;
  const status = sp.get("status");
  const channel = sp.get("channel");
  const q = sp.get("q")?.trim().slice(0, 60);
  const filter: Record<string, unknown> = {};
  if (status && ORDER_STATUSES.includes(status as OrderStatus)) filter.status = status;
  if (channel === "online") filter.channel = { $ne: "offline" };
  if (channel === "offline") filter.channel = "offline";
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ orderNumber: rx }, { "customer.name": rx }, { "customer.phone": rx }, { "customer.email": rx }];
  }
  await connectDB();
  const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(200).select("-accessKey -payment.razorpaySignature").lean();
  return Response.json({ orders });
}
