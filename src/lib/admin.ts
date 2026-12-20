import { cookies } from "@/lib/cookies";
import { ADMIN_COOKIE, verifyAdminToken } from "./auth";

export async function isAdmin() {
  const jar = await cookies();
  return verifyAdminToken(jar.get(ADMIN_COOKIE)?.value);
}

/**
 * For admin API routes: returns a 401 response if not signed in, else null.
 * (Checked here as well as in middleware, so a route is never open if middleware is skipped.)
 */
export async function adminGuard(): Promise<Response | null> {
  return (await isAdmin()) ? null : Response.json({ error: "Unauthorized" }, { status: 401 });
}
