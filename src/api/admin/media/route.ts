import { Readable } from "node:stream";
import { adminGuard } from "@/lib/admin";
import { MAX_UPLOAD_BYTES, MEDIA_TYPES, mediaBucket, mediaUrl } from "@/lib/media";


/** Upload one photo or video (multipart field "file"). Returns its public URL. */
export async function POST(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file uploaded" }, { status: 400 });

  const kind = MEDIA_TYPES[file.type];
  if (!kind) return Response.json({ error: "Use a JPG, PNG or WebP photo, or an MP4 / WebM video" }, { status: 415 });
  if (file.size > MAX_UPLOAD_BYTES) {
    return Response.json(
      { error: `File is ${(file.size / 1048576).toFixed(1)} MB. The limit is 4 MB. Shorten or compress the video and try again.` },
      { status: 413 },
    );
  }

  const bucket = await mediaBucket();
  const name = file.name.replace(/[^\w.\-]+/g, "-").slice(0, 100) || kind;
  const data = Buffer.from(await file.arrayBuffer());
  const upload = bucket.openUploadStream(name, { metadata: { contentType: file.type, kind } });
  await new Promise<void>((resolve, reject) => {
    Readable.from(data).pipe(upload).on("finish", () => resolve()).on("error", reject);
  });

  const id = String(upload.id);
  return Response.json({ id, url: mediaUrl(id), kind, size: file.size }, { status: 201 });
}

/** Recent uploads, newest first (for picking an existing file). */
export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  const bucket = await mediaBucket();
  const files = await bucket.find({}).sort({ uploadDate: -1 }).limit(200).toArray();
  return Response.json({
    files: files.map((f) => ({
      id: String(f._id),
      url: mediaUrl(String(f._id)),
      name: f.filename,
      kind: f.metadata?.kind ?? "image",
      size: f.length,
      uploadedAt: f.uploadDate,
    })),
  });
}
