"use server";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { createSession, destroySession, newToken, sha256 } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { DEV_LOGIN_LINKS, PUBLIC_URL } from "@/lib/config";
import { canSendLoginEmail } from "@/lib/ratelimit";

export type LoginState = { error?: string; sent?: boolean; devLink?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function requestLogin(_: LoginState, form: FormData): Promise<LoginState> {
  const locale = String(form.get("locale") ?? "zh-TW");
  const t = await getTranslations({ locale, namespace: "login" });
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 200 || email.endsWith(".invalid")) return { error: t("invalidEmail") };
  if (!(await canSendLoginEmail(email))) return { error: t("tooMany") };

  const token = newToken();
  await db.emailToken.create({
    data: { id: sha256(token), email, purpose: "login", expiresAt: new Date(Date.now() + 30 * 60e3) },
  });
  const link = `${PUBLIC_URL}/${locale}/login/verify?token=${token}`;
  const sent = await sendEmail(email, t("emailSubject"), t("emailBody", { link }));
  if (sent) return { sent: true };

  if (DEV_LOGIN_LINKS) {
    const existing = await db.user.findUnique({ where: { email } });
    if (existing?.role !== "admin") return { sent: true, devLink: link };
  }
  return { error: t("emailUnavailable") };
}

export async function verifyLogin(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  const token = String(form.get("token") ?? "");
  const row = await db.emailToken.findUnique({ where: { id: sha256(token) } });
  if (!row || row.purpose !== "login" || row.usedAt || row.expiresAt < new Date()) {
    redirect(`/${locale}/login?error=expired`);
  }
  await db.emailToken.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  let user = await db.user.findUnique({ where: { email: row.email } });
  if (user?.bannedAt) redirect(`/${locale}/login?error=banned`);
  if (!user) user = await db.user.create({ data: { email: row.email, name: row.email.split("@")[0], locale } });
  await createSession(user.id);
  redirect(user.consentAt ? `/${locale}` : `/${locale}/welcome`);
}

export async function logout(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  await destroySession();
  redirect(`/${locale}`);
}
