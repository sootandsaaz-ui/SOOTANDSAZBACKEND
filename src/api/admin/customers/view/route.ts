import { adminGuard } from "@/lib/admin";
import { listCustomers, ordersFilterFor } from "@/lib/customers";
import { connectDB } from "@/lib/db";
import { Order } from "@/lib/models/Order";

/** GET /api/admin/customers/view?key=acc:<id>|email:<e>|phone:<p>: one customer and their orders. */
export async function GET(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const key = new URL(req.url).searchParams.get("key") ?? "";
  await connectDB();
  const filter = await ordersFilterFor(key);
  const summary = (await listCustomers()).find((c) => c.key === key);
  if (!filter || !summary) return Response.json({ error: "Not found" }, { status: 404 });
  const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(200).select("-accessKey -payment").lean();
  return Response.json({ summary, orders });
}
