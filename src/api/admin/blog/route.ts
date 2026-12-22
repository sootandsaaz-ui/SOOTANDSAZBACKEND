import { adminGuard } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { Post } from "@/lib/models/Post";
import { parsePost } from "@/lib/posts";

/** GET: every post, drafts included, newest first. */
export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  await connectDB();
  const posts = await Post.find().sort({ createdAt: -1 }).select("title slug cover published publishedAt createdAt updatedAt sections.images").lean();
  return Response.json({ posts: posts.map(({ sections, ...p }) => ({ ...p, photos: sections.reduce((n, s) => n + s.images.length, 0) })) });
}

/** POST: a new post. */
export async function POST(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const parsed = parsePost(await req.json().catch(() => null));
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  await connectDB();
  try {
    const post = await Post.create({ ...parsed.data, publishedAt: parsed.data.published ? new Date() : undefined });
    return Response.json({ post }, { status: 201 });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return Response.json({ error: "Another post already uses this web address" }, { status: 409 });
    throw e;
  }
}
