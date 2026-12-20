import { adminGuard } from "@/lib/admin";
import { parseCoupon } from "@/lib/coupons";
import { connectDB } from "@/lib/db";
import { Coupon } from "@/lib/models/Coupon";
import { Order } from "@/lib/models/Order";
import { PAID_STATUSES } from "@/lib/constants";

/** GET /api/admin/coupons: all codes, plus how many paid orders used one and what they saved. */
export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  await connectDB();
  const [coupons, savings] = await Promise.all([
    Coupon.find().sort({ createdAt: -1 }).lean(),
    Order.aggregate<{ sum: number; n: number }>([
      { $match: { status: { $in: PAID_STATUSES }, discount: { $gt: 0 } } },
      { $group: { _id: null, sum: { $sum: "$discount" }, n: { $sum: 1 } } },
    ]),
  ]);
  return Response.json({ coupons, savings: savings[0] ? { orders: savings[0].n, amount: savings[0].sum } : null });
}

export async function POST(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const parsed = parseCoupon(await req.json().catch(() => null));
  if ("error" in parsed) return Response.json(parsed, { status: 400 });
  await connectDB();
  try {
    const coupon = await Coupon.create(parsed.data);
    return Response.json({ coupon }, { status: 201 });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return Response.json({ error: `The code ${parsed.data.code} already exists` }, { status: 409 });
    throw e;
  }
}
