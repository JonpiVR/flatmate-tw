"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { normArea, REUSE_HOURS } from "@/lib/explore";

/**
 * Search button. Queues the agents for this area unless it was searched in the last REUSE_HOURS
 * (then the saved rooms are the answer and the source site is not contacted again).
 * The website never fetches anything itself: scripts/explorer/worker.mjs picks the job up.
 */
export async function searchArea(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  const q = String(form.get("q") ?? "");
  const max = String(form.get("max") ?? "").replace(/\D/g, "");
  const flagged = form.get("flagged") ? "1" : "";
  const type = String(form.get("type") ?? "");
  const beds = String(form.get("beds") ?? "").replace(/\D/g, "");
  const area = normArea(q);
  if (area) {
    const since = new Date(Date.now() - REUSE_HOURS * 3600e3);
    const recent = await db.searchJob.findFirst({
      where: { area, createdAt: { gte: since }, status: { in: ["queued", "running", "done"] } },
      select: { id: true },
    });
    // a cap on the queue, so nobody can line up hundreds of searches
    const waiting = await db.searchJob.count({ where: { status: { in: ["queued", "running"] } } });
    if (!recent && waiting < 20) await db.searchJob.create({ data: { area } });
  }
  const p = new URLSearchParams();
  if (q.trim()) p.set("q", q.trim());
  if (max) p.set("max", max);
  if (flagged) p.set("flagged", flagged);
  if (["shared", "own", "whole"].includes(type)) p.set("type", type);
  if (type === "whole" && beds) p.set("beds", beds);
  redirect(`/${locale}/explore?${p}`);
}
