import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations("common");
  return (
    <main className="mx-auto max-w-md px-4 py-20 text-center">
      <p className="text-5xl">🏚</p>
      <h1 className="mt-4 text-xl font-bold">{t("notFound")}</h1>
      <Link href="/" className="btn-primary mt-6">{t("backHome")}</Link>
    </main>
  );
}
