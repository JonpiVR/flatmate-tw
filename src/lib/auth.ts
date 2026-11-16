import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { PUBLIC_URL } from "./config";

const COOKIE = "fs_session";
const SESSION_DAYS = 60;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export async function createSession(userId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.session.create({ data: { id: sha256(token), userId, expiresAt } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: PUBLIC_URL.startsWith("https:"),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(COOKIE);
}

/** Current user (or null). Cached per request. */
export const getUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { id: sha256(token) }, include: { user: true } });
  if (!s || s.expiresAt < new Date() || s.user.bannedAt) return null;
  return s.user;
});

/** For pages/actions that need a login. Users without consent are sent to onboarding first. */
export async function requireUser(locale: string, opts: { allowNoConsent?: boolean } = {}) {
  const u = await getUser();
  if (!u) redirect(`/${locale}/login`);
  if (!u.consentAt && !opts.allowNoConsent) redirect(`/${locale}/welcome`);
  return u;
}

export async function requireAdmin(locale: string) {
  const u = await requireUser(locale);
  if (u.role !== "admin") redirect(`/${locale}`);
  return u;
}
