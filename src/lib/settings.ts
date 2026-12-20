import { FREE_SHIPPING_ABOVE, INSTAGRAM_HANDLE } from "./constants";
import { connectDB } from "./db";
import { formatINR } from "./format";
import { Settings, type SettingsDoc } from "./models/Settings";

export interface Reel {
  title: string;
  caption: string;
  video: string;
  poster: string;
  href: string;
  cta: string;
}

export interface Banner {
  image: string;
  /** Optional taller crop for phones. */
  mobileImage: string;
  eyebrow: string;
  title: string;
  text: string;
  href: string;
  cta: string;
}

export interface SiteSettings {
  ticker: string[];
  hero: {
    eyebrow: string;
    /** First headline line. */
    line1: string;
    /** Second line; wrap a word in *stars* to set it in italic gold. */
    line2: string;
    lead: string;
    videoDesktop: string;
    videoMobile: string;
    posterDesktop: string;
    posterMobile: string;
  };
  reels: Reel[];
  /** Promotional slides on the home page (sale, new collection…). */
  banners: Banner[];
}

/** What the site shows until something is saved in the admin. */
const DEFAULT_BANNERS: Banner[] = [
  {
    image: "/images/products/patchwork-kantha-top-1.jpg",
    mobileImage: "",
    eyebrow: "The Rangrez collection",
    title: "Patchwork, pieced by hand",
    text: "Block-printed cottons stitched together with kantha running stitch. No two are alike.",
    href: "/products/patchwork-kantha-smocked-top",
    cta: "Shop Rangrez",
  },
];

export const DEFAULT_SETTINGS: SiteSettings = {
  ticker: [
    `Free shipping on orders above ${formatINR(FREE_SHIPPING_ABOVE)}`,
    "Short kurtis, co-ords & festive sets · made in Jodhpur",
    `New drops land first on Instagram · ${INSTAGRAM_HANDLE}`,
    "Secure payments: UPI, cards & netbanking",
  ],
  hero: {
    eyebrow: "Handwoven · Handcrafted · Made in India",
    line1: "Threads of heritage,",
    line2: "*adorned* for today.",
    lead: "Block-printed short kurtis, co-ord sets, festive suits and hand-pieced patchwork tops, from Jodhpur.",
    videoDesktop: "/videos/hero.mp4",
    videoMobile: "/videos/hero-mobile.mp4",
    posterDesktop: "/images/hero-poster.jpg",
    posterMobile: "/images/hero-poster-mobile.jpg",
  },
  reels: [
    { title: "Rangrez Patch Top", caption: "Patchwork kantha top × bandana, shot across Jodhpur", video: "/videos/reels/rangrez.mp4", poster: "/images/reels/rangrez.jpg", href: "/products/patchwork-kantha-smocked-top", cta: "Shop the top" },
    { title: "Short kurti obsession", caption: "Pink, indigo and black block prints", video: "/videos/reels/short-kurti.mp4", poster: "/images/reels/short-kurti.jpg", href: "/products?category=Kurtis", cta: "Shop kurtis" },
    { title: "The Laila set", caption: "Square kurti with bell-bottom pants", video: "/videos/reels/laila.mp4", poster: "/images/reels/laila.jpg", href: "/products/the-laila-set", cta: "Shop the Laila set" },
    { title: "Kurti season is back", caption: "Cotton short kurtis, styled four ways", video: "/videos/reels/kurti-season.mp4", poster: "/images/reels/kurti-season.jpg", href: "/products?category=Kurtis", cta: "Shop kurtis" },
    { title: "Festive edit", caption: "Suit sets with dupattas for the season", video: "/videos/reels/diwali.mp4", poster: "/images/reels/diwali.jpg", href: "/products?category=Festive%20Suit%20Sets", cta: "Shop festive" },
    { title: "Twinning, krein?", caption: "Matching cotton prints for two", video: "/videos/reels/twinning.mp4", poster: "/images/reels/twinning.jpg", href: "/products?category=Shirts", cta: "Shop the shirts" },
  ],
  banners: DEFAULT_BANNERS,
};

/** Saved settings merged over the defaults. Never throws: a DB outage just means default content. */
export async function getSettings(): Promise<SiteSettings> {
  try {
    await connectDB();
    const doc = await Settings.findOne({ key: "site" }).lean<SettingsDoc>();
    return merge(doc);
  } catch (e) {
    console.error("getSettings: falling back to defaults", e);
    return DEFAULT_SETTINGS;
  }
}

function merge(doc: SettingsDoc | null): SiteSettings {
  if (!doc) return DEFAULT_SETTINGS;
  const hero = { ...DEFAULT_SETTINGS.hero };
  for (const [k, v] of Object.entries(doc.hero ?? {})) if (typeof v === "string" && v.trim()) hero[k as keyof typeof hero] = v;
  return {
    ticker: doc.ticker?.length ? doc.ticker : DEFAULT_SETTINGS.ticker,
    hero,
    reels: Array.isArray(doc.reels) ? doc.reels : DEFAULT_SETTINGS.reels,
    banners: Array.isArray(doc.banners) ? doc.banners : DEFAULT_SETTINGS.banners,
  };
}

// ── Validation for the admin API ──

const s = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
/** Site paths or our media URLs only (no javascript: etc.). */
const path = (v: unknown) => {
  const x = s(v, 500);
  return x.startsWith("/") && !x.startsWith("//") ? x : x && /^https:\/\/\S+$/i.test(x) ? x : "";
};

export function parseSettings(v: unknown): { data: SiteSettings } | { error: string } {
  const b = (v ?? {}) as Record<string, unknown>;
  const ticker = (Array.isArray(b.ticker) ? b.ticker : []).map((t) => s(t, 120)).filter(Boolean).slice(0, 8);
  const h = (b.hero ?? {}) as Record<string, unknown>;
  const hero: SiteSettings["hero"] = {
    eyebrow: s(h.eyebrow, 80),
    line1: s(h.line1, 60),
    line2: s(h.line2, 60),
    lead: s(h.lead, 240),
    videoDesktop: path(h.videoDesktop),
    videoMobile: path(h.videoMobile),
    posterDesktop: path(h.posterDesktop),
    posterMobile: path(h.posterMobile),
  };
  if (!hero.line1) return { error: "The hero headline (line 1) can't be empty" };
  const reels: Reel[] = [];
  for (const [i, r] of (Array.isArray(b.reels) ? b.reels : []).slice(0, 12).entries()) {
    const x = (r ?? {}) as Record<string, unknown>;
    const reel = { title: s(x.title, 60), caption: s(x.caption, 120), video: path(x.video), poster: path(x.poster), href: path(x.href) || "/products", cta: s(x.cta, 30) || "Shop now" };
    if (!reel.title) return { error: `Reel ${i + 1} needs a title` };
    if (!reel.video) return { error: `Reel ${i + 1} needs a video` };
    reels.push(reel);
  }
  const banners: Banner[] = [];
  for (const [i, r] of (Array.isArray(b.banners) ? b.banners : []).slice(0, 8).entries()) {
    const x = (r ?? {}) as Record<string, unknown>;
    const banner = {
      image: path(x.image),
      mobileImage: path(x.mobileImage),
      eyebrow: s(x.eyebrow, 60),
      title: s(x.title, 80),
      text: s(x.text, 200),
      href: path(x.href) || "/products",
      cta: s(x.cta, 30) || "Shop now",
    };
    if (!banner.image) return { error: `Banner ${i + 1} needs a photo` };
    banners.push(banner);
  }
  return { data: { ticker, hero, reels, banners } };
}
