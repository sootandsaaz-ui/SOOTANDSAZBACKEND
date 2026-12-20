import { isValidObjectId } from "mongoose";
import { adminGuard } from "@/lib/admin";
import { getCatalog } from "@/lib/catalog";
import { connectDB } from "@/lib/db";
import { Category, type CategoryDoc } from "@/lib/models/Category";
import { Product } from "@/lib/models/Product";


const COLLECTIONS = ["clothing", "jewellery", "accessories"] as const;

async function list() {
  await getCatalog(); // seeds the built-in categories on first use
  const [rows, counts] = await Promise.all([
    Category.find().sort({ sort: 1, name: 1 }).lean<(CategoryDoc & { _id: unknown })[]>(),
    Product.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$category", n: { $sum: 1 } } }]),
  ]);
  const byName = new Map(counts.map((c) => [c._id, c.n]));
  return rows.map((r) => ({ id: String(r._id), name: r.name, collection: r.group, image: r.image, active: r.active, products: byName.get(r.name) ?? 0 }));
}

export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  await connectDB();
  return Response.json({ categories: await list() });
}

/**
 * Save the whole list in its new order. Rows without an id are created; existing rows missing
 * from the list are deleted (refused while products still use them); renames carry over to products.
 */
export async function PUT(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  const input = Array.isArray(body?.categories) ? (body.categories as Record<string, unknown>[]) : null;
  if (!input) return Response.json({ error: "Invalid request" }, { status: 400 });

  const rows = input.map((r, i) => ({
    id: typeof r.id === "string" && isValidObjectId(r.id) ? r.id : undefined,
    name: String(r.name ?? "").trim().replace(/\s+/g, " ").slice(0, 40),
    collection: String(r.collection ?? ""),
    image: typeof r.image === "string" && (r.image.startsWith("/") || /^https:\/\//.test(r.image)) ? r.image : "",
    active: r.active !== false,
    sort: i,
  }));
  for (const r of rows) {
    if (!r.name) return Response.json({ error: "Every category needs a name" }, { status: 400 });
    if (!COLLECTIONS.includes(r.collection as (typeof COLLECTIONS)[number])) return Response.json({ error: `Pick a collection for ${r.name}` }, { status: 400 });
  }
  const lower = rows.map((r) => r.name.toLowerCase());
  const dup = lower.find((n, i) => lower.indexOf(n) !== i);
  if (dup) return Response.json({ error: `Two categories are called "${rows[lower.indexOf(dup)].name}"` }, { status: 400 });

  await connectDB();
  const existing = await Category.find().lean<(CategoryDoc & { _id: unknown })[]>();
  const keep = new Set(rows.filter((r) => r.id).map((r) => r.id));
  const removed = existing.filter((e) => !keep.has(String(e._id)));
  for (const r of removed) {
    const n = await Product.countDocuments({ category: r.name });
    if (n) return Response.json({ error: `"${r.name}" still has ${n} product${n > 1 ? "s" : ""}. Move them to another category first, or untick "Show" to hide it.` }, { status: 409 });
  }

  // Free up names first so swaps/renames don't trip the unique index.
  await Category.deleteMany({ _id: { $in: removed.map((r) => r._id) } });
  const byId = new Map(existing.map((e) => [String(e._id), e]));
  for (const r of rows.filter((x) => x.id)) await Category.updateOne({ _id: r.id }, { $set: { name: `__tmp_${r.id}` } });
  for (const r of rows) {
    const doc = { name: r.name, group: r.collection, image: r.image, active: r.active, sort: r.sort };
    if (r.id) {
      await Category.updateOne({ _id: r.id }, { $set: doc });
      const old = byId.get(r.id)?.name;
      if (old && old !== r.name) await Product.updateMany({ category: old }, { $set: { category: r.name } });
    } else await Category.create(doc);
  }

  return Response.json({ categories: await list() });
}
