import { z } from "zod";
import { getUser } from "@/lib/auth";
import { aiAllowed } from "@/lib/ai-limit";
import { listingForCheck, trustCheck } from "@/lib/trust";

const Body = z.object({
  kind: z.enum(["listing", "profile", "message"]),
  text: z.string().max(6000).optional(),
  listingId: z.string().max(40).optional(),
  locale: z.enum(["zh-TW", "en"]),
});

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "login" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "input" }, { status: 400 });
  const { kind, text, listingId, locale } = parsed.data;
  if (!aiAllowed(user.id, "check")) return Response.json({ error: "limit" }, { status: 429 });

  if (listingId) {
    const l = await listingForCheck(listingId);
    if (!l) return Response.json({ error: "notfound" }, { status: 404 });
    const result = await trustCheck("listing", l.text, locale, { facts: l.facts, signals: l.signals });
    return Response.json({ result, checked: l.text });
  }
  if (!text || text.trim().length < 20) return Response.json({ error: "short" }, { status: 400 });
  return Response.json({ result: await trustCheck(kind, text, locale) });
}
