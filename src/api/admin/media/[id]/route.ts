import mongoose from "mongoose";
import { adminGuard } from "@/lib/admin";
import { mediaBucket } from "@/lib/media";


/** Delete an uploaded file. Pages still pointing at it will show a broken image, so remove it there first. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const bucket = await mediaBucket();
  try {
    await bucket.delete(new mongoose.Types.ObjectId(id));
  } catch {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return Response.json({ ok: true });
}
