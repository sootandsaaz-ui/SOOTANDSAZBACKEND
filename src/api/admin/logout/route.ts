import { cookies } from "@/lib/cookies";
import { ADMIN_COOKIE } from "@/lib/auth";

/** Clears the admin session. Relative redirect, so it lands on the admin app's own login page. */
export async function POST() {
  (await cookies()).delete(ADMIN_COOKIE);
  return new Response(null, { status: 303, headers: { Location: "/admin/login" } });
}
