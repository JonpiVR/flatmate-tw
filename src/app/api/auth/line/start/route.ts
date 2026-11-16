import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { LINE_LOGIN_ENABLED, PUBLIC_URL } from "@/lib/config";

export async function GET(req: Request) {
  const locale = new URL(req.url).searchParams.get("locale") === "en" ? "en" : "zh-TW";
  if (!LINE_LOGIN_ENABLED) return NextResponse.redirect(`${PUBLIC_URL}/${locale}/login`);
  const state = randomBytes(16).toString("hex");
  (await cookies()).set("line_state", `${state}:${locale}`, { httpOnly: true, secure: PUBLIC_URL.startsWith("https:"), sameSite: "lax", maxAge: 600, path: "/" });
  const q = new URLSearchParams({
    response_type: "code",
    client_id: process.env.LINE_CHANNEL_ID!,
    redirect_uri: `${PUBLIC_URL}/api/auth/line/callback`,
    state,
    scope: "openid profile",
    ui_locales: locale,
  });
  return NextResponse.redirect(`https://access.line.me/oauth2/v2.1/authorize?${q}`);
}
