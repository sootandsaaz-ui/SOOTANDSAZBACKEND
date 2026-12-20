import { adminGuard } from "@/lib/admin";
import { categoryNames } from "@/lib/admin-categories";
import { connectDB } from "@/lib/db";

/** GET /api/admin/category-names: every category (shown or hidden), in menu order. */
export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  await connectDB();
  return Response.json({ categories: await categoryNames() });
}
