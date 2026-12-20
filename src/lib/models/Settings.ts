import { Schema, model, models, type Model } from "mongoose";

/** Storefront content edited from /admin/storefront. There is only ever one document (key "site"). */
const ReelSchema = new Schema(
  {
    title: { type: String, required: true },
    caption: { type: String, default: "" },
    video: { type: String, required: true },
    poster: { type: String, default: "" },
    href: { type: String, default: "/products" },
    cta: { type: String, default: "Shop now" },
  },
  { _id: false },
);

const BannerSchema = new Schema(
  {
    image: { type: String, required: true },
    mobileImage: { type: String, default: "" },
    eyebrow: { type: String, default: "" },
    title: { type: String, default: "" },
    text: { type: String, default: "" },
    href: { type: String, default: "/products" },
    cta: { type: String, default: "Shop now" },
  },
  { _id: false },
);

const SettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "site" },
    ticker: { type: [String], default: undefined },
    hero: {
      eyebrow: String,
      line1: String,
      line2: String,
      lead: String,
      videoDesktop: String,
      videoMobile: String,
      posterDesktop: String,
      posterMobile: String,
    },
    reels: { type: [ReelSchema], default: undefined },
    banners: { type: [BannerSchema], default: undefined },
  },
  { timestamps: true },
);

export interface SettingsDoc {
  ticker?: string[];
  hero?: Partial<Record<"eyebrow" | "line1" | "line2" | "lead" | "videoDesktop" | "videoMobile" | "posterDesktop" | "posterMobile", string>>;
  reels?: { title: string; caption: string; video: string; poster: string; href: string; cta: string }[];
  banners?: { image: string; mobileImage: string; eyebrow: string; title: string; text: string; href: string; cta: string }[];
  updatedAt?: Date;
}

export const Settings = (models.Settings as Model<SettingsDoc & { key: string }>) || model("Settings", SettingsSchema);
