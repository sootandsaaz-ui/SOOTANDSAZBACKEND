import { connectDB } from "@/lib/db";
import { Product } from "@/lib/models/Product";

/** GET /api/products/:slug: one live product plus up to 4 related ones from its category. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await connectDB();
  const product = await Product.findOne({ slug, active: true }).lean();
  if (!product) return Response.json({ error: "Not found" }, { status: 404 });
  const related = await Product.find({ active: true, category: product.category, _id: { $ne: product._id } })
    .select("slug name price mrp images sizes category stock featured createdAt")
    .sort({ createdAt: -1 })
    .limit(4)
    .lean();
  return Response.json({ product, related });
}
