import { adminGuard } from "@/lib/admin";

/** GET /api/admin/me: 200 when the admin session cookie is valid, else 401. */
export async function GET() {
  return (await adminGuard()) ?? Response.json({ ok: true });
}
