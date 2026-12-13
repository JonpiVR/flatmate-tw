"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";

async function admin() {
  const u = await getUser();
  if (!u || u.role !== "admin") throw new Error("forbidden");
  return u;
}

export async function handleReport(form: FormData) {
  await admin();
  const id = String(form.get("id"));
  const action = String(form.get("action"));
  const note = String(form.get("note") ?? "").slice(0, 500) || null;
  const r = await db.report.findUnique({ where: { id } });
  if (!r) return;
  if (action === "remove") {
    if (r.targetType === "listing") await db.listing.updateMany({ where: { id: r.targetId }, data: { status: "removed" } });
    if (r.targetType === "message") await db.message.updateMany({ where: { id: r.targetId }, data: { body: "[removed by moderator]" } });
  }
  if (action === "ban") {
    const userId =
      r.targetType === "user"
        ? r.targetId
        : r.targetType === "listing"
          ? (await db.listing.findUnique({ where: { id: r.targetId } }))?.ownerId
          : (await db.message.findUnique({ where: { id: r.targetId } }))?.senderId;
    if (userId) await banUser(userId);
  }
  await db.report.update({ where: { id }, data: { status: action === "dismiss" ? "dismissed" : "resolved", adminNote: note } });
  revalidatePath("/", "layout");
}

async function banUser(userId: string) {
  await db.user.update({ where: { id: userId }, data: { bannedAt: new Date() } });
  await db.session.deleteMany({ where: { userId } });
  await db.listing.updateMany({ where: { ownerId: userId, status: { in: ["active", "paused", "draft"] } }, data: { status: "removed" } });
}

export async function adminListing(form: FormData) {
  await admin();
  const id = String(form.get("id"));
  const action = String(form.get("action"));
  if (action === "remove") await db.listing.update({ where: { id }, data: { status: "removed" } });
  if (action === "restore") await db.listing.update({ where: { id }, data: { status: "paused" } });
  revalidatePath("/", "layout");
}

export async function adminUser(form: FormData) {
  const me = await admin();
  const id = String(form.get("id"));
  if (id === me.id) return;
  if (form.get("action") === "ban") await banUser(id);
  if (form.get("action") === "unban") await db.user.update({ where: { id }, data: { bannedAt: null } });
  revalidatePath("/", "layout");
}

/** Moderator decision on an item flagged by the automatic scam / fake-profile check. */
export async function adminRisk(form: FormData) {
  await admin();
  const type = String(form.get("type"));
  const id = String(form.get("id"));
  const action = String(form.get("action"));
  if (type === "listing") {
    const l = await db.listing.findUnique({ where: { id } });
    if (!l) return;
    if (action === "approve") await db.listing.update({ where: { id }, data: { riskLevel: "approved", ...(l.status === "paused" && l.riskLevel === "high" ? { status: "active" as const } : {}) } });
    if (action === "remove") await db.listing.update({ where: { id }, data: { status: "removed" } });
    if (action === "ban") await banUser(l.ownerId);
  }
  if (type === "user") {
    if (action === "approve") await db.user.update({ where: { id }, data: { riskLevel: "approved" } });
    if (action === "ban") await banUser(id);
  }
  revalidatePath("/", "layout");
}
