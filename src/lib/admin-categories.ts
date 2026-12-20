import { getCatalog } from "./catalog";
import { Category } from "./models/Category";

/** Category names for the product form: every category in the admin (shown or hidden), in menu order. */
export async function categoryNames(): Promise<string[]> {
  await getCatalog(); // seeds built-ins on first use
  const rows = await Category.find().sort({ sort: 1, name: 1 }).select("name").lean();
  return rows.map((r) => r.name);
}
