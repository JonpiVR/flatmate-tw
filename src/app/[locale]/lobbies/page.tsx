import { setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";

// "Lobbies" in the nav: your current lobby, or whole flats to start one from.
export default async function Lobbies({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getUser();
  const seat = user
    ? await db.lobbySeat.findFirst({ where: { userId: user.id, lobby: { status: { not: "closed" } } }, orderBy: { joinedAt: "desc" } })
    : null;
  const queued = !seat && user ? await db.lobbyQueue.findFirst({ where: { userId: user.id, lobby: { status: "open" } } }) : null;
  const id = seat?.lobbyId ?? queued?.lobbyId;
  redirect({ href: id ? `/lobbies/${id}` : "/explore?type=whole", locale });
}
