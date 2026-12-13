import { z } from "zod";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { AI_ENABLED } from "@/lib/ai";
import { aiAllowed } from "@/lib/ai-limit";
import { draftIntro, loadListing, nextQuestion, simulateTenant, writeReport } from "@/lib/agent";

const Turn = z.object({ role: z.enum(["agent", "tenant"]), text: z.string().max(1500), translation: z.string().max(1500).nullable() });
const Body = z.object({
  step: z.enum(["draft", "tenant", "next", "report"]),
  listingId: z.string().max(40),
  locale: z.enum(["zh-TW", "en"]),
  scenario: z.enum(["honest", "scammer"]).default("honest"),
  transcript: z.array(Turn).max(14).default([]),
});

// Stateless: the browser keeps the conversation and sends it with every step.
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "login" }, { status: 401 });
  if (!AI_ENABLED) return Response.json({ error: "generic" }, { status: 503 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "input" }, { status: 400 });
  const { step, listingId, locale, scenario, transcript } = parsed.data;
  if (!aiAllowed(user.id, "agent", 120)) return Response.json({ error: "limit" }, { status: 429 });
  const l = await loadListing(listingId);
  if (!l || l.status !== "active") return Response.json({ error: "notfound" }, { status: 404 });
  // only verified people may let the agent contact real households (example listings are open for the demo)
  if (!l.demo && !user.verifiedPhotoAt) return Response.json({ error: "verify" }, { status: 403 });
  const profile = await db.profile.findUnique({ where: { userId: user.id } });

  if (step === "draft") {
    const turn = await draftIntro(l, user, profile, locale);
    return turn ? Response.json({ turn }) : Response.json({ error: "generic" }, { status: 503 });
  }
  if (step === "tenant") {
    const turn = await simulateTenant(l, transcript, scenario, locale);
    return turn ? Response.json({ turn }) : Response.json({ error: "generic" }, { status: 503 });
  }
  if (step === "next") return Response.json(await nextQuestion(l, profile, transcript, locale));
  return Response.json({ report: await writeReport(l, user, profile, transcript, locale) });
}
