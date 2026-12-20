import { Readable } from "node:stream";
import mongoose from "mongoose";
import { mediaBucket } from "@/lib/media";


const notFound = () => new Response("Not found", { status: 404 });

/**
 * Public: streams an uploaded photo/video from GridFS.
 * Supports HTTP Range requests (Safari won't play video without them) and long-lived caching,
 * since a file never changes once uploaded (a new upload gets a new id).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return notFound();
  const bucket = await mediaBucket();
  const _id = new mongoose.Types.ObjectId(id);
  const file = (await bucket.find({ _id }).limit(1).toArray())[0];
  if (!file) return notFound();

  const size = file.length;
  const headers: Record<string, string> = {
    "Content-Type": file.metadata?.contentType ?? "application/octet-stream",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
    ETag: `"${id}"`,
  };
  if (req.headers.get("if-none-match") === headers.ETag) return new Response(null, { status: 304, headers });

  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const stream = bucket.openDownloadStream(_id, { start, end: end + 1 });
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }

  const stream = bucket.openDownloadStream(_id);
  return new Response(Readable.toWeb(stream) as ReadableStream, { headers: { ...headers, "Content-Length": String(size) } });
}
