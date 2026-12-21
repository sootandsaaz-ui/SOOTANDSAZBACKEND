import crypto from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";
import { STORE_NAME, WHATSAPP_DISPLAY, WHATSAPP_URL } from "./constants";
import { formatDate, formatINR } from "./format";
import { Order, type OrderType } from "./models/Order";

/**
 * Order messages to the customer (confirmed, packed, shipped, delivered) by email and WhatsApp, plus an alert to the shop for each new order.
 * Each one is simply skipped until its settings are in backend/.env, and a failure never affects the order.
 */

const env = (k: string) => (process.env[k] ?? "").trim();
export const shopUrl = () => (env("SHOP_URL") || "http://localhost:3000").replace(/\/$/, "");

// ── Email ───────────────────────────────────────────────────────────
// Two ways to send: Mailercloud's web API (works everywhere), or SMTP (Render's free plan blocks it).
const viaApi = () => !!env("MAILERCLOUD_API_KEY");
export const emailReady = () => (viaApi() ? !!env("MAIL_FROM") : !!env("SMTP_USER") && !!env("SMTP_PASS"));
/** Where the shop hears about new orders. */
const alertAddress = () => env("ORDER_ALERT_EMAIL") || env("SMTP_USER") || env("ADMIN_RESET_EMAIL") || env("ADMIN_EMAIL");
let mailer: Transporter | null = null;
const fromAddress = () => env("MAIL_FROM") || env("SMTP_USER");

function transport() {
  const port = Number(env("SMTP_PORT") || 465);
  return (mailer ??= nodemailer.createTransport({
    host: env("SMTP_HOST") || "smtp.gmail.com",
    port,
    secure: port === 465,
    // Ports other than 465 start unencrypted and must switch to TLS before the password is sent.
    requireTLS: port !== 465 && env("SMTP_HOST") !== "127.0.0.1",
    // Gmail shows app passwords in groups of four: the spaces aren't part of it.
    auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS").replace(/\s/g, "") },
    connectionTimeout: 15_000,
    socketTimeout: 20_000,
  }));
}

