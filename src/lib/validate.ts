import { slugify } from "./format";

type Result<T> = { data: T } | { error: string };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown) => (v === "" || v == null ? NaN : Number(v));

export interface CustomerInput {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

export function parseCustomer(v: unknown): Result<CustomerInput> {
  const b = (v ?? {}) as Record<string, unknown>;
  const c: CustomerInput = {
    name: str(b.name),
    email: str(b.email).toLowerCase(),
    phone: str(b.phone).replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""),
    address: str(b.address),
    city: str(b.city),
    state: str(b.state),
    pincode: str(b.pincode),
  };
  if (c.name.length < 2 || c.name.length > 80) return { error: "Please enter your full name" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) return { error: "Please enter a valid email" };
  if (!/^[6-9]\d{9}$/.test(c.phone)) return { error: "Please enter a valid 10-digit mobile number" };
  if (c.address.length < 5 || c.address.length > 300) return { error: "Please enter your full address" };
  if (!c.city || c.city.length > 60) return { error: "Please enter your city" };
  if (!c.state || c.state.length > 60) return { error: "Please enter your state" };
  if (!/^\d{6}$/.test(c.pincode)) return { error: "Please enter a valid 6-digit pincode" };
  return { data: c };
}

export interface ProductInput {
  name: string;
  slug: string;
  description: string;
  price: number;
  mrp?: number;
  category: string;
  images: string[];
  sizes: string[];
  stock: number;
  featured: boolean;
  active: boolean;
}

const list = (v: unknown, sep: RegExp) =>
  (Array.isArray(v) ? v : typeof v === "string" ? v.split(sep) : []).map((x) => String(x).trim()).filter(Boolean);

export function parseProduct(v: unknown): Result<ProductInput> {
  const b = (v ?? {}) as Record<string, unknown>;
  const name = str(b.name);
  if (!name) return { error: "Name is required" };
  const slug = slugify(str(b.slug) || name);
  if (!slug) return { error: "Slug is invalid" };
  const price = num(b.price);
  if (!(price > 0)) return { error: "Price must be more than 0" };
  const mrpRaw = num(b.mrp);
  const mrp = Number.isFinite(mrpRaw) && mrpRaw > price ? mrpRaw : undefined;
  const category = str(b.category);
  if (!category) return { error: "Category is required" };
  const stock = Math.floor(num(b.stock));
  if (!(stock >= 0)) return { error: "Stock must be 0 or more" };
  const images = list(b.images, /\r?\n/).filter((u) => /^https?:\/\/\S+$/i.test(u) || u.startsWith("/"));
  const sizes = [...new Set(list(b.sizes, /,/).map((s) => s.toUpperCase()))];
  return {
    data: {
      name,
      slug,
      description: str(b.description),
      price,
      mrp,
      category,
      images,
      sizes,
      stock,
      featured: b.featured === true || b.featured === "on",
      active: b.active === undefined ? true : b.active === true || b.active === "on",
    },
  };
}
