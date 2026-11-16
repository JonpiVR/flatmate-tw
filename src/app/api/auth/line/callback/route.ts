import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSession, getUser } from "@/lib/auth";
import { PUBLIC_URL } from "@/lib/config";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const [state, locale = "zh-TW"] = (jar.get("line_state")?.value ?? "").split(":");
  jar.delete("line_state");
  const fail = NextResponse.redirect(`${PUBLIC_URL}/${locale}/login?error=line`);
  const code = url.searchParams.get("code");
  if (!code || !state || url.searchParams.get("state") !== state) return fail;

  const tokenRes = await fetch("https://api.line.me/oauth2/v2.1/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: `${PUBLIC_URL}/api/auth/line/callback`,
      client_id: process.env.LINE_CHANNEL_ID!,
      client_secret: process.env.LINE_CHANNEL_SECRET!,
    }),
  });
  if (!tokenRes.ok) return fail;
  const { access_token } = (await tokenRes.json()) as { access_token: string };
  const profRes = await fetch("https://api.line.me/v2/profile", { headers: { Authorization: `Bearer ${access_token}` } });
  if (!profRes.ok) return fail;
  const prof = (await profRes.json()) as { userId: string; displayName: string; pictureUrl?: string };

  const current = await getUser();
  let user = await db.user.findUnique({ where: { lineId: prof.userId } });
  if (!user && current) {
    // logged in with email → connect LINE to this account
    user = await db.user.update({ where: { id: current.id }, data: { lineId: prof.userId, avatarUrl: current.avatarUrl ?? prof.pictureUrl } });
  }
  if (!user) {
    user = await db.user.create({
      data: { lineId: prof.userId, name: prof.displayName.slice(0, 40), avatarUrl: prof.pictureUrl, locale },
    });
  }
  if (user.bannedAt) return NextResponse.redirect(`${PUBLIC_URL}/${locale}/login?error=banned`);
  await createSession(user.id);
  return NextResponse.redirect(`${PUBLIC_URL}/${locale}${user.consentAt ? "" : "/welcome"}`);
}
