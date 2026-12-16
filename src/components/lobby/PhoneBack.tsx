import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import LocaleSwitch from "@/components/LocaleSwitch";
import Avatar from "@/components/Avatar";
import { BackIcon } from "./icons";

/** Phone only: "‹ Title" bar in place of the logo header (globals.css hides .site-header while this is on the page). */
export function PhoneBack({ href, title, locale, user }: { href: string; title: string; locale: string; user: { name: string; avatarUrl: string | null } | null }) {
  return (
    <div data-phone-back className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-stone-200 bg-white/95 px-4 md:hidden">
      <Link href={href} className="flex min-w-0 items-center gap-1 text-[15px] font-semibold">
        <BackIcon />
        <span className="truncate">{title}</span>
      </Link>
      <div className="ml-auto flex items-center gap-2.5 text-sm">
        <Suspense><LocaleSwitch locale={locale} /></Suspense>
        {user && <Link href="/me"><Avatar url={user.avatarUrl} name={user.name} size={28} /></Link>}
      </div>
    </div>
  );
}
