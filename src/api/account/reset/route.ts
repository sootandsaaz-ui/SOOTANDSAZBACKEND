import crypto from "node:crypto";
import { hashPassword, startSession } from "@/lib/customer-auth";
import { connectDB } from "@/lib/db";
import { Customer } from "@/lib/models/Customer";

/** POST { token, password }: sets a new password from an emailed link, then logs the shopper in. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const token = String(b?.token ?? "");
  const password = String(b?.password ?? "");
  if (password.length < 8) return Response.json({ error: "Password must be at least 8 characters" }, { status: 400 });
  const expired = () => Response.json({ error: "This link has expired or was already used. Please ask for a new one." }, { status: 400 });
  if (!/^[a-f0-9]{64}$/.test(token)) return expired();

  await connectDB();
  const resetHash = crypto.createHash("sha256").update(token).digest("hex");
  const c = await Customer.findOneAndUpdate(
    { resetHash, resetExpires: { $gt: new Date() } },
    { $set: { passwordHash: await hashPassword(password), lastLoginAt: new Date() }, $unset: { resetHash: 1, resetExpires: 1 } },
  );
  if (!c) return expired();
  await startSession(String(c._id));
  return Response.json({ ok: true });
}
