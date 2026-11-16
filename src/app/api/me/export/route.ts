import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";

/** PDPA: download all personal data we hold about the user as JSON. */
export async function GET() {
  const user = await getUser();
  if (!user) return new Response("login required", { status: 401 });
  const data = await db.user.findUnique({
    where: { id: user.id },
    include: {
      profile: true,
      listings: { include: { photos: true, flatmates: true } },
      flatmateOf: true,
      messages: { select: { id: true, conversationId: true, body: true, createdAt: true } },
      reports: true,
      pushSubs: { select: { id: true, createdAt: true } },
    },
  });
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="roomie-tw-data-${user.id}.json"`,
    },
  });
}
