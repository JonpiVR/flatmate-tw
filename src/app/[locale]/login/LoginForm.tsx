"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { requestLogin, type LoginState } from "./actions";

export default function LoginForm({ locale }: { locale: string }) {
  const t = useTranslations("login");
  const [state, action, pending] = useActionState<LoginState, FormData>(requestLogin, {});
  if (state.sent) {
    return (
      <div className="rounded-xl bg-teal-50 p-4 text-teal-900">
        <p className="font-medium">{t("checkInbox")}</p>
        {state.devLink && (
          <p className="mt-3 text-sm">
            <span className="block text-xs text-orange-700">{t("devNotice")}</span>
            <a href={state.devLink} className="break-all underline">{t("devLink")}</a>
          </p>
        )}
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="locale" value={locale} />
      <label className="text-sm font-medium" htmlFor="email">{t("email")}</label>
      <input id="email" name="email" type="email" required autoComplete="email" inputMode="email"
        className="input" placeholder="you@example.com" />
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending} className="btn-primary">{pending ? "…" : t("sendLink")}</button>
    </form>
  );
}
