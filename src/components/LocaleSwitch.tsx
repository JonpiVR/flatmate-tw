"use client";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";

export default function LocaleSwitch({ locale }: { locale: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const other = locale === "en" ? "zh-TW" : "en";
  return (
    <button
      type="button"
      onClick={() => {
        const qs = params.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { locale: other });
        document.cookie = `NEXT_LOCALE=${other}; path=/; max-age=31536000`;
      }}
      className="rounded-full border border-stone-300 px-2.5 py-1 text-xs hover:bg-stone-100"
    >
      {other === "en" ? "EN" : "中文"}
    </button>
  );
}
