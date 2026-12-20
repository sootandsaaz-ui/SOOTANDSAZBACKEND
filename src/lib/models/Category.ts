import { Schema, model, models, type Model } from "mongoose";

/** A product category (Tops, Sarees, Earrings…). Managed at /admin/categories. */
const CategorySchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    /** Which collection it belongs to: clothing | jewellery | accessories. ("collection" is reserved in Mongoose.) */
    group: { type: String, required: true, enum: ["clothing", "jewellery", "accessories"] },
    image: { type: String, default: "" },
    sort: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export interface CategoryDoc {
  name: string;
  group: "clothing" | "jewellery" | "accessories";
  image: string;
  sort: number;
  active: boolean;
}

export const Category = (models.Category as Model<CategoryDoc>) || model<CategoryDoc>("Category", CategorySchema);
