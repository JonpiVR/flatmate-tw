import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { coverUrl } from "@/lib/listings";
import Avatar from "@/components/Avatar";
import ChatThread from "@/components/ChatThread";
import SafetyTips from "@/components/SafetyTips";
import PushToggle from "@/components/PushToggle";
import { PUSH_ENABLED } from "@/lib/config";
import { blockedEitherWay, iBlocked } from "@/lib/blocks";
import BlockButton from "@/components/BlockButton";

export const metadata = { robots: { index: false } };

export default async function Conversation({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale);
  const c = await db.conversation.findUnique({
    where: { id },
    include: {
      listing: { select: { id: true, title: true, rent: true, ownerId: true, photos: { orderBy: { order: "asc" }, take: 1 } } },
      participants: { include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
      messages: { orderBy: { createdAt: "asc" }, take: 500 },
    },
  });
  if (!c || !c.participants.some((p) => p.userId === user.id)) notFound();
  await db.conversationParticipant.update({
    where: { conversationId_userId: { conversationId: id, userId: user.id } },
    data: { lastReadAt: new Date() },
  });
  const t = await getTranslations("messages");
  const other = c.participants.find((p) => p.userId !== user.id);
  const cover = coverUrl(c.listing);
  const iAmSeeker = c.listing.ownerId !== user.id;
  const blocked = other ? await blockedEitherWay(user.id, other.userId) : false;
  const blockedByMe = other ? await iBlocked(user.id, other.userId) : false;
  const tb = await getTranslations("block");
  return (
    <main className="mx-auto flex max-w-2xl flex-col px-4 pt-4">
      <div className="mb-3 flex items-center gap-3">
        <Link href="/messages" className="text-2xl text-stone-500" aria-label={t("back")}>‹</Link>
        {other && (
          <Link href={`/users/${other.user.id}`} className="flex items-center gap-2">
            <Avatar url={other.user.avatarUrl} name={other.user.name} size={36} />
            <span className="font-semibold">{other.user.name}</span>
          </Link>
        )}
        {other && (
          <div className="ml-auto">
            <BlockButton userId={other.userId} blocked={blockedByMe} locale={locale} back={`/${locale}/messages/${c.id}`} small />
          </div>
        )}
      </div>
      <Link href={`/listings/${c.listing.id}`} className="card mb-3 flex items-center gap-3 p-2 text-sm hover:bg-stone-50">
        {cover && <img src={cover} alt="" className="h-10 w-10 rounded-lg object-cover" />}
        <span className="flex-1 truncate">{c.listing.title}</span>
        <span className="font-semibold text-teal-800">NT${c.listing.rent.toLocaleString()}</span>
      </Link>
      {c.messages.length < 6 && (
        <div className="mb-3">
          <SafetyTips compact />
          {iAmSeeker && <p className="hint mt-2">{t("addressNote")}</p>}
        </div>
      )}
      {PUSH_ENABLED && <PushToggle publicKey={process.env.VAPID_PUBLIC_KEY!} compact />}
      {blocked && <p className="mb-3 rounded-xl bg-stone-100 p-3 text-sm text-stone-600">{blockedByMe ? tb("youBlocked") : tb("unavailable")}</p>}
      <ChatThread
        disabled={blocked}
        conversationId={c.id}
        me={user.id}
        locale={locale}
        initial={c.messages.map((m) => ({ id: m.id, senderId: m.senderId, body: m.body, createdAt: m.createdAt.toISOString() }))}
        initialOtherRead={other?.lastReadAt?.toISOString() ?? null}
      />
    </main>
  );
}
