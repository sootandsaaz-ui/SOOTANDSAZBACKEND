import { Schema, model, models, type Model } from "mongoose";

/** A discount code customers enter at checkout. Managed at /admin/coupons. */
const CouponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    /** percent: value is % off. flat: value is ₹ off. */
    type: { type: String, enum: ["percent", "flat"], required: true },
    value: { type: Number, required: true, min: 1 },
    /** Order subtotal needed before the code works (₹). */
    minOrder: { type: Number, default: 0, min: 0 },
    /** Cap on the discount for percent codes (₹). 0 = no cap. */
    maxDiscount: { type: Number, default: 0, min: 0 },
    /** Total times the code can be used across all customers. 0 = unlimited. */
    usageLimit: { type: Number, default: 0, min: 0 },
    /** Successful (paid) uses so far. */
    used: { type: Number, default: 0 },
    startsAt: { type: Date },
    expiresAt: { type: Date },
    active: { type: Boolean, default: true },
    note: { type: String, default: "" },
  },
  { timestamps: true },
);

export interface CouponDoc {
  code: string;
  type: "percent" | "flat";
  value: number;
  minOrder: number;
  maxDiscount: number;
  usageLimit: number;
  used: number;
  startsAt?: Date;
  expiresAt?: Date;
  active: boolean;
  note: string;
  createdAt?: Date;
}

export const Coupon = (models.Coupon as Model<CouponDoc>) || model<CouponDoc>("Coupon", CouponSchema);
