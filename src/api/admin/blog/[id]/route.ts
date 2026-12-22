import { isValidObjectId } from "mongoose";
import { adminGuard } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { Post } from "@/lib/models/Post";
import { parsePost } from "@/lib/posts";

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ error: "Post not found" }, { status: 404 });

export async function GET(_req: Request, { params }: Ctx) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return notFound();
  await connectDB();
  const post = await Post.findById(id).lean();
  return post ? Response.json({ post }) : notFound();
}

export async function PUT(req: Request, { params }: Ctx) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return notFound();
  const parsed = parsePost(await req.json().catch(() => null));
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  await connectDB();
  const old = await Post.findById(id).select("publishedAt").lean();
  if (!old) return notFound();
  try {
    // The date a post first went live stays, so editing it later doesn't move it to the top.
    const publishedAt = parsed.data.published ? (old.publishedAt ?? new Date()) : old.publishedAt;
    const post = await Post.findByIdAndUpdate(id, { $set: { ...parsed.data, ...(publishedAt ? { publishedAt } : {}) } }, { new: true }).lean();
    return post ? Response.json({ post }) : notFound();
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return Response.json({ error: "Another post already uses this web address" }, { status: 409 });
    throw e;
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return notFound();
  await connectDB();
  const r = await Post.deleteOne({ _id: id });
  return r.deletedCount ? Response.json({ ok: true }) : notFound();
}
