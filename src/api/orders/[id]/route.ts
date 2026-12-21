import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db";
import { Order } from "@/lib/models/Order";

/** GET /api/orders/:id?k=<accessKey>: the buyer's own order page. The secret key stops guessing by id. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const k = new URL(req.url).searchParams.get("k");
  if (!isValidObjectId(id) || !k) return Response.json({ error: "Not found" }, { status: 404 });
  await connectDB();
  const order = await Order.findOne({ _id: id, accessKey: k }).select("-accessKey -payment -customerId -updates -alert").lean();
  return order ? Response.json({ order }) : Response.json({ error: "Not found" }, { status: 404 });
}
