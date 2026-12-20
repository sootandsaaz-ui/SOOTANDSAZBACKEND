/**
 * Tiny in-memory limiter (logins, checkout). Per server instance only, so it slows down
 * password guessing and spam rather than being a hard guarantee.
 */
const hits = new Map<string, { n: number; until: number }>();

export function tooManyAttempts(key: string, max = 8, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.until < now) {
    hits.set(key, { n: 1, until: now + windowMs });
    return false;
  }
  h.n += 1;
  if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
  return h.n > max;
}

export const clearAttempts = (key: string) => hits.delete(key);

/**
 * Best-effort visitor IP. X-Forwarded-For can be faked by the client, so never rely on it alone:
 * always pair an IP limit with a limit on something the attacker can't rotate (email, phone…).
 */
export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
