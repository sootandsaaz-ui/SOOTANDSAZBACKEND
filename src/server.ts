import express from "express";
import { adapt, type Handler } from "./http";
import { connectDB } from "./lib/db";
import { checkEmail, whatsappReady } from "./lib/notify";
import { checkRazorpay } from "./lib/razorpay";

// ── Route modules (each exports GET/POST/PUT/PATCH/DELETE handlers) ──
import * as accountForgot from "./api/account/forgot/route";
import * as accountLogin from "./api/account/login/route";
import * as accountLogout from "./api/account/logout/route";
import * as accountMe from "./api/account/me/route";
import * as accountOrders from "./api/account/orders/route";
import * as accountRegister from "./api/account/register/route";
import * as accountReset from "./api/account/reset/route";
import * as adminBlog from "./api/admin/blog/route";
import * as adminBlogPost from "./api/admin/blog/[id]/route";
import * as adminCategories from "./api/admin/categories/route";
import * as adminCategoryNames from "./api/admin/category-names/route";
import * as adminCoupon from "./api/admin/coupons/[id]/route";
import * as adminCoupons from "./api/admin/coupons/route";
import * as adminCustomers from "./api/admin/customers/route";
import * as adminCustomerView from "./api/admin/customers/view/route";
import * as adminForgot from "./api/admin/forgot/route";
import * as adminLinkOptions from "./api/admin/link-options/route";
import * as adminLogin from "./api/admin/login/route";
import * as adminLogout from "./api/admin/logout/route";
import * as adminMe from "./api/admin/me/route";
import * as adminMediaOne from "./api/admin/media/[id]/route";
import * as adminMedia from "./api/admin/media/route";
import * as adminOrder from "./api/admin/orders/[id]/route";
import * as adminOrderNotify from "./api/admin/orders/[id]/notify/route";
import * as adminOrders from "./api/admin/orders/route";
import * as adminProduct from "./api/admin/products/[id]/route";
import * as adminProductStock from "./api/admin/products/[id]/stock/route";
import * as adminProductVisibility from "./api/admin/products/[id]/visibility/route";
import * as adminProducts from "./api/admin/products/route";
import * as adminReset from "./api/admin/reset/route";
import * as adminSales from "./api/admin/sales/route";
import * as adminSettings from "./api/admin/settings/route";
import * as adminStats from "./api/admin/stats/route";
import * as blog from "./api/blog/route";
import * as blogPost from "./api/blog/[slug]/route";
import * as checkout from "./api/checkout/route";
import * as checkoutVerify from "./api/checkout/verify/route";
import * as couponCheck from "./api/coupons/check/route";
import * as home from "./api/home/route";
import * as media from "./api/media/[id]/route";
import * as order from "./api/orders/[id]/route";
import * as orderTrack from "./api/orders/track/route";
import * as product from "./api/products/[slug]/route";
import * as products from "./api/products/route";
import * as site from "./api/site/route";
import * as razorpayWebhook from "./api/webhooks/razorpay/route";

