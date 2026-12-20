import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const ProductSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: "" },
    /** Selling price in rupees. */
    price: { type: Number, required: true, min: 0 },
    /** Optional original price (shown struck through). */
    mrp: { type: Number, min: 0 },
    category: { type: String, required: true, trim: true, index: true },
    images: { type: [String], default: [] },
    sizes: { type: [String], default: [] },
    stock: { type: Number, default: 0, min: 0 },
    featured: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

ProductSchema.index({ name: "text", description: "text", category: "text" });

export type ProductType = InferSchemaType<typeof ProductSchema>;

export const Product = (models.Product as Model<ProductType>) || model<ProductType>("Product", ProductSchema);
