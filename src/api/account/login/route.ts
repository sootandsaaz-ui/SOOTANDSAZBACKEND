import { startSession, verifyPassword } from "@/lib/customer-auth";
import { connectDB } from "@/lib/db";
import { Customer } from "@/lib/models/Customer";
import { clearAttempts, clientIp, tooManyAttempts } from "@/lib/rate-limit";


export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const email = String(b?.email ?? "").trim().toLowerCase();
  const password = String(b?.password ?? "");
  const key = `cust:${clientIp(req)}:${email}`;
  // Second limit per account: the IP above can be faked, the email can't be rotated.
  const accountKey = `cust-acct:${email}`;
  if (tooManyAttempts(key) || tooManyAttempts(accountKey, 20)) {
    return Response.json({ error: "Too many attempts. Please wait 15 minutes and try again." }, { status: 429 });
  }

  await connectDB();
  const customer = await Customer.findOne({ email }).select("+passwordHash");
  // Same message either way, so the form doesn't reveal which emails have accounts.
  if (!customer?.passwordHash || !(await verifyPassword(password, customer.passwordHash))) {
    return Response.json({ error: "Wrong email or password" }, { status: 401 });
  }
  clearAttempts(key);
  clearAttempts(accountKey);
  customer.lastLoginAt = new Date();
  await customer.save();
  await startSession(String(customer._id));
  return Response.json({ ok: true });
}
