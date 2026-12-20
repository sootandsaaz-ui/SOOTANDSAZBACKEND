import { currentCustomer, currentCustomerId } from "@/lib/customer-auth";
import { connectDB } from "@/lib/db";
import { Customer } from "@/lib/models/Customer";


/** The logged-in shopper's profile (401 when logged out). */
export async function GET() {
  const c = await currentCustomer();
  if (!c) return Response.json({ error: "Not logged in" }, { status: 401 });
  return Response.json({ customer: { name: c.name, email: c.email, phone: c.phone, address: c.address ?? {} } });
}

/** Update name, phone and saved address. */
export async function PUT(req: Request) {
  const id = await currentCustomerId();
  if (!id) return Response.json({ error: "Not logged in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const t = (v: unknown, max = 120) => String(v ?? "").trim().slice(0, max);
  const name = t(b?.name, 80);
  const phone = t(b?.phone, 20).replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "");
  if (name.length < 2) return Response.json({ error: "Please enter your name" }, { status: 400 });
  if (phone && !/^[6-9]\d{9}$/.test(phone)) return Response.json({ error: "Please enter a valid 10-digit mobile number" }, { status: 400 });
  const pincode = t(b?.pincode, 6);
  if (pincode && !/^\d{6}$/.test(pincode)) return Response.json({ error: "Please enter a valid 6-digit pincode" }, { status: 400 });
  await connectDB();
  await Customer.updateOne(
    { _id: id },
    { $set: { name, phone, address: { address: t(b?.address, 300), city: t(b?.city, 60), state: t(b?.state, 60), pincode } } },
  );
  return Response.json({ ok: true });
}
