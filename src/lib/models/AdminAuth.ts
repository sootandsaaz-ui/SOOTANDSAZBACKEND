import { Schema, model, models, type Model } from "mongoose";

/** The admin's password once it has been changed with "Forgot password?". Until then ADMIN_PASSWORD is used. One document (key "admin"). */
export interface AdminAuthDoc {
  key: string;
  /** scrypt hash of the new password. */
  passwordHash?: string;
  /** scrypt hash of the ADMIN_PASSWORD it replaced: setting a new ADMIN_PASSWORD on the server takes over again. */
  replacedHash?: string;
  /** Logins from before this moment no longer work. */
  changedAt?: Date;
  /** SHA-256 of the emailed reset token, and when it stops working. */
  resetHash?: string;
  resetExpires?: Date;
}

const AdminAuthSchema = new Schema<AdminAuthDoc>({
  key: { type: String, required: true, unique: true },
  passwordHash: String,
  replacedHash: String,
  changedAt: Date,
  resetHash: String,
  resetExpires: Date,
});

export const AdminAuth = (models.AdminAuth as Model<AdminAuthDoc>) || model<AdminAuthDoc>("AdminAuth", AdminAuthSchema);
