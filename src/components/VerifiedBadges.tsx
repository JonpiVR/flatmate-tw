import { getTranslations } from "next-intl/server";

export default async function VerifiedBadges({ edu, phone, line, photo }: { edu?: boolean; phone?: boolean; line?: boolean; photo?: boolean }) {
  const t = await getTranslations("profile");
  if (!edu && !phone && !line && !photo) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {photo && <span className="chip bg-sky-100 font-medium text-sky-900">📷 {t("verifiedPhoto")}</span>}
      {edu && <span className="chip bg-blue-50 text-blue-800">✓ {t("verifiedEdu")}</span>}
      {phone && <span className="chip bg-blue-50 text-blue-800">✓ {t("verifiedPhone")}</span>}
      {line && <span className="chip bg-green-50 text-green-800">LINE</span>}
    </span>
  );
}
