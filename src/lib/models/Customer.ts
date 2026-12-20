import { Schema, model, models, type Model } from "mongoose";

/** A shopper's account (needed to check out). */
const CustomerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: "" },
    /** scrypt hash, "salt:hash" in hex. Never sent to the browser. */
    passwordHash: { type: String, required: true, select: false },
    address: {
      address: String,
      city: String,
      state: String,
      pincode: String,
    },
    lastLoginAt: { type: Date },
    /** SHA-256 of the emailed password-reset token, and when it stops working. */
    resetHash: { type: String, select: false, index: true, sparse: true },
    resetExpires: { type: Date, select: false },
  },
  { timestamps: true },
);

export interface CustomerDoc {
  name: string;
  email: string;
  phone: string;
  passwordHash?: string;
  address?: { address?: string; city?: string; state?: string; pincode?: string };
  lastLoginAt?: Date;
  resetHash?: string;
  resetExpires?: Date;
  createdAt?: Date;
}

export const Customer = (models.Customer as Model<CustomerDoc>) || model<CustomerDoc>("Customer", CustomerSchema);
