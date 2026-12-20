import crypto from "node:crypto";
import { promisify } from "node:util";
import { SignJWT, jwtVerify } from "jose";
import { isValidObjectId } from "mongoose";
import { cookies } from "@/lib/cookies";
import { connectDB } from "./db";
import { Customer } from "./models/Customer";

export const CUSTOMER_COOKIE = "ss_customer";
const SESSION_DAYS = 30;
const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

/** Separate signing key from the admin one, so a customer token can never pass as an admin token. */
function key() {
  const s = process.env.ADMIN_JWT_SECRET;
  if (!s || s.length < 32) throw new Error("ADMIN_JWT_SECRET must be at least 32 characters");
  return new Uint8Array(crypto.createHash("sha256").update(`customer-session:${s}`).digest());
}

export async function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export async function verifyPassword(pw: string, stored: string) {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const hash = await scrypt(pw, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(hashHex, "hex");
  return expected.length === hash.length && crypto.timingSafeEqual(expected, hash);
}

/** Sets the login cookie on the response being built (route handlers / server actions). */
export async function startSession(customerId: string) {
  const token = await new SignJWT({ role: "customer" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(customerId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key());
  (await cookies()).set(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function endSession() {
  (await cookies()).delete(CUSTOMER_COOKIE);
}

/** The logged-in shopper's id, or null. Cheap: no database call. */
export async function currentCustomerId(): Promise<string | null> {
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return payload.role === "customer" && typeof payload.sub === "string" && isValidObjectId(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}

/** The logged-in shopper's record (without password), or null if logged out or the account was deleted. */
export async function currentCustomer() {
  const id = await currentCustomerId();
  if (!id) return null;
  await connectDB();
  return Customer.findById(id).lean();
}
