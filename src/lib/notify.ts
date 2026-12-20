import nodemailer, { type Transporter } from "nodemailer";
import { STORE_NAME } from "./constants";
import { formatDate, formatINR } from "./format";
import { Order, type OrderType } from "./models/Order";

/**
 * Order confirmations: an email to the customer, a copy to the shop, and a WhatsApp message to the customer.
 * Each one is simply skipped until its settings are in backend/.env, and a failure never affects the order.
 */

const env = (k: string) => (process.env[k] ?? "").trim();
export const shopUrl = () => (env("SHOP_URL") || "http://localhost:3000").replace(/\/$/, "");

// ── Email ───────────────────────────────────────────────────────────
export const emailReady = () => !!env("SMTP_USER") && !!env("SMTP_PASS");
let mailer: Transporter | null = null;

export async function sendEmail(to: string, subject: string, html: string, text: string, replyTo?: string) {
  if (!emailReady()) throw new Error("Email is not set up (SMTP_USER / SMTP_PASS)");
  const port = Number(env("SMTP_PORT") || 465);
  mailer ??= nodemailer.createTransport({
    host: env("SMTP_HOST") || "smtp.gmail.com",
    port,
    secure: port === 465,
    // Gmail shows app passwords in groups of four: the spaces aren't part of it.
    auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS").replace(/\s/g, "") },
    connectionTimeout: 15_000,
    socketTimeout: 20_000,
  });
  await mailer.sendMail({ from: { name: STORE_NAME, address: env("MAIL_FROM") || env("SMTP_USER") }, to: { name: "", address: to }, subject, html, text, replyTo });
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The shared look of every email. `body` must already be escaped HTML. */
export const emailPage = (title: string, body: string) => `<!doctype html><html><body style="margin:0;background:#faf7ef;font-family:Arial,Helvetica,sans-serif;color:#1c2a23">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px;overflow:hidden">
<tr><td style="background:#173d2e;color:#faf7ef;padding:20px 28px;font-family:Georgia,serif;font-size:24px">Soot &amp; Saaz</td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6"><h1 style="margin:0 0 14px;font-family:Georgia,serif;font-size:24px;font-weight:normal;color:#173d2e">${esc(title)}</h1>${body}</td></tr>
</table></td></tr></table></body></html>`;

export const emailButton = (href: string, label: string) =>
  `<p style="margin:24px 0"><a href="${esc(href)}" style="background:#173d2e;color:#ffffff;text-decoration:none;padding:13px 26px;border-radius:999px;display:inline-block;font-weight:bold">${esc(label)}</a></p>`;

type OrderDoc = OrderType & { _id: unknown; createdAt?: Date };
const orderUrl = (o: OrderDoc) => `${shopUrl()}/order/${o._id}?k=${o.accessKey}`;
const itemName = (i: OrderDoc["items"][number]) => `${i.name}${i.size ? ` (${i.size})` : ""} × ${i.qty}`;
const addressOf = (o: OrderDoc) => `${o.customer.address}, ${o.customer.city}, ${o.customer.state} ${o.customer.pincode}`;

function orderTable(o: OrderDoc) {
  const row = (a: string, b: string, strong = false) =>
    `<tr><td style="padding:8px 0;border-bottom:1px solid #ebe5d6;${strong ? "font-weight:bold" : ""}">${esc(a)}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #ebe5d6;white-space:nowrap;${strong ? "font-weight:bold" : ""}">${esc(b)}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin:18px 0">${o.items.map((i) => row(itemName(i), formatINR(i.price * i.qty))).join("")}${
    o.discount ? row(`Discount${o.couponCode ? ` (${o.couponCode})` : ""}`, `−${formatINR(o.discount)}`) : ""
  }${row("Shipping", o.shipping ? formatINR(o.shipping) : "Free")}${row("Total paid", formatINR(o.total), true)}</table>
<p><strong>Delivering to</strong><br>${esc(o.customer.name)}<br>${esc(addressOf(o))}<br>${esc(o.customer.phone)}<br>${esc(o.customer.email)}</p>`;
}

const orderText = (o: OrderDoc) =>
  [
    `Order ${o.orderNumber}${o.createdAt ? ` · ${formatDate(o.createdAt)}` : ""}`,
    ...o.items.map((i) => `- ${itemName(i)}: ${formatINR(i.price * i.qty)}`),
    ...(o.discount ? [`Discount: -${formatINR(o.discount)}`] : []),
    `Shipping: ${o.shipping ? formatINR(o.shipping) : "Free"}`,
    `Total paid: ${formatINR(o.total)}`,
    "",
    "Delivering to:",
    o.customer.name,
    addressOf(o),
    o.customer.phone,
    o.customer.email,
  ].join("\n");

const emailCustomer = (o: OrderDoc) =>
  sendEmail(
    o.customer.email,
    `Order confirmed: ${o.orderNumber}`,
    emailPage(
      "Thank you, your order is confirmed",
      `<p>Hi ${esc(o.customer.name.split(" ")[0])}, we've received your payment and we're getting your order ready.</p><p style="margin:0">Order <strong>${esc(o.orderNumber)}</strong></p>${orderTable(o)}${emailButton(orderUrl(o), "View my order")}<p style="color:#66736b;font-size:13px">Anything wrong with the address? Reply to this email as soon as you can.</p>`,
    ),
    `Hi ${o.customer.name}, your payment is received and your order is confirmed.\n\n${orderText(o)}\n\nView your order: ${orderUrl(o)}`,
  );

const emailShop = (o: OrderDoc) =>
  sendEmail(
    env("ORDER_ALERT_EMAIL") || env("SMTP_USER"),
    `New order ${o.orderNumber}: ${formatINR(o.total)}`,
    emailPage("New paid order", `<p>Order <strong>${esc(o.orderNumber)}</strong> is paid and ready to pack.</p>${orderTable(o)}<p>Open your admin panel to pack it.</p>`),
    `New paid order\n\n${orderText(o)}`,
    o.customer.email,
  );

// ── WhatsApp (Meta's WhatsApp Cloud API) ────────────────────────────
export const whatsappReady = () => !!env("WHATSAPP_TOKEN") && !!env("WHATSAPP_PHONE_ID");

/** WhatsApp refuses template values with line breaks, tabs or long runs of spaces. */
const tidy = (s: string, max = 300) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t || "-";
};

