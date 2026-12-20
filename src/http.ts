import { Readable } from "node:stream";
import type { Request as ExpressRequest, Response as ExpressResponse } from "express";
import { cookieStore, parseCookies } from "./lib/cookies";

/**
 * A route handler in the web-standard style: takes a Fetch `Request`, returns a Fetch `Response`.
 * `params` mirrors the URL parameters (e.g. :id), wrapped in a Promise like Next.js does.
 */
export type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response> | Response;

/** Runs a web-standard handler inside Express: converts the request in, and the response (incl. streams) out. */
export function adapt(handler: Handler) {
  return async (req: ExpressRequest, res: ExpressResponse) => {
    const url = `${req.protocol}://${req.get("host")}${req.originalUrl}`;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
      else if (v !== undefined) headers.set(k, v);
    }
    const hasBody = !["GET", "HEAD"].includes(req.method) && Buffer.isBuffer(req.body) && req.body.length > 0;
    const request = new Request(url, { method: req.method, headers, body: hasBody ? req.body : undefined });

    const jar = { incoming: parseCookies(req.headers.cookie), outgoing: [] as string[] };
    try {
      const params = Object.fromEntries(Object.entries(req.params).map(([k, v]) => [k, Array.isArray(v) ? v.join("/") : String(v)]));
      const response = await cookieStore.run(jar, () => handler(request, { params: Promise.resolve(params) }));
      res.status(response.status);
      response.headers.forEach((value, key) => {
        if (key.toLowerCase() !== "set-cookie") res.setHeader(key, value);
      });
      const setCookies = [...response.headers.getSetCookie(), ...jar.outgoing];
      if (setCookies.length) res.setHeader("Set-Cookie", setCookies);
      if (!response.body || req.method === "HEAD") return void res.end();
      Readable.fromWeb(response.body as import("node:stream/web").ReadableStream).pipe(res);
    } catch (e) {
      console.error(`${req.method} ${req.originalUrl} failed:`, e);
      if (!res.headersSent) res.status(500).json({ error: "Something went wrong on the server" });
      else res.end();
    }
  };
}
