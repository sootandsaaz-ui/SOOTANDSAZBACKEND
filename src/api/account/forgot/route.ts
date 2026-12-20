import crypto from "node:crypto";
import { connectDB } from "@/lib/db";
import { Customer } from "@/lib/models/Customer";
import { emailButton, emailPage, emailReady, sendEmail, shopUrl } from "@/lib/notify";
import { tooManyAttempts } from "@/lib/rate-limit";

/** POST { email }: emails a link to choose a new password (valid for one hour). */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const email = String(b?.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "Please enter a valid email" }, { status: 400 });
  if (!emailReady()) return Response.json({ error: "Password reset by email isn't available yet. Please contact us and we'll help." }, { status: 503 });
  if (tooManyAttempts(`forgot:${email}`, 3, 60 * 60 * 1000)) return Response.json({ error: "Too many tries. Please check your inbox, or try again in an hour." }, { status: 429 });

  await connectDB();
  const token = crypto.randomBytes(32).toString("hex");
  // Only a hash is stored, so a leaked database can't be used to reset anyone's password.
  const resetHash = crypto.createHash("sha256").update(token).digest("hex");
  const c = await Customer.findOneAndUpdate({ email }, { $set: { resetHash, resetExpires: new Date(Date.now() + 60 * 60 * 1000) } });
  if (c) {
    const url = `${shopUrl()}/account/reset?token=${token}`;
    // Not awaited: the answer must take the same time whether or not the account exists.
    sendEmail(
      c.email,
      "Choose a new password",
      emailPage("Choose a new password", `<p>Someone asked to reset the password for your account. The link works for one hour.</p>${emailButton(url, "Choose a new password")}<p style="color:#66736b;font-size:13px">Wasn't you? Ignore this email and your password stays the same.</p>`),
      `Choose a new password (link works for one hour):\n${url}\n\nWasn't you? Ignore this email.`,
      { secret: true },
    ).catch((e) => console.error("Password reset email failed:", e instanceof Error ? e.message : e));
  }
  return Response.json({ ok: true });
}
