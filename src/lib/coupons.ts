import { formatINR } from "./format";
import { Coupon, type CouponDoc } from "./models/Coupon";

export const normalizeCode = (c: unknown) => (typeof c === "string" ? c.trim().toUpperCase().replace(/\s+/g, "") : "");

/** The ₹ discount a coupon gives on a subtotal (assumes the coupon is valid). */
export function discountFor(c: Pick<CouponDoc, "type" | "value" | "maxDiscount">, subtotal: number) {
  const raw = c.type === "percent" ? Math.floor((subtotal * c.value) / 100) : c.value;
  const capped = c.type === "percent" && c.maxDiscount > 0 ? Math.min(raw, c.maxDiscount) : raw;
  return Math.max(0, Math.min(capped, subtotal));
}

/** Looks up a code and checks every rule. Call after connectDB(). */
export async function evaluateCoupon(code: string, subtotal: number): Promise<{ code: string; discount: number; label: string } | { error: string }> {
  const c = await Coupon.findOne({ code: normalizeCode(code) }).lean<CouponDoc>();
  const now = new Date();
  if (!c || !c.active) return { error: "That code isn't valid" };
  if (c.startsAt && c.startsAt > now) return { error: "That code isn't active yet" };
  if (c.expiresAt && c.expiresAt < now) return { error: "That code has expired" };
  if (c.usageLimit > 0 && c.used >= c.usageLimit) return { error: "That code has been fully used" };
  if (subtotal < c.minOrder) return { error: `Add ${formatINR(c.minOrder - subtotal)} more to use ${c.code} (minimum order ${formatINR(c.minOrder)})` };
  const discount = discountFor(c, subtotal);
  const label = c.type === "percent" ? `${c.value}% off${c.maxDiscount ? ` (up to ${formatINR(c.maxDiscount)})` : ""}` : `${formatINR(c.value)} off`;
  return { code: c.code, discount, label };
}

/** Records a successful use (called once an order is paid). */
export async function recordCouponUse(code?: string | null) {
  if (code) await Coupon.updateOne({ code }, { $inc: { used: 1 } });
}

/** Validation for the admin form. */
export function parseCoupon(v: unknown): { data: Omit<CouponDoc, "used" | "createdAt"> } | { error: string } {
  const b = (v ?? {}) as Record<string, unknown>;
  const code = normalizeCode(b.code);
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return { error: "Code must be 3–20 letters/numbers (e.g. DIWALI15)" };
  const type = b.type === "flat" ? "flat" : b.type === "percent" ? "percent" : null;
  if (!type) return { error: "Choose % off or ₹ off" };
  const n = (x: unknown) => (x === "" || x == null ? 0 : Math.floor(Number(x)));
  const value = n(b.value);
  if (!(value >= 1) || (type === "percent" && value > 90)) return { error: type === "percent" ? "Percent must be 1–90" : "Amount must be at least ₹1" };
  // Dates come from <input type="date"> (YYYY-MM-DD): start of that day / end of that day, India time.
  const date = (x: unknown, time: string) =>
    typeof x === "string" && x ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(x) ? `${x}T${time}+05:30` : x) : undefined;
  const startsAt = date(b.startsAt, "00:00:00");
  const expiresAt = date(b.expiresAt, "23:59:59");
  if ((startsAt && isNaN(+startsAt)) || (expiresAt && isNaN(+expiresAt))) return { error: "Invalid date" };
  if (startsAt && expiresAt && expiresAt <= startsAt) return { error: "Expiry must be after the start date" };
  const minOrder = n(b.minOrder);
  const maxDiscount = n(b.maxDiscount);
  const usageLimit = n(b.usageLimit);
  if ([minOrder, maxDiscount, usageLimit].some((x) => !(x >= 0))) return { error: "Numbers can't be negative" };
  return {
    data: {
      code,
      type,
      value,
      minOrder,
      maxDiscount: type === "percent" ? maxDiscount : 0,
      usageLimit,
      startsAt,
      expiresAt,
      active: b.active !== false,
      note: typeof b.note === "string" ? b.note.trim().slice(0, 120) : "",
    },
  };
}
