import { connectDB } from "@/lib/db";
import { Post } from "@/lib/models/Post";

/** GET /api/blog/:slug: one published post, plus up to three others to read next. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await connectDB();
  const post = await Post.findOne({ slug: String(slug).toLowerCase(), published: true }).lean();
  if (!post) return Response.json({ error: "Not found" }, { status: 404 });
  const more = await Post.find({ published: true, _id: { $ne: post._id } }).sort({ publishedAt: -1 }).limit(3).select("title slug excerpt cover publishedAt").lean();
  return Response.json({ post, more });
}
