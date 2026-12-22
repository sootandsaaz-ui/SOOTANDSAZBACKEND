import { slugify } from "./format";

type Result<T> = { data: T } | { error: string };
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
/** Our uploaded files, site paths or https links only (never javascript: and the like). */
const media = (v: unknown) => {
  const x = str(v, 500);
  return (x.startsWith("/") && !x.startsWith("//")) || /^https:\/\/\S+$/i.test(x) ? x : "";
};

export interface PostInput {
  title: string;
  slug: string;
  excerpt: string;
  cover: string;
  sections: { heading: string; text: string; images: string[] }[];
  keywords: string[];
  published: boolean;
}

export function parsePost(v: unknown): Result<PostInput> {
  const b = (v ?? {}) as Record<string, unknown>;
  const title = str(b.title, 140);
  if (title.length < 3) return { error: "Give the post a title" };
  const slug = slugify(str(b.slug, 100) || title);
  if (!slug) return { error: "The web address can only use letters and numbers" };
  const sections = (Array.isArray(b.sections) ? b.sections : []).slice(0, 40).map((s) => {
    const x = (s ?? {}) as Record<string, unknown>;
    return { heading: str(x.heading, 140), text: str(x.text, 8000), images: (Array.isArray(x.images) ? x.images : []).map(media).filter(Boolean).slice(0, 8) };
  });
  const filled = sections.filter((s) => s.heading || s.text || s.images.length);
  const published = b.published === true;
  if (published && !filled.length) return { error: "Add at least one photo or paragraph before publishing" };
  const keywords = (Array.isArray(b.keywords) ? b.keywords : String(b.keywords ?? "").split(","))
    .map((k) => str(k, 60).toLowerCase())
    .filter(Boolean)
    .slice(0, 15);
  return {
    data: {
      title,
      slug,
      excerpt: str(b.excerpt, 300),
      // Without a cover, the first photo of the post is used.
      cover: media(b.cover) || filled.find((s) => s.images.length)?.images[0] || "",
      sections: filled,
      keywords: [...new Set(keywords)],
      published,
    },
  };
}
