import "server-only";
import type { User } from "@prisma/client";
import { db } from "./db";
import { chatJson } from "./ai";
import { DISTRICTS, districtName } from "./districts";
import { buildWhere, listingCardInclude, listingCompat } from "./listings";
import { hiddenUserIds } from "./blocks";
import { notRisky } from "./trust";

// The small assistant in the corner of every page. It answers questions and can run the steps of the agent plan:
// search & rank rooms (Fetch/Rank), check a room for scams (Trust & Safety), contact the flatmates (outreach agent),
// explain a contract, verify the profile. It never invents listings – rooms only come from the database.

export type AssistantMsg = { role: "user" | "assistant"; content: string };
export type AssistantReply = {
  reply: string;
  rooms?: { id: string; title: string; rent: number; district: string; score: number | null; photo: string | null }[];
  links?: { href: string; label: string }[];
  check?: { level: string; summary: string | null };
};

type Plan = {
  reply?: string;
  action?: { type?: string; districts?: string[]; max_rent?: number | null; page?: string } | null;
};

const PAGES: Record<string, string> = {
  check: "/safety/check", lease: "/safety/lease", verify: "/verify", picks: "/match", safety: "/safety", profile: "/profile", post: "/listings/new", search: "/search",
};

function systemPrompt(locale: string, ctx: string) {
  const lang = locale === "en" ? "English" : "Traditional Chinese as used in Taiwan (繁體中文)";
  return `You are the Flatmate assistant, a small chat helper on a flatshare website in Taipei, Taiwan. Many users are international students or newcomers.
Answer in ${lang} (if the user writes in another language, answer in that language). Be short and friendly: 1-4 sentences.

What you can do – choose an "action" when it helps, otherwise null:
- {"type": "search", "districts": [district ids], "max_rent": number or null} – find and rank rooms that fit the user (you will NOT see the results; just say you're showing matches). District ids: ${DISTRICTS.map((d) => `${d.id} (${d.en}/${d.zh})`).join(", ")}. Near NTU → daan, zhongzheng; near NTUST → daan; near NCCU → wenshan; near CGU (Linkou) → none known, leave empty.
- {"type": "check_listing"} – run the scam check on the listing the user is looking at (only if CONTEXT has a listing).
- {"type": "agent"} – let the AI agent contact the flatmates of the listing the user is looking at and ask about sleep, cleaning, guests, noise, smoking (only if CONTEXT has a listing).
- {"type": "open", "page": one of ${Object.keys(PAGES).join(", ")}} – link to a page: check = paste a listing/message/photos from Facebook or LINE to check for scams; lease = explain a Chinese rental contract; verify = photo verification; picks = AI room picks; safety = safety tips.

Facts you may use (Taiwan): never pay a deposit before seeing the room and the contract; the deposit for a residential lease is at most 2 months' rent; ask whether household registration (入籍) and the rent subsidy (租金補貼) are possible; meet in person or by video call; scammers often say they are abroad and move the chat to LINE.
Never invent listings, prices or people. Don't give legal certainty – suggest the lease explainer or the city's free rental consultation.

CONTEXT
${ctx}

Answer as JSON: {"reply": "...", "action": null}`;
}

export async function runAssistant(user: User, messages: AssistantMsg[], path: string, locale: string): Promise<AssistantReply | null> {
  // context: the page the user is on
  const listingId = path.match(/\/listings\/([a-z0-9]{20,40})(?:$|[/?#])/)?.[1] ?? null;
  const listing = listingId ? await db.listing.findUnique({ where: { id: listingId }, select: { id: true, title: true, rent: true, district: true, status: true, demo: true, riskLevel: true, riskReasons: true } }) : null;
  const profile = await db.profile.findUnique({ where: { userId: user.id } });
  const ctx = [
    `page: ${path}`,
    listing ? `listing on screen: "${listing.title}", NT$${listing.rent}/month, ${districtName(listing.district, "en")}${listing.demo ? " (example listing)" : ""}` : "no listing on screen",
    `user photo verified: ${user.verifiedPhotoAt ? "yes" : "no"}; lifestyle profile filled: ${profile ? "yes" : "no"}`,
  ].join("\n");

  const history = messages.slice(-10).map((m) => `${m.role === "user" ? "USER" : "ASSISTANT"}: ${m.content}`).join("\n");
  const plan = await chatJson<Plan>(systemPrompt(locale, ctx), `CHAT\n${history}\n\nWrite the assistant's next message.`);
  if (!plan?.reply) return null;
  const out: AssistantReply = { reply: String(plan.reply).slice(0, 1200) };
  const a = plan.action;
  const en = locale === "en";

  if (a?.type === "search") {
    const districts = (a.districts ?? []).filter((d) => DISTRICTS.some((x) => x.id === d));
    const max = typeof a.max_rent === "number" && a.max_rent > 0 ? Math.round(a.max_rent) : undefined;
    const hidden = await hiddenUserIds(user.id);
    const rows = await db.listing.findMany({
      where: {
        AND: [
          buildWhere({ max: max ? String(max) : undefined }, null, hidden),
          districts.length ? { district: { in: districts } } : {},
          { ownerId: { not: user.id } },
          notRisky,
        ],
      },
      include: listingCardInclude,
      take: 200,
      orderBy: { createdAt: "desc" },
    });
    out.rooms = rows
      .map((l) => ({ l, c: listingCompat(l, { id: user.id, profile }) }))
      .filter((x) => !x.c?.conflicts.length)
      .sort((x, y) => (y.c?.score ?? -1) - (x.c?.score ?? -1))
      .slice(0, 3)
      .map(({ l, c }) => ({ id: l.id, title: l.title, rent: l.rent, district: districtName(l.district, locale), score: c?.score ?? null, photo: l.photos[0]?.url ?? null }));
    out.links = [{ href: "/match", label: en ? "More AI picks" : "更多 AI 推薦" }];
  } else if (a?.type === "check_listing" && listing) {
    const r = listing.riskReasons as { summary?: string | null } | null;
    out.check = { level: listing.demo ? "none" : listing.riskLevel ?? "none", summary: r?.summary ?? null };
    out.links = [{ href: `/safety/check?listing=${listing.id}`, label: en ? "Full safety check" : "完整安全檢查" }];
  } else if (a?.type === "agent" && listing) {
    out.links = [{ href: `/ai/agent?listing=${listing.id}`, label: en ? "Start the AI agent" : "啟動 AI 代理" }];
  } else if (a?.type === "open" && a.page && PAGES[a.page]) {
    const labels: Record<string, [string, string]> = {
      check: ["Open the scam check", "開啟詐騙檢查"], lease: ["Open the lease explainer", "開啟合約解說"], verify: ["Verify my photo", "驗證我的照片"],
      picks: ["Open AI picks", "開啟 AI 推薦"], safety: ["Safety tips", "安全提示"], profile: ["Edit my profile", "編輯個人檔案"],
      post: ["Offer a room", "刊登房間"], search: ["Search rooms", "搜尋房間"],
    };
    out.links = [{ href: PAGES[a.page], label: labels[a.page][en ? 0 : 1] }];
  }
  return out;
}