/** Businesses may only start a chat with a pre-approved template. Its wording is in backend/.env.example. */
async function whatsappCustomer(o: OrderDoc) {
  const values = [o.customer.name.split(" ")[0], o.orderNumber, o.items.map(itemName).join(", "), formatINR(o.total), addressOf(o), orderUrl(o)];
  const res = await fetch(`${env("WHATSAPP_API_URL") || "https://graph.facebook.com/v23.0"}/${env("WHATSAPP_PHONE_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: `91${o.customer.phone}`,
      type: "template",
      template: {
        name: env("WHATSAPP_TEMPLATE") || "order_confirmation",
        language: { code: env("WHATSAPP_TEMPLATE_LANG") || "en" },
        components: [{ type: "body", parameters: values.map((text) => ({ type: "text", text: tidy(text) })) }],
      },
    }),
  });
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(j?.error?.message ?? `WhatsApp answered ${res.status}`);
  }
}

// ── Sending ─────────────────────────────────────────────────────────
/** Sends every confirmation that is set up, and notes the result on the order for the admin. Never throws. */
export async function sendOrderConfirmations(o: OrderDoc, { shop = true } = {}) {
  const attempt = async (what: string, ready: boolean, send: () => Promise<unknown>) => {
    if (!ready) return "off";
    try {
      await send();
      return "sent";
    } catch (e) {
      console.error(`${what} for order ${o.orderNumber} failed:`, e instanceof Error ? e.message : e);
      return "failed";
    }
  };
  const [email, whatsapp] = await Promise.all([
    attempt("Confirmation email", emailReady() && !!o.customer.email, () => emailCustomer(o)),
    attempt("WhatsApp confirmation", whatsappReady() && !!o.customer.phone, () => whatsappCustomer(o)),
    shop ? attempt("Shop order email", emailReady(), () => emailShop(o)) : null,
  ]);
  const confirmation = { email, whatsapp, at: new Date() };
  await Order.updateOne({ _id: o._id }, { $set: { confirmation } }).catch((e) => console.error("Could not note the confirmation:", e));
  return confirmation;
}
