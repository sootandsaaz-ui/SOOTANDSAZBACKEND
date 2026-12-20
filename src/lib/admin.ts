import { cookies } from "@/lib/cookies";
import { passwordChangedAt } from "./admin-password";
import { ADMIN_COOKIE, adminSessionStart } from "./auth";

export async function isAdmin() {
  const jar = await cookies();
  const started = await adminSessionStart(jar.get(ADMIN_COOKIE)?.value);
  if (started === null) return false;
  // Changing the password logs out every older session. (Session times are in whole seconds.)
  return started >= Math.floor((await passwordChangedAt()) / 1000) * 1000;
}

/**
 * For admin API routes: returns a 401 response if not signed in, else null.
 * (Checked here as well as in middleware, so a route is never open if middleware is skipped.)
 */
export async function adminGuard(): Promise<Response | null> {
  return (await isAdmin()) ? null : Response.json({ error: "Unauthorized" }, { status: 401 });
}
