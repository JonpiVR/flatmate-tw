import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ ok: true, db: true, commit: process.env.GIT_COMMIT ?? "dev" });
  } catch {
    return Response.json({ ok: false, db: false }, { status: 503 });
  }
}
