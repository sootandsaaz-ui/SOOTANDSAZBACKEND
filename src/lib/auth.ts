import { SignJWT, jwtVerify } from "jose";

/** Edge-safe (used by middleware): no Node-only imports in this file. */
export const ADMIN_COOKIE = "ss_admin";
export const ADMIN_SESSION_SECONDS = 60 * 60 * 24 * 7;

function secret() {
  const s = process.env.ADMIN_JWT_SECRET;
  if (!s || s.length < 32) throw new Error("ADMIN_JWT_SECRET must be at least 32 characters");
  return new TextEncoder().encode(s);
}

export async function createAdminToken(email: string) {
  return new SignJWT({ role: "admin", email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_SESSION_SECONDS}s`)
    .sign(secret());
}

/** When the session was started (ms), or null if the token isn't a valid admin session. */
export async function adminSessionStart(token: string | undefined): Promise<number | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.role === "admin" ? (payload.iat ?? 0) * 1000 : null;
  } catch {
    return null;
  }
}
