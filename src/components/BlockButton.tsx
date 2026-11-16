"use client";
import { useTranslations } from "next-intl";
import { blockUser, unblockUser } from "@/app/actions/block";

/** Block / unblock form. Blocking asks for confirmation first. */
export default function BlockButton({ userId, blocked, locale, back, small = false }: { userId: string; blocked: boolean; locale: string; back: string; small?: boolean }) {
  const t = useTranslations("block");
  const cls = small ? "text-xs text-stone-400 hover:text-red-600" : "text-sm text-stone-500 underline hover:text-red-600";
  return (
    <form
      action={blocked ? unblockUser : blockUser}
      onSubmit={(e) => {
        if (!blocked && !confirm(t("confirm"))) e.preventDefault();
      }}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="back" value={back} />
      <button className={cls}>{blocked ? t("unblock") : t("block")}</button>
    </form>
  );
}
