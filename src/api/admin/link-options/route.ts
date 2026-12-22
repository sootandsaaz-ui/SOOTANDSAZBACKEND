import { adminGuard } from "@/lib/admin";
import { getCatalog } from "@/lib/catalog";
import { connectDB } from "@/lib/db";
import { Post } from "@/lib/models/Post";
import { Product } from "@/lib/models/Product";

/** GET /api/admin/link-options: places a banner or reel button can link to. */
export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  await connectDB();
  const [catalog, products, posts] = await Promise.all([
    getCatalog(),
    Product.find({ active: true }).sort({ createdAt: -1 }).select("name slug").lean(),
    Post.find({ published: true }).sort({ publishedAt: -1 }).select("title slug").lean(),
  ]);
  return Response.json({
    options: [
      { href: "/products", label: "Shop all" },
      ...catalog.collections.map((c) => ({ href: `/products?collection=${c.key}`, label: `Collection: ${c.label}` })),
      ...catalog.categories.map((c) => ({ href: `/products?category=${encodeURIComponent(c.name)}`, label: `Category: ${c.name}` })),
      ...products.map((p) => ({ href: `/products/${p.slug}`, label: `Product: ${p.name}` })),
      { href: "/blog", label: "Journal (blog)" },
      ...posts.map((p) => ({ href: `/blog/${p.slug}`, label: `Blog post: ${p.title}` })),
    ],
  });
}
