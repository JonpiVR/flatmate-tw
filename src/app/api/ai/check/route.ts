import { z } from "zod";
import { getUser } from "@/lib/auth";
import { aiAllowed } from "@/lib/ai-limit";
import { listingForCheck, photoSignals, trustCheck } from "@/lib/trust";
import { checkPhotos } from "@/lib/photo-check";

const Fields = z.object({
  kind: z.enum(["listing", "profile", "message"]),
  text: z.string().max(6000).optional(),
  listingId: z.string().max(40).optional(),
  locale: z.enum(["zh-TW", "en"]),
});
const MAX_PHOTOS = 4;
const MAX_BYTES = 10 * 1024 * 1024;

// Manual safety check: a listing on Flatmate, or pasted text + uploaded photos/screenshots from anywhere.
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "login" }, { status: 401 });

  let fields: unknown;
  const bufs: Buffer[] = [];
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const fd = await req.formData().catch(() => null);
    if (!fd) return Response.json({ error: "input" }, { status: 400 });
    fields = { kind: fd.get("kind"), text: fd.get("text") || undefined, listingId: fd.get("listingId") || undefined, locale: fd.get("locale") };
    for (const f of fd.getAll("photos").slice(0, MAX_PHOTOS)) {
      if (f instanceof File && f.size > 0 && f.size <= MAX_BYTES && f.type.startsWith("image/")) bufs.push(Buffer.from(await f.arrayBuffer()));
    }
  } else {
    fields = await req.json().catch(() => null);
  }
  const parsed = Fields.safeParse(fields);
  if (!parsed.success) return Response.json({ error: "input" }, { status: 400 });
  const { kind, text, listingId, locale } = parsed.data;
  if (!aiAllowed(user.id, "check")) return Response.json({ error: "limit" }, { status: 429 });

  if (listingId) {
    const l = await listingForCheck(listingId);
    if (!l) return Response.json({ error: "notfound" }, { status: 404 });
    const result = await trustCheck("listing", l.text, locale, { facts: l.facts, signals: l.signals });
    return Response.json({ result, photos: [] });
  }

  const photos = bufs.length ? await checkPhotos(bufs, locale) : { findings: [], usedVision: false };
  const ps = photoSignals(photos.findings);
  const fullText = [text?.trim(), ps.screenshotText && `[text from screenshot]\n${ps.screenshotText}`].filter(Boolean).join("\n\n");
  if (fullText.length < 20 && !bufs.length) return Response.json({ error: "short" }, { status: 400 });
  const result = await trustCheck(kind, fullText || "(only photos were provided)", locale, { facts: ps.facts || undefined, signals: ps.signals });
  return Response.json({ result, photos: photos.findings, usedVision: photos.usedVision });
}
