export const STORE_NAME = "Soot & Saaz";
/** The business WhatsApp (the shop has its own copy in frontend/lib/constants.ts). */
export const WHATSAPP_URL = "https://wa.me/919928098131";
export const WHATSAPP_DISPLAY = "+91 99280 98131";
export const INSTAGRAM_URL = "https://www.instagram.com/sootandsaaz/";
export const INSTAGRAM_HANDLE = "@sootandsaaz";

/**
 * The store's two collections and the product categories in each.
 * A product's `category` should be one of these names; the admin form suggests them.
 */
export const COLLECTIONS = {
  clothing: {
    label: "Clothing",
    blurb: "Kurtis, co-ords, festive sets & tops",
    image: "/images/collection-clothing.jpg",
    categories: ["Tops", "Sarees", "Kurtas", "Dupattas", "Fabrics"],
  },
  jewellery: {
    label: "Jewellery",
    blurb: "Jhumkas, necklaces & bangles",
    image: "/images/collection-jewellery.jpg",
    categories: ["Earrings", "Necklaces", "Bangles", "Rings"],
  },
  accessories: {
    label: "Accessories",
    blurb: "Bandanas, scarves & bags",
    image: "/images/products/patchwork-kantha-top-3.jpg",
    categories: [],
  },
} as const;
export type CollectionKey = keyof typeof COLLECTIONS;
export const ALL_CATEGORIES: string[] = Object.values(COLLECTIONS).flatMap((c) => [...c.categories]);

/** Cover images for category tiles (files live in public/images). */
export const CATEGORY_IMAGES: Record<string, string> = {
  Tops: "/images/cat-tops.jpg",
  Sarees: "/images/cat-sarees.jpg",
  Kurtas: "/images/cat-kurtas.jpg",
  Dupattas: "/images/cat-dupattas.jpg",
  Fabrics: "/images/cat-fabrics.jpg",
  Earrings: "/images/cat-earrings.jpg",
  Necklaces: "/images/cat-necklaces.jpg",
  Bangles: "/images/cat-bangles.jpg",
  Rings: "/images/cat-rings.jpg",
};

/** Free shipping at or above this subtotal (₹), else a flat fee. */
export const FREE_SHIPPING_ABOVE = 1999;
export const SHIPPING_FEE = 99;
export const MAX_QTY_PER_LINE = 10;

export const ORDER_STATUSES = ["pending", "paid", "processing", "shipped", "delivered", "cancelled", "failed"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Where an admin may move an order from each status.
 * pending = payment not completed yet. "paid" is only ever set by a verified Razorpay payment.
 */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["cancelled"],
  failed: ["cancelled"],
  paid: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

/** Orders that have been paid for (count toward revenue). */
export const PAID_STATUSES: OrderStatus[] = ["paid", "processing", "shipped", "delivered"];
