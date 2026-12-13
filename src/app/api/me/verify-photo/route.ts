import { z } from "zod";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";

// Prototype: the face match runs in the browser and only the result is sent here, so a skilled user could fake it.
// A production version would run the liveness + match check on the server or with a certified eKYC provider.
const Body = z.object({ distance: z.number().min(0).max(2), match: z.boolean() });
const THRESHOLD = 0.55;

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "login" }, { status: 401 });
  if (!user.avatarUrl) return Response.json({ error: "photo" }, { status: 400 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "input" }, { status: 400 });
  const ok = parsed.data.match && parsed.data.distance < THRESHOLD;
  if (ok) await db.user.update({ where: { id: user.id }, data: { verifiedPhotoAt: new Date() } });
  return Response.json({ verified: ok }, { status: ok ? 200 : 422 });
}
