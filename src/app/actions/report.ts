"use server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { isOneOf, REPORT_REASONS } from "@/lib/options";

export async function createReport(targetType: "listing" | "user" | "message", targetId: string, reason: string, note: string) {
  const user = await getUser();
  if (!user) return { error: "login" as const };
  if (!isOneOf(REPORT_REASONS, reason)) return { error: "reason" as const };
  const recent = await db.report.count({ where: { reporterId: user.id, createdAt: { gt: new Date(Date.now() - 864e5) } } });
  if (recent >= 20) return { error: "limit" as const };
  await db.report.create({
    data: { reporterId: user.id, targetType, targetId, reason: `${reason}${note.trim() ? `: ${note.trim().slice(0, 1000)}` : ""}` },
  });
  return { ok: true as const };
}
