import { connectDB } from "@/lib/db";
import { markPaid } from "@/lib/orders";
import { ensureCaptured, verifyPaymentSignature } from "@/lib/razorpay";

/**
 * POST /api/checkout/verify — called by the browser after Razorpay Checkout succeeds.
 * Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature }
 */
export async function POST(req: Request) {
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const orderId = String(b.razorpay_order_id ?? "");
  const paymentId = String(b.razorpay_payment_id ?? "");
  const signature = String(b.razorpay_signature ?? "");
  if (!orderId || !paymentId || !signature || !verifyPaymentSignature(orderId, paymentId, signature)) {
    return Response.json({ error: "Payment could not be verified" }, { status: 400 });
  }

  // The signature proves the buyer approved it; this makes sure the money is collected too.
  if ((await ensureCaptured(paymentId)) === false) return Response.json({ error: "Payment is not confirmed yet" }, { status: 409 });

  await connectDB();
  const order = await markPaid(orderId, paymentId, signature);
  if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
  return Response.json({ ok: true, orderId: String(order._id), status: order.status });
}
