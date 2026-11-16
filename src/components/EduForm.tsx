"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { requestEduVerification, type EduState } from "@/app/actions/account";

export default function EduForm({ locale }: { locale: string }) {
  const t = useTranslations("settings");
  const [state, action, pending] = useActionState<EduState, FormData>(requestEduVerification, {});
  if (state.sent)
    return (
      <p className="text-sm text-teal-800">
        {t("eduSent")}
        {state.devLink && (
          <a href={state.devLink} className="mt-1 block break-all text-xs underline">{state.devLink}</a>
        )}
      </p>
    );
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row">
      <input type="hidden" name="locale" value={locale} />
      <input name="eduEmail" type="email" required placeholder="b12345678@ntu.edu.tw" className="input" />
      <button disabled={pending} className="btn shrink-0">{t("eduSend")}</button>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
