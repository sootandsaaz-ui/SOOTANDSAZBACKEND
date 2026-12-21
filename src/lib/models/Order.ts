import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { ORDER_STATUSES } from "../constants";

const ItemSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    size: { type: String },
    qty: { type: Number, required: true, min: 1 },
    image: { type: String },
  },
  { _id: false },
);

const CustomerSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, default: "" },
    phone: { type: String, default: "" },
    address: { type: String, default: "" },
    city: { type: String, default: "" },
    state: { type: String, default: "" },
    pincode: { type: String, default: "" },
  },
  { _id: false },
);

const OrderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    /** Secret shown only to the buyer, so order pages can't be guessed by id. */
    accessKey: { type: String, required: true },
    items: { type: [ItemSchema], required: true },
    customer: { type: CustomerSchema, required: true },
    subtotal: { type: Number, required: true },
    shipping: { type: Number, required: true },
    total: { type: Number, required: true },
    status: { type: String, enum: ORDER_STATUSES, default: "pending", index: true },
    /** Razorpay details, set at checkout and once the payment is verified. */
    payment: {
      razorpayOrderId: { type: String, index: true },
      razorpayPaymentId: { type: String },
      razorpaySignature: { type: String },
    },
    paidAt: { type: Date },
    /** online = ordered and paid on the website; offline = sale recorded in the admin (shop, exhibition…). */
    channel: { type: String, enum: ["online", "offline"], default: "online", index: true },
    /** How the customer paid. ("whatsapp" is only kept so any older bookings still load.) */
    paymentMethod: { type: String, enum: ["razorpay", "cash", "upi", "card", "other", "whatsapp"], default: "razorpay" },
    discount: { type: Number, default: 0 },
    couponCode: { type: String },
    /** Set when a logged-in shopper places the order. */
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", index: true },
    /** Was the customer's confirmation sent? Each is "sent", "failed" or "off" (not set up). */
    confirmation: { email: { type: String }, whatsapp: { type: String }, at: { type: Date } },
    /** Did the shop get its new-order alert, and at which address? */
    alert: { email: { type: String }, to: { type: String }, at: { type: Date } },
    /** The same for the later messages: packed, shipped, delivered. */
    updates: {
      processing: { email: String, whatsapp: String, at: Date },
      shipped: { email: String, whatsapp: String, at: Date },
      delivered: { email: String, whatsapp: String, at: Date },
    },
    note: { type: String, default: "" },
  },
  { timestamps: true },
);

export type OrderType = InferSchemaType<typeof OrderSchema>;

export const Order = (models.Order as Model<OrderType>) || model<OrderType>("Order", OrderSchema);
