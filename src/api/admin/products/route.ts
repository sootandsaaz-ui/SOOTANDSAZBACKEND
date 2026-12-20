import { adminGuard } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { Product } from "@/lib/models/Product";
import { parseProduct } from "@/lib/validate";


export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  await connectDB();
  const products = await Product.find().sort({ createdAt: -1 }).lean();
  return Response.json({ products });
}

export async function POST(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const parsed = parseProduct(await req.json().catch(() => null));
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  await connectDB();
  try {
    const product = await Product.create(parsed.data);
    return Response.json({ product }, { status: 201 });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) {
      return Response.json({ error: "Another product already uses this slug" }, { status: 409 });
    }
    throw e;
  }
}
