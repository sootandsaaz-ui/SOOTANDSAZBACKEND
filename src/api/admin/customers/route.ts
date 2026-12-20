import { adminGuard } from "@/lib/admin";
import { listCustomers } from "@/lib/customers";
import { connectDB } from "@/lib/db";

/** GET /api/admin/customers: everyone with an account or a paid order. */
export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  await connectDB();
  return Response.json({ customers: await listCustomers() });
}
