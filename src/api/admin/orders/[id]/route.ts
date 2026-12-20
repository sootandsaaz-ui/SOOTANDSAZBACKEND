import { isValidObjectId } from "mongoose";
import { adminGuard } from "@/lib/admin";
import { NEXT_STATUS, type OrderStatus } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Order } from "@/lib/models/Order";
import { recordCouponUse } from "@/lib/coupons";
import { orderUrl, sendOrderMessages, STAGES } from "@/lib/notify";
import { adjustStock } from "@/lib/orders";


type Ctx = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ error: "Order not found" }, { status: 404 });

export async function GET(_req: Request, { params }: Ctx) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return notFound();
  await connectDB();
  const order = await Order.findById(id).lean();
  if (!order) return notFound();
  // The customer's private link, so the admin can send it to them on WhatsApp.
  const { accessKey, ...rest } = order;
  return Response.json({ order: rest, orderUrl: orderUrl({ _id: order._id, accessKey }) });
}

/** PATCH { status } — move an order along (paid → processing → shipped → delivered, or cancel). */
export async function PATCH(req: Request, { params }: Ctx) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return notFound();
  const { status } = ((await req.json().catch(() => ({}))) ?? {}) as { status?: OrderStatus };

  await connectDB();
  const current = await Order.findById(id);
  if (!current) return notFound();
  const from = current.status as OrderStatus;
  // Orders paid online are only marked paid by Razorpay. Older WhatsApp bookings are paid directly, so the admin confirms those.
  const directPayment = status === "paid" && from === "pending" && current.paymentMethod === "whatsapp";
  if (!status || !(NEXT_STATUS[from].includes(status) || directPayment)) {
    return Response.json({ error: `Can't change a ${from} order to ${status ?? "nothing"}` }, { status: 400 });
  }

  // Only update if nobody else changed it in the meantime.
  const updated = await Order.findOneAndUpdate({ _id: id, status: from }, { $set: directPayment ? { status, paidAt: new Date() } : { status } }, { new: true }).lean();
  if (!updated) return Response.json({ error: "The order changed meanwhile. Reload and try again." }, { status: 409 });

  if (directPayment) {
    await adjustStock(current.items, -1);
    await recordCouponUse(current.couponCode);
  }
  // A paid order that is cancelled before shipping goes back into stock.
  if (status === "cancelled" && (from === "paid" || from === "processing")) await adjustStock(current.items, 1);

  // Tell the customer, in the background so the admin doesn't wait. Each step happens once, so this is sent once.
  const stage = STAGES.find((s) => s === status);
  if (stage && updated.channel === "online") void sendOrderMessages(updated, stage);

  const { accessKey: _key, ...order } = updated;
  return Response.json({ order });
}
