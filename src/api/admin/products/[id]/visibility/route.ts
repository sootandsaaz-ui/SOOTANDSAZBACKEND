import { isValidObjectId } from "mongoose";
import { adminGuard } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { Product } from "@/lib/models/Product";


/** Show or hide a product in the shop: { active: boolean }. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  if (typeof body?.active !== "boolean") return Response.json({ error: "active must be true or false" }, { status: 400 });
  await connectDB();
  const r = await Product.updateOne({ _id: id }, { $set: { active: body.active } });
  return r.matchedCount ? Response.json({ ok: true }) : Response.json({ error: "Not found" }, { status: 404 });
}