/** URL path → handler module. Order matters only where paths overlap (more specific first). */
const ROUTES: [string, Record<string, unknown>][] = [
  // Public shop
  ["/api/site", site],
  ["/api/home", home],
  ["/api/products", products],
  ["/api/products/:slug", product],
  ["/api/orders/track", orderTrack],
  ["/api/orders/:id", order],
  ["/api/media/:id", media],
  ["/api/blog", blog],
  ["/api/blog/:slug", blogPost],
  ["/api/coupons/check", couponCheck],
  ["/api/checkout", checkout],
  ["/api/checkout/verify", checkoutVerify],
  ["/api/webhooks/razorpay", razorpayWebhook],
  // Customer accounts
  ["/api/account/register", accountRegister],
  ["/api/account/login", accountLogin],
  ["/api/account/logout", accountLogout],
  ["/api/account/forgot", accountForgot],
  ["/api/account/reset", accountReset],
  ["/api/account/me", accountMe],
  ["/api/account/orders", accountOrders],
  // Admin (every handler checks the admin session itself)
  ["/api/admin/login", adminLogin],
  ["/api/admin/logout", adminLogout],
  ["/api/admin/forgot", adminForgot],
  ["/api/admin/reset", adminReset],
  ["/api/admin/me", adminMe],
  ["/api/admin/stats", adminStats],
  ["/api/admin/products", adminProducts],
  ["/api/admin/products/:id", adminProduct],
  ["/api/admin/products/:id/stock", adminProductStock],
  ["/api/admin/products/:id/visibility", adminProductVisibility],
  ["/api/admin/category-names", adminCategoryNames],
  ["/api/admin/categories", adminCategories],
  ["/api/admin/orders", adminOrders],
  ["/api/admin/orders/:id", adminOrder],
  ["/api/admin/orders/:id/notify", adminOrderNotify],
  ["/api/admin/sales", adminSales],
  ["/api/admin/customers", adminCustomers],
  ["/api/admin/customers/view", adminCustomerView],
  ["/api/admin/coupons", adminCoupons],
  ["/api/admin/coupons/:id", adminCoupon],
  ["/api/admin/blog", adminBlog],
  ["/api/admin/blog/:id", adminBlogPost],
  ["/api/admin/settings", adminSettings],
  ["/api/admin/link-options", adminLinkOptions],
  ["/api/admin/media", adminMedia],
  ["/api/admin/media/:id", adminMediaOne],
];

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", true);
  // Keep the raw body: handlers parse it themselves (JSON, uploads, and the webhook needs the exact bytes).
  app.use(express.raw({ type: () => true, limit: "25mb" }));

  app.get("/health", async (_req, res) => {
    try {
      await connectDB();
      res.json({ ok: true, db: "connected" });
    } catch {
      res.status(503).json({ ok: false, db: "unreachable" });
    }
  });

  for (const [path, mod] of ROUTES) {
    for (const m of METHODS) {
      const h = mod[m] as Handler | undefined;
      if (h) app[m.toLowerCase() as "get"](path, adapt(h));
    }
  }

  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));
  return app;
}

/**
 * Refuse to run in production with missing or example secrets: the example values are public
 * (they're in .env.example), so anyone could log in to the admin or forge an admin session.
 */
function checkSecrets() {
  const problems: string[] = [];
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_JWT_SECRET, MONGODB_URI } = process.env;
  if (!MONGODB_URI) problems.push("MONGODB_URI is not set");
  if (!ADMIN_EMAIL) problems.push("ADMIN_EMAIL is not set");
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12 || ADMIN_PASSWORD === "change-me-to-a-long-password")
    problems.push("ADMIN_PASSWORD must be your own password of 12+ characters (not the example one)");
  if (!ADMIN_JWT_SECRET || ADMIN_JWT_SECRET.length < 32 || /^replace-with/.test(ADMIN_JWT_SECRET))
    problems.push("ADMIN_JWT_SECRET must be a random string of 32+ characters (not the example one)");
  if (!problems.length) return;
  const msg = `Unsafe settings in backend/.env:\n  - ${problems.join("\n  - ")}`;
  if (process.env.NODE_ENV === "production") {
    console.error(msg);
    process.exit(1);
  }
  console.warn(`⚠ ${msg}\n  (allowed in development only)`);
}

checkSecrets();
void checkRazorpay();
void checkEmail();
if (!whatsappReady()) console.warn("⚠ WhatsApp order messages are off: add WHATSAPP_TOKEN and WHATSAPP_PHONE_ID to backend/.env");
const port = Number(process.env.PORT ?? 4000);
createApp().listen(port, () => {
  console.log(`Soot & Saaz backend running on http://localhost:${port}`);
  connectDB().then(
    () => console.log("MongoDB connected"),
    (e) => console.error("MongoDB connection failed:", e.message),
  );
});
