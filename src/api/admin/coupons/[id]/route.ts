import { isValidObjectId } from "mongoose";
import { adminGuard } from "@/lib/admin";
import { parseCoupon } from "@/lib/coupons";
import { connectDB } from "@/lib/db";
import { Coupon } from "@/lib/models/Coupon";


type Ctx = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ error: "Coupon not found" }, { status: 404 });

export async function PUT(req: Request, { params }: Ctx) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return notFound();
  const parsed = parseCoupon(await req.json().catch(() => null));
  if ("error" in parsed) return Response.json(parsed, { status: 400 });
  await connectDB();
  const { startsAt, expiresAt, ...rest } = parsed.data;
  try {
    const coupon = await Coupon.findByIdAndUpdate(
      id,
      { $set: { ...rest, ...(startsAt ? { startsAt } : {}), ...(expiresAt ? { expiresAt } : {}) }, $unset: { ...(startsAt ? {} : { startsAt: 1 }), ...(expiresAt ? {} : { expiresAt: 1 }) } },
      { new: true },
    ).lean();
    return coupon ? Response.json({ coupon }) : notFound();
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return Response.json({ error: `The code ${parsed.data.code} already exists` }, { status: 409 });
    throw e;
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return notFound();
  await connectDB();
  return (await Coupon.findByIdAndDelete(id)) ? Response.json({ ok: true }) : notFound();
}
