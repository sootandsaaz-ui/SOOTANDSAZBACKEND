import { isValidObjectId } from "mongoose";
import { adminGuard } from "@/lib/admin";
import { PAID_STATUSES, type OrderStatus } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Order } from "@/lib/models/Order";
import { emailReady, sendOrderMessages, sendShopAlert, STAGES, whatsappReady } from "@/lib/notify";

/** POST { stage }: sends one of the customer's messages (confirmed, packed, shipped, delivered) again, or with stage "alert" the shop's own new-order email. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return Response.json({ error: "Order not found" }, { status: 404 });
  if (!emailReady() && !whatsappReady()) return Response.json({ error: "Email and WhatsApp aren't set up yet. Add their details to backend/.env." }, { status: 503 });
  const b = await req.json().catch(() => null);
  const stage = STAGES.find((s) => s === (b?.stage ?? "paid"));
  if (!stage && b?.stage !== "alert") return Response.json({ error: "Unknown message" }, { status: 400 });
  await connectDB();
  const order = await Order.findById(id);
  if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
  if (order.channel !== "online" || !PAID_STATUSES.includes(order.status as OrderStatus)) return Response.json({ error: "Only paid website orders can be confirmed" }, { status: 400 });
  if (!stage) return Response.json({ alert: await sendShopAlert(order) });
  // Never announce a step the order hasn't reached.
  if (STAGES.indexOf(stage) > STAGES.findIndex((s) => s === order.status)) return Response.json({ error: "The order hasn't reached that step yet" }, { status: 400 });
  return Response.json({ confirmation: await sendOrderMessages(order, stage) });
}
