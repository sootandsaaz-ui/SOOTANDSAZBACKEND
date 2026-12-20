import { isValidObjectId } from "mongoose";
import { adminGuard } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { Product } from "@/lib/models/Product";


/** Quick stock update from the dashboard: { stock: number }. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const stock = Math.floor(Number((await req.json().catch(() => ({})))?.stock));
  if (!(stock >= 0 && stock <= 100000)) return Response.json({ error: "Stock must be 0 or more" }, { status: 400 });
  await connectDB();
  const r = await Product.updateOne({ _id: id }, { $set: { stock } });
  return r.matchedCount ? Response.json({ ok: true, stock }) : Response.json({ error: "Not found" }, { status: 404 });
}
