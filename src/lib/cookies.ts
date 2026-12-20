import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Request-scoped cookie jar, so handlers can call `cookies()` like they would in Next.js.
 * The HTTP adapter (src/http.ts) fills it from the incoming request and writes any
 * changes back as Set-Cookie headers on the response.
 */
export interface CookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none";
  path?: string;
  maxAge?: number;
}

export interface CookieJar {
  incoming: Map<string, string>;
  outgoing: string[];
}

export const cookieStore = new AsyncLocalStorage<CookieJar>();

export function parseCookies(header: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    try {
      map.set(k, decodeURIComponent(v));
    } catch {
      map.set(k, v);
    }
  }
  return map;
}

function serialize(name: string, value: string, o: CookieOptions = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${o.path ?? "/"}`];
  if (o.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(o.maxAge)}`);
  if (o.httpOnly) parts.push("HttpOnly");
  if (o.secure) parts.push("Secure");
  if (o.sameSite) parts.push(`SameSite=${o.sameSite[0].toUpperCase()}${o.sameSite.slice(1)}`);
  return parts.join("; ");
}

/** Same shape as Next's `cookies()` for the bits this app uses. */
export async function cookies() {
  const jar = cookieStore.getStore();
  if (!jar) throw new Error("cookies() called outside a request");
  return {
    get: (name: string) => (jar.incoming.has(name) ? { name, value: jar.incoming.get(name)! } : undefined),
    has: (name: string) => jar.incoming.has(name),
    set: (name: string, value: string, o?: CookieOptions) => {
      jar.incoming.set(name, value);
      jar.outgoing.push(serialize(name, value, o));
    },
    delete: (name: string) => {
      jar.incoming.delete(name);
      jar.outgoing.push(serialize(name, "", { path: "/", maxAge: 0 }));
    },
  };
}
