import { z } from "zod";
import { getUser } from "@/lib/auth";
import { aiAllowed } from "@/lib/ai-limit";
import { explainLease } from "@/lib/lease";

const Body = z.object({ text: z.string().min(50).max(10000), locale: z.enum(["zh-TW", "en"]) });

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "login" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "short" }, { status: 400 });
  if (!aiAllowed(user.id, "lease", 20)) return Response.json({ error: "limit" }, { status: 429 });
  const result = await explainLease(parsed.data.text, parsed.data.locale);
  if (!result) return Response.json({ error: "generic" }, { status: 503 });
  return Response.json({ result });
}
