import { isValidObjectId } from "mongoose";
import { adminGuard } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { Product } from "@/lib/models/Product";
import { parseProduct } from "@/lib/validate";


type Ctx = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ error: "Product not found" }, { status: 404 });

export async function GET(_req: Request, { params }: Ctx) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return notFound();
  await connectDB();
  const product = await Product.findById(id).lean();
  return product ? Response.json({ product }) : notFound();
}

export async function PUT(req: Request, { params }: Ctx) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return notFound();
  const parsed = parseProduct(await req.json().catch(() => null));
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  await connectDB();
  try {
    const { mrp, ...rest } = parsed.data;
    const product = await Product.findByIdAndUpdate(
      id,
      mrp === undefined ? { $set: rest, $unset: { mrp: 1 } } : { $set: { ...rest, mrp } },
      { new: true, runValidators: true },
    ).lean();
    return product ? Response.json({ product }) : notFound();
  } catch (e) {
    if ((e as { code?: number }).code === 11000) {
      return Response.json({ error: "Another product already uses this slug" }, { status: 409 });
    }
    throw e;
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return notFound();
  await connectDB();
  const deleted = await Product.findByIdAndDelete(id);
  return deleted ? Response.json({ ok: true }) : notFound();
}
