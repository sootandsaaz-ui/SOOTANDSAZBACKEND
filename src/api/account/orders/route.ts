import { currentCustomerId } from "@/lib/customer-auth";
import { connectDB } from "@/lib/db";
import { Order } from "@/lib/models/Order";

/** GET /api/account/orders: the logged-in shopper's orders (newest first). */
export async function GET() {
  const id = await currentCustomerId();
  if (!id) return Response.json({ error: "Not logged in" }, { status: 401 });
  await connectDB();
  const orders = await Order.find({ customerId: id, status: { $ne: "failed" } })
    .sort({ createdAt: -1 })
    .limit(50)
    .select("orderNumber accessKey items total status createdAt")
    .lean();
  return Response.json({ orders });
}
