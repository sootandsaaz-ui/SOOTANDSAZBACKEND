import { collectionOf, getCatalog } from "@/lib/catalog";
import { connectDB } from "@/lib/db";
import { Product } from "@/lib/models/Product";

const SORTS: Record<string, Record<string, 1 | -1>> = {
  new: { createdAt: -1 },
  "price-asc": { price: 1 },
  "price-desc": { price: -1 },
};

/**
 * GET /api/products?category=&collection=&q=&sort=new|price-asc|price-desc
 * Live products plus what the shop page needs for its collection tabs and filter chips.
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const category = sp.get("category") || undefined;
  const q = sp.get("q")?.trim().slice(0, 80);
  const sort = sp.get("sort") ?? "new";
  const catalog = await getCatalog();
  const rawCollection = sp.get("collection");
  // A category implies its collection, so the chips stay scoped while browsing one.
  const collection = catalog.collections.find((c) => c.key === rawCollection)?.key ?? collectionOf(catalog, category);
  const col = catalog.collections.find((c) => c.key === collection);
  const colCats = col ? col.categories.map((c) => c.name) : [];

  await connectDB();
  const filter: Record<string, unknown> = { active: true };
  if (category) filter.category = category;
  else if (col) filter.category = { $in: colCats };
  if (q) filter.$text = { $search: q };

  const [products, inStock] = await Promise.all([
    Product.find(filter).sort(Object.hasOwn(SORTS, sort) ? SORTS[sort] : SORTS.new).limit(200).lean(),
    Product.distinct("category", { active: true }).exec() as Promise<string[]>,
  ]);
  const known: string[] = col ? colCats : catalog.categories.map((c) => c.name);
  const chips = col
    ? known.filter((c) => inStock.includes(c))
    : [...known.filter((c) => inStock.includes(c)), ...inStock.filter((c) => !known.includes(c))];

  return Response.json({
    products,
    chips,
    collection: col ? { key: col.key, label: col.label } : null,
    collections: catalog.collections.map((c) => ({ key: c.key, label: c.label })),
  });
}
