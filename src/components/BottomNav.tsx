import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getUser } from "@/lib/auth";
import { unreadCount } from "@/lib/unread";

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

/** Mobile tab bar (hidden on desktop). */
export default async function BottomNav() {
  const t = await getTranslations("nav");
  const user = await getUser();
  const unread = user ? await unreadCount(user.id) : 0;
  const item = "relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] text-stone-600";
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      <Link href="/" className={item}>
        <Icon d="M3 11l9-8 9 8M5 10v10h14V10" />
        {t("home")}
      </Link>
      <Link href="/search" className={item}>
        <Icon d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3" />
        {t("search")}
      </Link>
      <Link href="/listings/new" className={item}>
        <Icon d="M12 5v14M5 12h14" />
        {t("post")}
      </Link>
      <Link href="/messages" className={item}>
        <Icon d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        {t("messages")}
        {unread > 0 && (
          <span className="absolute right-[calc(50%-20px)] top-1 rounded-full bg-orange-500 px-1.5 text-[10px] text-white">{unread}</span>
        )}
      </Link>
      <Link href={user ? "/me" : "/login"} className={item}>
        <Icon d="M20 21a8 8 0 0 0-16 0M12 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10z" />
        {user ? t("me") : t("login")}
      </Link>
    </nav>
  );
}
