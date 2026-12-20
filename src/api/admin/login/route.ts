import crypto from "node:crypto";
import { cookies } from "@/lib/cookies";
import { ADMIN_COOKIE, ADMIN_SESSION_SECONDS, createAdminToken } from "@/lib/auth";
import { checkAdminPassword } from "@/lib/admin-password";
import { clearAttempts, clientIp, tooManyAttempts } from "@/lib/rate-limit";


const digest = (s: string) => crypto.createHash("sha256").update(s).digest();
const same = (a: string, b: string) => crypto.timingSafeEqual(digest(a), digest(b));

export async function POST(req: Request) {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return Response.json({ error: "Admin login is not configured" }, { status: 500 });

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const email = String(b.email ?? "").trim().toLowerCase();
  const password = String(b.password ?? "");
  // 8 tries per visitor and 30 in total per 15 minutes (the total can't be dodged by faking the IP).
  const ipKey = `admin:${clientIp(req)}`;
  if (tooManyAttempts(ipKey) || tooManyAttempts("admin:all", 30)) {
    return Response.json({ error: "Too many login attempts. Please wait 15 minutes and try again." }, { status: 429 });
  }
  // Evaluate both, so the response time doesn't reveal which one was wrong.
  const okEmail = same(email, ADMIN_EMAIL.trim().toLowerCase());
  const okPassword = await checkAdminPassword(password);
  if (!(okEmail && okPassword)) {
    await new Promise((r) => setTimeout(r, 600));
    return Response.json({ error: "Wrong email or password" }, { status: 401 });
  }

  clearAttempts(ipKey);
  const jar = await cookies();
  jar.set(ADMIN_COOKIE, await createAdminToken(email), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_SESSION_SECONDS,
  });
  return Response.json({ ok: true });
}
