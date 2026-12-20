import mongoose from "mongoose";
import { connectDB } from "./db";

/**
 * Uploaded photos and videos live in MongoDB GridFS (bucket "media"), so the shop
 * needs no separate file host. Files are served by /api/media/[id].
 */
export const MEDIA_TYPES: Record<string, "image" | "video"> = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "video/mp4": "video",
  "video/webm": "video",
};

/** Vercel caps request bodies at 4.5 MB; photos are compressed in the browser first. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export async function mediaBucket() {
  await connectDB();
  const db = mongoose.connection.db;
  if (!db) throw new Error("MongoDB not connected");
  return new mongoose.mongo.GridFSBucket(db, { bucketName: "media" });
}

export const mediaUrl = (id: string) => `/api/media/${id}`;
