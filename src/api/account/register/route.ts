import { hashPassword, startSession } from "@/lib/customer-auth";
import { connectDB } from "@/lib/db";
import { Customer } from "@/lib/models/Customer";
import { parseCustomer } from "@/lib/validate";


export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  // Same checks as checkout: name, email, mobile number and full delivery address.
  const details = parseCustomer(b);
  if ("error" in details) return Response.json({ error: details.error }, { status: 400 });
  const { name, email, phone, address, city, state, pincode } = details.data;
  const password = String(b?.password ?? "");
  if (password.length < 8) return Response.json({ error: "Password must be at least 8 characters" }, { status: 400 });

  await connectDB();
  if (await Customer.exists({ email })) return Response.json({ error: "An account with this email already exists. Log in instead." }, { status: 409 });

  const customer = await Customer.create({ name, email, phone, address: { address, city, state, pincode }, passwordHash: await hashPassword(password), lastLoginAt: new Date() });
  // Note: past guest orders are deliberately NOT linked by email. Emails aren't verified, so
  // that would let anyone see another person's orders by signing up with their address.
  await startSession(String(customer._id));
  return Response.json({ ok: true }, { status: 201 });
}
