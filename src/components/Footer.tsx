import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function Footer() {
  const t = await getTranslations("footer");
  return (
    <footer className="mt-12 border-t border-stone-200 bg-white pb-24 pt-6 text-sm text-stone-500 md:pb-6">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-x-5 gap-y-2 px-4">
        <Link href="/safety">{t("safety")}</Link>
        <Link href="/privacy">{t("privacy")}</Link>
        <Link href="/terms">{t("terms")}</Link>
        <span className="ml-auto">{t("notBroker")}</span>
      </div>
    </footer>
  );
}
