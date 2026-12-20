
import { CATEGORY_IMAGES, COLLECTIONS, type CollectionKey } from "./constants";
import { connectDB } from "./db";
import { Category, type CategoryDoc } from "./models/Category";

export interface CatalogCategory {
  name: string;
  collection: CollectionKey;
  image: string;
}

export interface CatalogCollection {
  key: CollectionKey;
  label: string;
  blurb: string;
  image: string;
  categories: CatalogCategory[];
}

/** Plain data (safe to pass to client components). */
export interface Catalog {
  /** Only collections that have at least one live category. */
  collections: CatalogCollection[];
  categories: CatalogCategory[];
}

export const COLLECTION_KEYS = Object.keys(COLLECTIONS) as CollectionKey[];

function defaults(): CatalogCategory[] {
  return COLLECTION_KEYS.flatMap((key) =>
    (COLLECTIONS[key].categories as readonly string[]).map((name) => ({ name, collection: key, image: CATEGORY_IMAGES[name] ?? "" })),
  );
}

export function buildCatalog(categories: CatalogCategory[]): Catalog {
  const collections = COLLECTION_KEYS.map((key) => ({
    key,
    label: COLLECTIONS[key].label,
    blurb: COLLECTIONS[key].blurb,
    image: COLLECTIONS[key].image,
    categories: categories.filter((c) => c.collection === key),
  })).filter((c) => c.categories.length > 0);
  return { collections, categories };
}

/** First run: copy the built-in categories into the database so they become editable. */
let seeded = false;
async function seedIfEmpty() {
  if (seeded) return; // checked once per server start, to save a database trip on every page
  if ((await Category.estimatedDocumentCount()) > 0) return void (seeded = true);
  await Category.insertMany(defaults().map((c, i) => ({ name: c.name, group: c.collection, image: c.image, sort: i, active: true })), { ordered: false }).catch(() => {});
}

/** Live categories from the database, grouped by collection. Cached per request. Never throws. */
export const getCatalog = async (): Promise<Catalog> => {
  try {
    await connectDB();
    await seedIfEmpty();
    const rows = await Category.find({ active: true }).sort({ sort: 1, name: 1 }).lean<CategoryDoc[]>();
    return buildCatalog(rows.map((r) => ({ name: r.name, collection: r.group, image: r.image })));
  } catch (e) {
    console.error("getCatalog: using built-in categories", e);
    return buildCatalog(defaults());
  }
};

export const collectionOf = (catalog: Catalog, category?: string) =>
  category ? catalog.categories.find((c) => c.name === category)?.collection : undefined;
