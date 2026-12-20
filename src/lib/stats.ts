import { PAID_STATUSES } from "./constants";
import { Customer } from "./models/Customer";
import { Order } from "./models/Order";
import { Product } from "./models/Product";

const DAY = 86400000;
/** Midnight today in India (IST, UTC+5:30), as a Date. */
function istMidnight(daysAgo = 0) {
  const now = Date.now() + 5.5 * 3600e3;
  return new Date(Math.floor(now / DAY) * DAY - 5.5 * 3600e3 - daysAgo * DAY);
}

type Split = { online: number; offline: number; total: number; orders: number };
const empty = (): Split => ({ online: 0, offline: 0, total: 0, orders: 0 });

/** Numbers for the admin dashboard. Call after connectDB(). */
export async function getStats() {
  const today = istMidnight(0);
  const since30 = istMidnight(29);
  const since14 = istMidnight(13);
  const paid = { status: { $in: PAID_STATUSES } };

  const [byChannel, daily, top, products, toShip, unpaid, recent, customers, newCustomers, buyers] = await Promise.all([
    // Revenue split by channel for today / 30 days / all time.
    Order.aggregate<{ _id: { ch: string; bucket: string }; sum: number; n: number }>([
      { $match: paid },
      {
        $project: {
          total: 1,
          ch: { $cond: [{ $eq: ["$channel", "offline"] }, "offline", "online"] },
          at: { $ifNull: ["$paidAt", "$createdAt"] },
        },
      },
      {
        $facet: {
          all: [{ $group: { _id: { ch: "$ch", bucket: "all" }, sum: { $sum: "$total" }, n: { $sum: 1 } } }],
          d30: [{ $match: { at: { $gte: since30 } } }, { $group: { _id: { ch: "$ch", bucket: "d30" }, sum: { $sum: "$total" }, n: { $sum: 1 } } }],
          today: [{ $match: { at: { $gte: today } } }, { $group: { _id: { ch: "$ch", bucket: "today" }, sum: { $sum: "$total" }, n: { $sum: 1 } } }],
        },
      },
      { $project: { rows: { $concatArrays: ["$all", "$d30", "$today"] } } },
      { $unwind: "$rows" },
      { $replaceRoot: { newRoot: "$rows" } },
    ]),
    // Daily revenue for the last 14 days (India time).
    Order.aggregate<{ _id: { day: string; ch: string }; sum: number }>([
      { $match: { ...paid, $or: [{ paidAt: { $gte: since14 } }, { paidAt: null, createdAt: { $gte: since14 } }] } },
      {
        $group: {
          _id: {
            day: { $dateToString: { format: "%Y-%m-%d", date: { $ifNull: ["$paidAt", "$createdAt"] }, timezone: "+05:30" } },
            ch: { $cond: [{ $eq: ["$channel", "offline"] }, "offline", "online"] },
          },
          sum: { $sum: "$total" },
        },
      },
    ]),
    // Best sellers, last 30 days.
    Order.aggregate<{ _id: unknown; name: string; units: number; revenue: number }>([
      { $match: { ...paid, createdAt: { $gte: since30 } } },
      { $unwind: "$items" },
      { $group: { _id: "$items.product", name: { $last: "$items.name" }, units: { $sum: "$items.qty" }, revenue: { $sum: { $multiply: ["$items.qty", "$items.price"] } } } },
      { $sort: { units: -1 } },
      { $limit: 8 },
    ]),
    Product.find().sort({ stock: 1, name: 1 }).select("name category stock price images active").lean(),
    Order.countDocuments({ status: { $in: ["paid", "processing"] }, channel: { $ne: "offline" } }),
    // Checkouts that were started but not paid.
    Order.countDocuments({ status: "pending", channel: { $ne: "offline" } }),
    Order.find().sort({ createdAt: -1 }).limit(8).select("orderNumber customer.name total status channel createdAt").lean(),
    Customer.estimatedDocumentCount(),
    Customer.countDocuments({ createdAt: { $gte: since30 } }),
    Order.distinct("customer.phone", { ...paid, "customer.phone": { $nin: ["", null] } }),
  ]);

  const rev = { today: empty(), d30: empty(), all: empty() };
  for (const r of byChannel) {
    const b = rev[r._id.bucket as keyof typeof rev];
    b[r._id.ch as "online" | "offline"] += r.sum;
    b.total += r.sum;
    b.orders += r.n;
  }

  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(istMidnight(13 - i).getTime() + 5.5 * 3600e3);
    const key = d.toISOString().slice(0, 10);
    const pick = (ch: string) => daily.find((x) => x._id.day === key && x._id.ch === ch)?.sum ?? 0;
    return { key, label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }), online: pick("online"), offline: pick("offline") };
  });

  const sold30 = new Map(top.map((t) => [String(t._id), t.units]));
  const inventory = products.map((p) => ({
    id: String(p._id),
    name: p.name,
    category: p.category,
    stock: p.stock,
    price: p.price,
    image: p.images[0],
    active: p.active,
    sold30: sold30.get(String(p._id)) ?? 0,
  }));
  const live = inventory.filter((p) => p.active);

  return {
    rev,
    days,
    toShip,
    unpaid,
    top: top.map((t) => ({ id: String(t._id), name: t.name, units: t.units, revenue: t.revenue })),
    inventory,
    stockUnits: live.reduce((n, p) => n + p.stock, 0),
    stockValue: live.reduce((n, p) => n + p.stock * p.price, 0),
    outOfStock: live.filter((p) => p.stock === 0).length,
    lowStock: live.filter((p) => p.stock > 0 && p.stock <= 5).length,
    customers: { accounts: customers, new30: newCustomers, buyers: buyers.length },
    recent: recent.map((o) => ({
      id: String(o._id),
      orderNumber: o.orderNumber,
      customer: o.customer?.name ?? "",
      total: o.total,
      status: o.status,
      channel: o.channel ?? "online",
      createdAt: o.createdAt,
    })),
  };
}
