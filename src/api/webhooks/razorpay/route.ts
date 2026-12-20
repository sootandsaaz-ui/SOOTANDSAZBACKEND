import { connectDB } from "@/lib/db";
import { markPaid } from "@/lib/orders";
import { ensureCaptured, verifyWebhookSignature } from "@/lib/razorpay";

/**
 * Razorpay webhook (payment.authorized / payment.captured / order.paid). Backup for when the buyer closes
 * the tab before the browser callback reaches /api/checkout/verify.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature") ?? "")) {
    return Response.json({ error: "Bad signature" }, { status: 400 });
  }

  let event: { event?: string; payload?: { payment?: { entity?: { id: string; order_id?: string } } } };
  try {
    event = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const payment = event.payload?.payment?.entity;
  // Approved but not collected yet: collect it. Razorpay then sends payment.captured.
  if (event.event === "payment.authorized" && payment) await ensureCaptured(payment.id);
  if ((event.event === "payment.captured" || event.event === "order.paid") && payment?.order_id) {
    await connectDB();
    await markPaid(payment.order_id, payment.id);
  }
  return Response.json({ ok: true });
}
