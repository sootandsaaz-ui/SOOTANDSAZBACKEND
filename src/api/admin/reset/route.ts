import { MIN_ADMIN_PASSWORD, resetAdminPassword } from "@/lib/admin-password";
import { tooManyAttempts } from "@/lib/rate-limit";

/** POST { token, password }: sets a new admin password from an emailed link. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const token = String(b?.token ?? "");
  const password = String(b?.password ?? "");
  if (password.length < MIN_ADMIN_PASSWORD) return Response.json({ error: `Password must be at least ${MIN_ADMIN_PASSWORD} characters` }, { status: 400 });
  if (tooManyAttempts("admin-reset", 30)) return Response.json({ error: "Too many tries. Please wait 15 minutes." }, { status: 429 });
  if (!/^[a-f0-9]{64}$/.test(token) || !(await resetAdminPassword(token, password))) {
    return Response.json({ error: "This link has expired or was already used. Please ask for a new one." }, { status: 400 });
  }
  return Response.json({ ok: true });
}
