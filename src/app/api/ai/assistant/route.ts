import { z } from "zod";
import { getUser } from "@/lib/auth";
import { AI_ENABLED } from "@/lib/ai";
import { aiAllowed } from "@/lib/ai-limit";
import { runAssistant } from "@/lib/assistant";

const Body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(2000), sig: z.string().max(64).optional() })).min(1).max(30),
  path: z.string().max(300),
  locale: z.enum(["zh-TW", "en"]),
});

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "login" }, { status: 401 });
  if (!AI_ENABLED) return Response.json({ error: "generic" }, { status: 503 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "input" }, { status: 400 });
  if (!aiAllowed(user.id, "assistant", 150)) return Response.json({ error: "limit" }, { status: 429 });
  const r = await runAssistant(user, parsed.data.messages, parsed.data.path, parsed.data.locale);
  return r ? Response.json(r) : Response.json({ error: "generic" }, { status: 503 });
}
