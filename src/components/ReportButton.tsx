"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { createReport } from "@/app/actions/report";
import { REPORT_REASONS } from "@/lib/options";

export default function ReportButton({ type, id, small = false }: { type: "listing" | "user" | "message"; id: string; small?: boolean }) {
  const t = useTranslations("report");
  const o = useTranslations("opt");
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("scam");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "done" | "login" | "error">("idle");
  const [pending, start] = useTransition();

  if (state === "done") return <span className="text-xs text-stone-500">{t("thanks")}</span>;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={small ? "text-xs text-stone-400 hover:text-red-600" : "text-sm text-stone-500 underline hover:text-red-600"}>
        {t("button")}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-3 text-lg font-semibold">{t("title")}</h2>
            <div className="mb-3 flex flex-col gap-2">
              {REPORT_REASONS.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm">
                  <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />
                  {o(`report.${r}`)}
                </label>
              ))}
            </div>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} className="input mb-3" placeholder={t("notePh")} />
            {state === "login" && <p className="mb-2 text-sm text-red-600">{t("login")}</p>}
            {state === "error" && <p className="mb-2 text-sm text-red-600">{t("error")}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setOpen(false)}>{t("cancel")}</button>
              <button
                type="button"
                disabled={pending}
                className="btn-primary bg-red-600 hover:bg-red-700"
                onClick={() =>
                  start(async () => {
                    const r = await createReport(type, id, reason, note);
                    if ("ok" in r) setState("done");
                    else setState(r.error === "login" ? "login" : "error");
                  })
                }
              >
                {t("submit")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
