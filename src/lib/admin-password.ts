import crypto from "node:crypto";
import { hashPassword, verifyPassword } from "./customer-auth";
import { connectDB } from "./db";
import { AdminAuth } from "./models/AdminAuth";

const KEY = { key: "admin" };
const sha = (s: string) => crypto.createHash("sha256").update(s).digest();
const envPassword = () => process.env.ADMIN_PASSWORD ?? "";
export const MIN_ADMIN_PASSWORD = 12;

/** Is this the admin's password? (The one chosen by reset link, else ADMIN_PASSWORD.) */
export async function checkAdminPassword(password: string) {
  await connectDB();
  const a = await AdminAuth.findOne(KEY).lean();
  if (a?.passwordHash && a.replacedHash && (await verifyPassword(envPassword(), a.replacedHash))) return verifyPassword(password, a.passwordHash);
  return crypto.timingSafeEqual(sha(password), sha(envPassword()));
}

/** Makes a one-hour, one-time reset token. Only its hash is stored. */
export async function createAdminReset() {
  await connectDB();
  const token = crypto.randomBytes(32).toString("hex");
  await AdminAuth.updateOne(KEY, { $set: { resetHash: sha(token).toString("hex"), resetExpires: new Date(Date.now() + 60 * 60 * 1000) } }, { upsert: true });
  return token;
}

/** Sets a new password from a reset token. False if the token is wrong, old or already used. */
export async function resetAdminPassword(token: string, password: string) {
  await connectDB();
  const [passwordHash, replacedHash] = await Promise.all([hashPassword(password), hashPassword(envPassword())]);
  const changedAt = new Date();
  const done = await AdminAuth.findOneAndUpdate(
    { ...KEY, resetHash: sha(token).toString("hex"), resetExpires: { $gt: new Date() } },
    { $set: { passwordHash, replacedHash, changedAt }, $unset: { resetHash: 1, resetExpires: 1 } },
  );
  if (done) since = { at: changedAt.getTime(), read: Date.now() };
  return !!done;
}

/** When the password last changed (ms, 0 = never). Remembered for a minute, so admin pages don't each ask the database. */
let since: { at: number; read: number } | null = null;
export async function passwordChangedAt() {
  if (!since || Date.now() - since.read > 60_000) {
    await connectDB();
    const a = await AdminAuth.findOne(KEY).select("changedAt").lean();
    since = { at: a?.changedAt?.getTime() ?? 0, read: Date.now() };
  }
  return since.at;
}
