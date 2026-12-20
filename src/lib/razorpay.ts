import crypto from "node:crypto";
import Razorpay from "razorpay";

/** An env value, or "" if it's missing or still an example from .env.example (those are public, so never trust them). */
function secret(name: string) {
  const v = (process.env[name] ?? "").trim();
  return /^(rzp_(test|live)_x+|x+|choose-a-webhook-secret)$/i.test(v) ? "" : v;
}

/** True once real API keys are in backend/.env. */
export const razorpayReady = () => !!secret("RAZORPAY_KEY_ID") && !!secret("RAZORPAY_KEY_SECRET");
export const razorpayKeyId = () => secret("RAZORPAY_KEY_ID");

let client: Razorpay | null = null;

export function razorpay() {
  if (!razorpayReady()) throw new Error("RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not set in backend/.env");
  client ??= new Razorpay({ key_id: secret("RAZORPAY_KEY_ID"), key_secret: secret("RAZORPAY_KEY_SECRET") });
  return client;
}

/** Razorpay's errors are plain objects; its library throws a TypeError when there was no answer at all. */
const why = (e: unknown) =>
  (e as { error?: { description?: string } })?.error?.description ?? (e instanceof TypeError ? "couldn't reach Razorpay" : e instanceof Error ? e.message : "unknown error");

/** Razorpay's library has no time limit of its own, so a stuck connection would leave the buyer waiting forever. */
export function timed<T>(call: Promise<T>, ms = 15_000): Promise<T> {
  let t: NodeJS.Timeout;
  return Promise.race([call, new Promise<never>((_, no) => (t = setTimeout(() => no(new Error("Razorpay took too long to answer")), ms)))]).finally(() => clearTimeout(t));
}

/**
 * Makes sure an approved payment is really collected. If the account isn't on automatic capture, a payment
 * stays "authorized" and Razorpay returns it to the buyer after a few days.
 * Returns false only when Razorpay says the money isn't collected; null when it couldn't be asked.
 */
export async function ensureCaptured(paymentId: string): Promise<boolean | null> {
  try {
    let p = await timed(razorpay().payments.fetch(paymentId));
    if (p.status === "authorized") {
      await timed(razorpay().payments.capture(paymentId, p.amount, p.currency)).catch((e: unknown) => console.error(`Could not capture ${paymentId}:`, why(e)));
      p = await timed(razorpay().payments.fetch(paymentId));
    }
    return p.status === "captured";
  } catch (e) {
    console.error(`Could not check payment ${paymentId}:`, why(e));
    return null;
  }
}

/** Logged when the server starts, so wrong keys are noticed before a customer tries to pay. */
export async function checkRazorpay() {
  if (!razorpayReady()) return console.warn("⚠ Online payment is off: add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to backend/.env");
  const mode = razorpayKeyId().startsWith("rzp_live_") ? "LIVE: real money" : "TEST mode: no real money";
  try {
    await timed(razorpay().orders.all({ count: 1 }));
    console.log(`✓ Razorpay connected (${mode})`);
  } catch (e) {
    console.error(`⚠ Razorpay refused the keys in backend/.env: ${why(e)}`);
  }
  if (!secret("RAZORPAY_WEBHOOK_SECRET")) console.warn("⚠ RAZORPAY_WEBHOOK_SECRET is not set: payments aren't confirmed if a buyer closes the tab too early");
}

function validHmac(key: string, payload: string, signature: string) {
  if (!key) return false;
  const a = Buffer.from(crypto.createHmac("sha256", key).update(payload).digest("hex"));
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Checks the signature Razorpay Checkout hands back to the browser after payment. */
export const verifyPaymentSignature = (razorpayOrderId: string, paymentId: string, signature: string) =>
  validHmac(secret("RAZORPAY_KEY_SECRET"), `${razorpayOrderId}|${paymentId}`, signature);

/** Checks a webhook call really came from Razorpay (signature over the raw body). */
export const verifyWebhookSignature = (rawBody: string, signature: string) => validHmac(secret("RAZORPAY_WEBHOOK_SECRET"), rawBody, signature);
