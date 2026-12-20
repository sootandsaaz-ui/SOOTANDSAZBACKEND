import { isValidObjectId } from "mongoose";
import { adminGuard } from "@/lib/admin";
import { PAID_STATUSES, type OrderStatus } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Order } from "@/lib/models/Order";
import { emailReady, sendOrderConfirmations, whatsappReady } from "@/lib/notify";

/** POST: sends the customer's order confirmation (email + WhatsApp) again. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return Response.json({ error: "Order not found" }, { status: 404 });
  if (!emailReady() && !whatsappReady()) return Response.json({ error: "Email and WhatsApp aren't set up yet. Add their details to backend/.env." }, { status: 503 });
  await connectDB();
  const order = await Order.findById(id);
  if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
  if (order.channel !== "online" || !PAID_STATUSES.includes(order.status as OrderStatus)) return Response.json({ error: "Only paid website orders can be confirmed" }, { status: 400 });
  return Response.json({ confirmation: await sendOrderConfirmations(order, { shop: false }) });
}
