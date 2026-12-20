import { getCatalog } from "@/lib/catalog";
import { connectDB } from "@/lib/db";
import { Product } from "@/lib/models/Product";

const FIELDS = "slug name price mrp images sizes category stock featured createdAt";

/** GET /api/home: product rows for the home page (new drop, new arrivals, bestsellers, jewellery). */
export async function GET() {
  const catalog = await getCatalog();
  const jewelleryCats = catalog.categories.filter((c) => c.collection === "jewellery").map((c) => c.name);
  await connectDB();
  const active = { active: true };
  const [spotlight, latest, bestsellers, jewellery] = await Promise.all([
    // Newest featured piece with at least 3 photos gets the "New drop" feature.
    Product.findOne({ ...active, featured: true, "images.2": { $exists: true } })
      .select(FIELDS + " description")
      .sort({ createdAt: -1 })
      .lean(),
    Product.find(active).select(FIELDS).sort({ createdAt: -1 }).limit(10).lean(),
    Product.find({ ...active, featured: true }).select(FIELDS).sort({ updatedAt: -1 }).limit(8).lean(),
    jewelleryCats.length
      ? Product.find({ ...active, category: { $in: jewelleryCats } }).select(FIELDS).sort({ createdAt: -1 }).limit(10).lean()
      : Promise.resolve([]),
  ]);
  return Response.json({ spotlight, latest, bestsellers, jewellery });
}
