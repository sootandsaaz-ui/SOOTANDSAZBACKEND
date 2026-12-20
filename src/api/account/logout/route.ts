import { endSession } from "@/lib/customer-auth";


export async function POST() {
  await endSession();
  return Response.json({ ok: true });
}
