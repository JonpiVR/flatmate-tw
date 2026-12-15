import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { getUser } from "@/lib/auth";
import { unreadCount } from "@/lib/unread";
import LocaleSwitch from "./LocaleSwitch";
import Avatar from "./Avatar";

export default async function Header() {
  const t = await getTranslations("nav");
  const tc = await getTranslations("common");
  const locale = await getLocale();
  const user = await getUser();
  const unread = user ? await unreadCount(user.id) : 0;
  return (
    <header className="site-header sticky top-0 z-40 border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2 font-bold text-teal-800">
          <img src="/icons/icon-192.png" alt="" className="h-7 w-7 rounded-md" />
          <span>{tc("appName")}</span>
        </Link>
        <nav className="ml-6 hidden items-center gap-5 text-sm md:flex">
          <Link href="/search" className="hover:text-teal-700">{t("search")}</Link>
          <Link href="/match" className="font-medium text-teal-700 hover:text-teal-800">✨ {t("match")}</Link>
          <Link href="/explore" className="hover:text-teal-700">🧭 {t("explore")}</Link>
          <Link href="/lobbies" className="flex items-center gap-1.5 hover:text-teal-700">
            {t("lobbies")}
            <span className="rounded-full bg-teal-100 px-1.5 text-[11px] font-semibold text-teal-800">{t("new")}</span>
          </Link>
          <Link href="/safety" className="hover:text-teal-700">🛡️ {t("ai")}</Link>
          <Link href="/listings/new" className="hover:text-teal-700">{t("post")}</Link>
          {user && (
            <Link href="/messages" className="hover:text-teal-700">
              {t("messages")}
              {unread > 0 && <span className="ml-1 rounded-full bg-orange-500 px-1.5 text-xs text-white">{unread}</span>}
            </Link>
          )}
          {user?.role === "admin" && <Link href="/admin" className="hover:text-teal-700">{t("admin")}</Link>}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <Suspense>
            <LocaleSwitch locale={locale} />
          </Suspense>
          {user ? (
            <Link href="/me" className="flex items-center gap-2" aria-label={t("me")}>
              <Avatar url={user.avatarUrl} name={user.name} size={32} />
            </Link>
          ) : (
            <Link href="/login" className="rounded-full bg-teal-700 px-3 py-1.5 font-medium text-white hover:bg-teal-800">
              {t("login")}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
