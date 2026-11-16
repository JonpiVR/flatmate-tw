import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { coverUrl } from "@/lib/listings";
import Avatar from "@/components/Avatar";

export const metadata = { robots: { index: false } };

export default async function Messages({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale);
  const t = await getTranslations("messages");
  const convs = await db.conversation.findMany({
    where: { participants: { some: { userId: user.id } } },
    orderBy: { lastMessageAt: "desc" },
    include: {
      listing: { select: { id: true, title: true, photos: { orderBy: { order: "asc" }, take: 1 } } },
      participants: { include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <h1 className="mb-4 text-2xl font-bold">{t("title")}</h1>
      {convs.length === 0 && <p className="text-stone-500">{t("none")}</p>}
      <ul className="flex flex-col gap-2">
        {convs.map((c) => {
          const other = c.participants.find((p) => p.userId !== user.id)?.user;
          const mine = c.participants.find((p) => p.userId === user.id);
          const last = c.messages[0];
          const unread = last && last.senderId !== user.id && (!mine?.lastReadAt || mine.lastReadAt < c.lastMessageAt);
          const cover = coverUrl(c.listing);
          return (
            <li key={c.id}>
              <Link href={`/messages/${c.id}`} className={`card flex items-center gap-3 p-3 hover:bg-stone-50 ${unread ? "border-teal-500" : ""}`}>
                <Avatar url={other?.avatarUrl} name={other?.name ?? "?"} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`truncate ${unread ? "font-bold" : "font-medium"}`}>{other?.name}</span>
                    {unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-orange-500" />}
                  </div>
                  <div className="truncate text-xs text-stone-500">{c.listing.title}</div>
                  <div className="truncate text-sm text-stone-600">{last ? last.body : t("noMessagesYet")}</div>
                </div>
                {cover && <img src={cover} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
