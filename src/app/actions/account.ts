"use server";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { destroySession, getUser, newToken, sha256 } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { DEV_LOGIN_LINKS, PUBLIC_URL } from "@/lib/config";
import { canSendLoginEmail } from "@/lib/ratelimit";
import { deleteImage } from "@/lib/uploads";

export async function setEmailNotify(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  await db.user.update({ where: { id: user.id }, data: { notifyEmail: form.get("notifyEmail") === "on" } });
  redirect(`/${locale}/settings?saved=1`);
}

export type EduState = { error?: string; sent?: boolean; devLink?: string };

/** Sends a verification link to a university address (.edu.tw). */
export async function requestEduVerification(_: EduState, form: FormData): Promise<EduState> {
  const locale = String(form.get("locale") ?? "zh-TW");
  const t = await getTranslations({ locale, namespace: "settings" });
  const user = await getUser();
  if (!user) return { error: t("loginFirst") };
  const email = String(form.get("eduEmail") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@([a-z0-9-]+\.)*edu\.tw$/.test(email)) return { error: t("eduInvalid") };
  if (!(await canSendLoginEmail(email))) return { error: t("tooMany") };
  const token = newToken();
  await db.emailToken.create({ data: { id: sha256(token), email, purpose: "edu", userId: user.id, expiresAt: new Date(Date.now() + 24 * 3600e3) } });
  const link = `${PUBLIC_URL}/${locale}/verify-edu?token=${token}`;
  if (await sendEmail(email, t("eduEmailSubject"), t("eduEmailBody", { link }))) return { sent: true };
  if (DEV_LOGIN_LINKS) return { sent: true, devLink: link };
  return { error: t("emailUnavailable") };
}

export async function confirmEdu(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  const token = String(form.get("token") ?? "");
  const row = await db.emailToken.findUnique({ where: { id: sha256(token) } });
  if (!row || row.purpose !== "edu" || row.usedAt || row.expiresAt < new Date() || !row.userId) redirect(`/${locale}/settings?edu=expired`);
  await db.emailToken.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  await db.user.update({ where: { id: row.userId }, data: { verifiedEduEmail: true, eduEmail: row.email } });
  redirect(`/${locale}/settings?edu=ok`);
}

/** PDPA: delete the account and everything attached to it. */
export async function deleteAccount(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  const user = await getUser();
  if (!user) redirect(`/${locale}`);
  if (form.get("confirm") !== "DELETE") redirect(`/${locale}/settings?confirm=1`);
  const photos = await db.listingPhoto.findMany({ where: { listing: { ownerId: user.id } }, select: { url: true } });
  const avatar = user.avatarUrl?.match(/\/api\/img\/([a-f0-9]{24})\.webp/)?.[1];
  await destroySession();
  await db.user.delete({ where: { id: user.id } });
  for (const p of photos) await deleteImage(p.url);
  if (avatar) await deleteImage(avatar);
  redirect(`/${locale}?accountDeleted=1`);
}
