import { adminGuard } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { getStats } from "@/lib/stats";


export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  await connectDB();
  return Response.json(await getStats());
}
