import { PAID_STATUSES } from "./constants";
import { Customer, type CustomerDoc } from "./models/Customer";
import { Order } from "./models/Order";

export interface CustomerSummary {
  /** acc:<id> | email:<email> | phone:<phone>, used to open the detail page. */
  key: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  registered: boolean;
  orders: number;
  spent: number;
  online: number;
  offline: number;
  lastOrder?: Date;
  joined?: Date;
}

type OrderLite = {
  _id: unknown;
  customerId?: unknown;
  customer: { name: string; email?: string; phone?: string; city?: string };
  total: number;
  channel?: string;
  createdAt: Date;
};

/**
 * Everyone who has an account or has paid for an order, merged into one list.
 * Guests are matched by email, else phone. Call after connectDB().
 */
export async function listCustomers(): Promise<CustomerSummary[]> {
  const [accounts, orders] = await Promise.all([
    Customer.find().lean<(CustomerDoc & { _id: unknown })[]>(),
    Order.find({ status: { $in: PAID_STATUSES } })
      .sort({ createdAt: 1 })
      .limit(20000)
      .select("customerId customer.name customer.email customer.phone customer.city total channel createdAt")
      .lean<OrderLite[]>(),
  ]);

  const map = new Map<string, CustomerSummary>();
  const emailToKey = new Map<string, string>();
  const phoneToKey = new Map<string, string>();

  for (const a of accounts) {
    const key = `acc:${a._id}`;
    map.set(key, {
      key,
      name: a.name,
      email: a.email,
      phone: a.phone ?? "",
      city: a.address?.city ?? "",
      registered: true,
      orders: 0,
      spent: 0,
      online: 0,
      offline: 0,
      joined: a.createdAt,
    });
    if (a.email) emailToKey.set(a.email.toLowerCase(), key);
    if (a.phone) phoneToKey.set(a.phone, key);
  }

  for (const o of orders) {
    const email = o.customer.email?.toLowerCase() ?? "";
    const phone = o.customer.phone ?? "";
    let key =
      (o.customerId && map.has(`acc:${o.customerId}`) ? `acc:${o.customerId}` : undefined) ??
      (email ? emailToKey.get(email) : undefined) ??
      (phone ? phoneToKey.get(phone) : undefined);
    if (!key) {
      key = email ? `email:${email}` : phone ? `phone:${phone}` : `order:${o._id}`;
      map.set(key, { key, name: o.customer.name, email, phone, city: o.customer.city ?? "", registered: false, orders: 0, spent: 0, online: 0, offline: 0 });
      if (email) emailToKey.set(email, key);
      if (phone) phoneToKey.set(phone, key);
    }
    const c = map.get(key)!;
    c.orders += 1;
    c.spent += o.total;
    if (o.channel === "offline") c.offline += 1;
    else c.online += 1;
    c.lastOrder = o.createdAt;
    // Fill gaps with the latest details they gave us.
    if (!c.registered) c.name = o.customer.name || c.name;
    if (!c.phone && phone) c.phone = phone;
    if (!c.email && email) c.email = email;
    if (o.customer.city) c.city = o.customer.city;
  }

  // One-off anonymous walk-ins (no email/phone) aren't really "customers": leave them out.
  return [...map.values()].filter((c) => !c.key.startsWith("order:"));
}

/** Mongo filter for all orders belonging to a customer key. */
export async function ordersFilterFor(key: string): Promise<Record<string, unknown> | null> {
  const [kind, ...rest] = key.split(":");
  const val = rest.join(":");
  if (!val) return null;
  if (kind === "acc") {
    const a = await Customer.findById(val).lean<CustomerDoc>().catch(() => null);
    if (!a) return null;
    const or: Record<string, unknown>[] = [{ customerId: val }, { "customer.email": a.email }];
    if (a.phone) or.push({ "customer.phone": a.phone });
    return { $or: or };
  }
  if (kind === "email") return { "customer.email": val };
  if (kind === "phone") return { "customer.phone": val };
  return null;
}
