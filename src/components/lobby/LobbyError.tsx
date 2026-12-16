import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

/** Why joining didn't work, with the way to fix it. */
export async function LobbyError({ code }: { code: string }) {
  const t = await getTranslations("lobby");
  const known = ["edu", "gender", "genderUnset", "closed", "consent", "member"];
  if (!known.includes(code)) return null;
  const fix = code === "edu" ? "/settings" : code === "genderUnset" ? "/profile" : code === "consent" ? "/welcome" : null;
  return (
    <p className="card mt-4 border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      {t(`e_${code}`)} {fix && <Link href={fix} className="font-semibold text-teal-700">{t(`fix_${code}`)} ›</Link>}
    </p>
  );
}
