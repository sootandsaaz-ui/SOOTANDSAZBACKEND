import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** One part of a blog post: one photo (or several, shown as a collage) and its own text. */
const SectionSchema = new Schema(
  {
    heading: { type: String, default: "" },
    text: { type: String, default: "" },
    images: { type: [String], default: [] },
  },
  { _id: false },
);

/** A blog ("Journal") post, written in the admin. */
const PostSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    /** One or two sentences: shown on the blog page, in Google results and in link previews. */
    excerpt: { type: String, default: "" },
    cover: { type: String, default: "" },
    sections: { type: [SectionSchema], default: [] },
    /** Search words people might use, comma separated. */
    keywords: { type: [String], default: [] },
    published: { type: Boolean, default: false, index: true },
    publishedAt: { type: Date },
  },
  { timestamps: true },
);

export type PostType = InferSchemaType<typeof PostSchema>;

export const Post = (models.Post as Model<PostType>) || model<PostType>("Post", PostSchema);
