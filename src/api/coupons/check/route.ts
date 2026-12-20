import { evaluateCoupon } from "@/lib/coupons";
import { connectDB } from "@/lib/db";


/**
 * Public preview for the checkout page: { code, subtotal } → discount.
 * Only a preview: /api/checkout recomputes everything from the database.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const subtotal = Math.max(0, Number(body?.subtotal) || 0);
  if (typeof body?.code !== "string" || !body.code.trim()) return Response.json({ error: "Enter a code" }, { status: 400 });
  await connectDB();
  const r = await evaluateCoupon(body.code, subtotal);
  return "error" in r ? Response.json(r, { status: 400 }) : Response.json(r);
}
