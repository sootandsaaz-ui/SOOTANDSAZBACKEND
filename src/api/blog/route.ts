import { connectDB } from "@/lib/db";
import { Post } from "@/lib/models/Post";

/** GET /api/blog: published posts, newest first (no body text, for the list page). */
export async function GET() {
  await connectDB();
  const posts = await Post.find({ published: true }).sort({ publishedAt: -1 }).limit(100).select("title slug excerpt cover publishedAt updatedAt").lean();
  return Response.json({ posts });
}
