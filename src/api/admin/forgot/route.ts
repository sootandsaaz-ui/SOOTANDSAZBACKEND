import { createAdminReset } from "@/lib/admin-password";
import { emailButton, emailPage, emailReady, sendEmail } from "@/lib/notify";
import { tooManyAttempts } from "@/lib/rate-limit";

/**
 * POST { email }: emails the shop owner a link to choose a new admin password (valid for one hour).
 * The link's address comes from ADMIN_URL, never from the request, so nobody can point it at another site.
 */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const email = String(b?.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "Please enter a valid email" }, { status: 400 });
  const admin = (process.env.ADMIN_EMAIL ?? "").trim();
  const base = (process.env.ADMIN_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:3001")).trim().replace(/\/$/, "");
  if (!emailReady() || !base || !admin) {
    return Response.json({ error: "Password reset isn't set up yet. Add the email settings and ADMIN_URL to the backend." }, { status: 503 });
  }
  if (tooManyAttempts("admin-forgot", 5, 60 * 60 * 1000)) return Response.json({ error: "Too many tries. Please check your inbox, or try again in an hour." }, { status: 429 });

  if (email === admin.toLowerCase()) {
    // Not awaited: the answer must take the same time whether or not the email was right.
    void (async () => {
      const url = `${base}/admin/reset?token=${await createAdminReset()}`;
      await sendEmail(
        process.env.ADMIN_RESET_EMAIL?.trim() || admin,
        "Choose a new admin password",
        emailPage("Choose a new admin password", `<p>Someone asked to reset the password of your Soot &amp; Saaz admin panel. The link works once, for one hour.</p>${emailButton(url, "Choose a new password")}<p style="color:#66736b;font-size:13px">Wasn't you? Ignore this email and your password stays the same.</p>`),
        `Choose a new admin password (link works once, for one hour):\n${url}\n\nWasn't you? Ignore this email.`,
        { secret: true },
      );
    })().catch((e) => console.error("Admin password reset email failed:", e instanceof Error ? e.message : e));
  }
  return Response.json({ ok: true });
}