/** Logged when the server starts, so wrong email details are noticed before a customer orders. */
export async function checkEmail() {
  if (!emailReady()) return console.warn(`⚠ Order emails are off: add ${viaApi() ? "MAIL_FROM" : "MAILERCLOUD_API_KEY and MAIL_FROM"} to backend/.env`);
  try {
    if (viaApi()) {
      // Sends nothing: asks Mailercloud for the sender, which checks the key and the address together.
      const res = await fetch(`${env("MAILERCLOUD_ACCOUNT_URL") || "https://cloudapi.mailercloud.com/v1"}/senders/search`, {
        method: "POST",
        headers: { Authorization: env("MAILERCLOUD_API_KEY"), "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 10, page: 1, search: fromAddress() }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 401 || res.status === 403) throw new Error("Mailercloud refused MAILERCLOUD_API_KEY");
      const j = (await res.json().catch(() => null)) as { data?: { sender_email?: string; status?: string }[] } | null;
      if (!res.ok) throw new Error(`Mailercloud answered ${res.status}`);
      const sender = j?.data?.find((s) => s.sender_email?.toLowerCase() === fromAddress().toLowerCase());
      if (sender?.status !== "Verified") throw new Error(`${fromAddress()} isn't a verified sender in Mailercloud yet`);
      return console.log(`✓ Email connected through Mailercloud (sending from ${fromAddress()})`);
    }
    await transport().verify();
    console.log(`✓ Email connected (sending from ${fromAddress()})`);
  } catch (e) {
    console.error(`⚠ Email could not connect: ${e instanceof Error ? e.message : e}`);
  }
}

/** Mailercloud's temporary problems, worth another try. */
const TRY_AGAIN = [9001, 9013, 9014, 9452];

async function sendByApi(to: string, subject: string, html: string, text: string, secret?: boolean) {
  // Mailercloud fills in {{words}}; ours never mean that (a customer could type them), so break them up.
  const plain = (s: string) => s.replace(/\{(?=\{)/g, "{\u200b");
  const body = JSON.stringify({
    version: "1.0",
    email: { from: fromAddress(), fromName: STORE_NAME, subject: plain(subject), html: plain(html), text: plain(text), recipients: { to: [{ name: "", email: to }] } },
    // The same id on every try, so a retry can never send the email twice.
    metadata: { campaignType: "TRANSACTIONAL", messageId: crypto.randomUUID(), ...(secret ? { custom: { store_content: false } } : {}) },
  });
  for (let n = 1; ; n++) {
    let problem: string;
    let again = true;
    try {
      const res = await fetch(env("MAILERCLOUD_API_URL") || "https://email-api.mailercloud.com/email", {
        method: "POST",
        headers: { Authorization: env("MAILERCLOUD_API_KEY"), "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(20_000),
      });
      const j = (await res.json().catch(() => null)) as { statusCode?: number | string; message?: string } | null;
      const code = Number(j?.statusCode);
      // Failures can arrive with HTTP 200, so only Mailercloud's own code counts.
      if (res.ok && code === 1000) return;
      problem = `Mailercloud ${code || res.status}: ${j?.message ?? "no reason given"}`;
      again = res.status === 429 || res.status >= 500 || TRY_AGAIN.includes(code);
    } catch (e) {
      problem = `couldn't reach Mailercloud (${e instanceof Error ? e.message : e})`;
    }
    if (!again || n === 3) throw new Error(problem);
    await new Promise((r) => setTimeout(r, n * 1500));
  }
}

/** `secret`: the email holds a login link, so the email service shouldn't keep a copy. */
export async function sendEmail(to: string, subject: string, html: string, text: string, { replyTo, secret }: { replyTo?: string; secret?: boolean } = {}) {
  if (!emailReady()) throw new Error("Email is not set up (see backend/.env.example)");
  // The API only accepts verified reply-to addresses, so it goes without one.
  if (viaApi()) return sendByApi(to, subject, html, text, secret);
  await transport().sendMail({ from: { name: STORE_NAME, address: fromAddress() }, to: { name: "", address: to }, subject, html, text, replyTo });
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
export const orderUrl = (o: Pick<OrderDoc, "_id" | "accessKey">) => `${shopUrl()}/order/${o._id}?k=${o.accessKey}`;
const itemName = (i: OrderDoc["items"][number]) => `${i.name}${i.size ? ` (${i.size})` : ""} × ${i.qty}`;
/** Photos are saved as site paths ("/api/media/…"); messages need the full address. */
const photoUrl = (image?: string | null) => (!image ? "" : image.startsWith("/") ? shopUrl() + image : image);
const addressOf = (o: OrderDoc) => `${o.customer.address}, ${o.customer.city}, ${o.customer.state} ${o.customer.pincode}`;

function orderTable(o: OrderDoc) {
  const row = (a: string, b: string, strong = false) =>
    `<tr><td style="padding:8px 0;border-bottom:1px solid #ebe5d6;${strong ? "font-weight:bold" : ""}">${esc(a)}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #ebe5d6;white-space:nowrap;${strong ? "font-weight:bold" : ""}">${esc(b)}</td></tr>`;
  const item = (i: OrderDoc["items"][number]) => {
    const src = photoUrl(i.image);
    const photo = src ? `<img src="${esc(src)}" width="72" height="90" alt="" style="display:block;width:72px;height:90px;object-fit:cover;border-radius:6px;background:#ebe5d6">` : "";
    return `<tr><td style="padding:10px 0;border-bottom:1px solid #ebe5d6"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${photo ? `<td style="padding-right:14px">${photo}</td>` : ""}<td style="font-size:14px">${esc(itemName(i))}</td></tr></table></td><td align="right" style="padding:10px 0;border-bottom:1px solid #ebe5d6;white-space:nowrap">${esc(formatINR(i.price * i.qty))}</td></tr>`;
  };
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin:18px 0">${o.items.map(item).join("")}${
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

/** The steps of an order the customer hears about. */
export const STAGES = ["paid", "processing", "shipped", "delivered"] as const;
export type Stage = (typeof STAGES)[number];
const COPY: Record<Stage, { subject: string; title: string; text: string; note: string }> = {
  paid: { subject: "Order confirmed", title: "Thank you, your order is confirmed", text: "we've received your payment and we're getting your order ready.", note: "Anything wrong with the address? Please tell us as soon as you can." },
  processing: { subject: "Order packed", title: "Your order is packed", text: "your order is packed and ready for shipment. We'll tell you as soon as it's on its way.", note: "Questions about your order? We're happy to help." },
  shipped: { subject: "Order shipped", title: "Your order is on its way", text: "your order has been shipped and is on its way to you.", note: "Please keep your phone nearby: the courier may call before delivery." },
  delivered: { subject: "Order delivered", title: "Your order has been delivered", text: "your order has been delivered. We hope you love it!", note: "Something not right? Tell us and we'll help." },
};

function emailCustomer(o: OrderDoc, stage: Stage) {
  const c = COPY[stage];
  return sendEmail(
    o.customer.email,
    `${c.subject}: ${o.orderNumber}`,
    emailPage(
      c.title,
      `<p>Hi ${esc(o.customer.name.split(" ")[0])}, ${esc(c.text)}</p><p style="margin:0">Order <strong>${esc(o.orderNumber)}</strong></p>${orderTable(o)}${emailButton(orderUrl(o), "View my order")}<p style="color:#66736b;font-size:13px">${esc(c.note)} <a href="${WHATSAPP_URL}" style="color:#173d2e">WhatsApp ${WHATSAPP_DISPLAY}</a></p>`,
    ),
    `Hi ${o.customer.name}, ${c.text}\n\n${orderText(o)}\n\nView your order: ${orderUrl(o)}\n\n${c.note} WhatsApp ${WHATSAPP_DISPLAY}: ${WHATSAPP_URL}`,
    { replyTo: alertAddress() },
  );
}

const emailShop = (o: OrderDoc) =>
  sendEmail(
    alertAddress(),
    `New order ${o.orderNumber}: ${formatINR(o.total)}`,
    emailPage("New paid order", `<p>Order <strong>${esc(o.orderNumber)}</strong> is paid and ready to pack.</p>${orderTable(o)}<p>Open your admin panel to pack it.</p>`),
    `New paid order\n\n${orderText(o)}`,
    { replyTo: o.customer.email },
  );

// ── WhatsApp (Meta's WhatsApp Cloud API) ────────────────────────────
export const whatsappReady = () => !!env("WHATSAPP_TOKEN") && !!env("WHATSAPP_PHONE_ID");

/** WhatsApp refuses template values with line breaks, tabs or long runs of spaces. */
const tidy = (s: string, max = 300) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t || "-";
};

/**
 * Businesses may only start a chat with a pre-approved template (wording in backend/.env.example).
 * Both templates have the photo of the first product as their header.
 */
async function whatsappCustomer(o: OrderDoc, stage: Stage) {
  const first = o.customer.name.split(" ")[0];
  const items = o.items.map(itemName).join(", ");
  const [name, values] =
    stage === "paid"
      ? [env("WHATSAPP_TEMPLATE") || "order_confirmation", [first, o.orderNumber, items, formatINR(o.total), addressOf(o), orderUrl(o)]]
      : [env("WHATSAPP_UPDATE_TEMPLATE") || "order_update", [first, o.orderNumber, COPY[stage].text, items, orderUrl(o)]];
  const photo = photoUrl(o.items.find((i) => i.image)?.image) || `${shopUrl()}/images/collection-clothing.jpg`;
  const res = await fetch(`${env("WHATSAPP_API_URL") || "https://graph.facebook.com/v23.0"}/${env("WHATSAPP_PHONE_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: `91${o.customer.phone}`,
      type: "template",
      template: {
        name,
        language: { code: env("WHATSAPP_TEMPLATE_LANG") || "en" },
        components: [
          { type: "header", parameters: [{ type: "image", image: { link: photo } }] },
          { type: "body", parameters: values.map((text) => ({ type: "text", text: tidy(text) })) },
        ],
      },
    }),
  });
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(j?.error?.message ?? `WhatsApp answered ${res.status}`);
  }
}

// ── Sending ─────────────────────────────────────────────────────────
async function attempt(o: OrderDoc, what: string, ready: boolean, send: () => Promise<unknown>) {
  if (!ready) return "off";
  try {
    await send();
    return "sent";
  } catch (e) {
    console.error(`${what} for order ${o.orderNumber} failed:`, e instanceof Error ? e.message : e);
    return "failed";
  }
}

/** Emails the shop about a new order, and notes the result on the order for the admin. Never throws. */
export async function sendShopAlert(o: OrderDoc) {
  const alert = { email: await attempt(o, "Shop order email", emailReady(), () => emailShop(o)), to: alertAddress(), at: new Date() };
  await Order.updateOne({ _id: o._id }, { $set: { alert } }).catch((e) => console.error("Could not note the shop alert:", e));
  return alert;
}

/** Sends the customer every message that is set up for this step, and notes the result on the order for the admin. Never throws. */
export async function sendOrderMessages(o: OrderDoc, stage: Stage) {
  const [email, whatsapp] = await Promise.all([
    attempt(o, `Customer email (${stage})`, emailReady() && !!o.customer.email, () => emailCustomer(o, stage)),
    attempt(o, `Customer WhatsApp (${stage})`, whatsappReady() && !!o.customer.phone, () => whatsappCustomer(o, stage)),
  ]);
  const result = { email, whatsapp, at: new Date() };
  const field = stage === "paid" ? "confirmation" : `updates.${stage}`;
  await Order.updateOne({ _id: o._id }, { $set: { [field]: result } }).catch((e) => console.error("Could not note the message:", e));
  return result;
}
