import { getCatalog } from "@/lib/catalog";
import { connectDB } from "@/lib/db";
import { Product } from "@/lib/models/Product";
import { getSettings } from "@/lib/settings";

const slugOf = (href: string) => /^\/products\/([^/?#]+)/.exec(href)?.[1];

/** Banners can point at a product that was later deleted or hidden: send those to the shop page instead (reels open Instagram). */
async function fixDeadLinks<T extends { href: string; cta: string }>(items: T[]): Promise<T[]> {
  const slugs = items.map((i) => slugOf(i.href)).filter((s): s is string => !!s);
  if (!slugs.length) return items;
  try {
    await connectDB();
    const live = new Set((await Product.find({ slug: { $in: slugs }, active: true }).select("slug").lean()).map((p) => p.slug));
    return items.map((i) => {
      const slug = slugOf(i.href);
      return slug && !live.has(slug) ? { ...i, href: "/products", cta: "Shop the collection" } : i;
    });
  } catch {
    return items;
  }
}

/** GET /api/site: storefront content (offer bar, hero, banners, reels) and the live category menu. */
export async function GET() {
  const [settings, catalog] = await Promise.all([getSettings(), getCatalog()]);
  const banners = await fixDeadLinks(settings.banners);
  return Response.json({ settings: { ...settings, banners }, catalog });
}
