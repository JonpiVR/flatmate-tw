"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { setListingStatus } from "@/app/actions/listing";

type S = "draft" | "active" | "paused" | "filled" | "removed";

export default function StatusControls({ id, status }: { id: string; status: S }) {
  const t = useTranslations("listing");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const set = (s: "active" | "paused" | "filled" | "draft") =>
    start(async () => {
      setErr(null);
      const r = await setListingStatus(id, s);
      if ("error" in r && r.error) setErr(t(`statusError.${r.error}`));
      router.refresh();
    });
  if (status === "removed") return <p className="text-sm text-red-700">{t("status.removed")}</p>;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        {t("currentStatus")}: <span className="font-semibold">{t(`status.${status}`)}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {status !== "active" && (
          <button disabled={pending} onClick={() => set("active")} className="btn-primary">
            {status === "draft" ? t("publish") : t("reactivate")}
          </button>
        )}
        {status === "active" && (
          <>
            <button disabled={pending} onClick={() => set("filled")} className="btn-primary">{t("markFilled")}</button>
            <button disabled={pending} onClick={() => set("paused")} className="btn">{t("pause")}</button>
          </>
        )}
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </div>
  );
}
