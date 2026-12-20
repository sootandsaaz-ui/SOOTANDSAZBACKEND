import { adminGuard } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { Settings } from "@/lib/models/Settings";
import { getSettings, parseSettings } from "@/lib/settings";


export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  return Response.json({ settings: await getSettings() });
}

export async function PUT(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const parsed = parseSettings(await req.json().catch(() => null));
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  await connectDB();
  await Settings.updateOne({ key: "site" }, { $set: { ...parsed.data, key: "site" } }, { upsert: true });
  return Response.json({ settings: await getSettings() });
}
