"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { createLobby } from "@/app/actions/lobby";
import { UsersIcon } from "./icons";

export type RoomRow = { name: string; quote: string | null; max: number; mattress: boolean };
export type StartText = {
  who: string; mixed: string; female: string; male: string; genderHint: string; genderFixed: string;
  seatsPerRoom: string; seatsHint: string; seatsHintPhone: string; max2: string; max1: string; mattress: string; fromPost: string; nothing: string;
  seat: string; seats: string; total: string; each: string; cancel: string; open: string; opening: string;
};

function Submit({ label, busy, className }: { label: string; busy: string; className: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending}>
      <UsersIcon />
      {pending ? busy : label}
    </button>
  );
}

/** Start-a-lobby form: who can join, seats per bedroom (never above what the post allows), price per person. */
export function StartLobbyForm({ flatId, locale, rent, rooms, fixedGender, t, cancelHref }: {
  flatId: string; locale: string; rent: number | null; rooms: RoomRow[]; fixedGender: "female" | "male" | null; t: StartText; cancelHref: string;
}) {
  const [gender, setGender] = useState<string>(fixedGender ?? "mixed");
  const [counts, setCounts] = useState(rooms.map((r) => r.max));
  const total = counts.reduce((a, b) => a + b, 0);
  const n = (x: number) => x.toLocaleString(locale === "en" ? "en-US" : "zh-TW");
  const seg = (v: string, label: string, i: number) => (
    <label key={v} className={`flex min-h-11 items-center px-3.5 text-sm ${i ? "border-l border-stone-300" : ""} ${gender === v ? "bg-teal-700 font-semibold text-white" : "bg-white text-stone-700"} ${fixedGender ? "cursor-not-allowed" : "cursor-pointer"}`}>
      <input type="radio" name="gender" value={v} checked={gender === v} disabled={!!fixedGender && v !== fixedGender} onChange={() => setGender(v)} className="sr-only" />
      {label}
    </label>
  );
  const stepBtn = (label: string, disabled: boolean, onClick: () => void) => (
    <button type="button" disabled={disabled} onClick={onClick} className={`h-9 w-9 rounded-[10px] border border-stone-300 text-lg ${disabled ? "bg-stone-100 text-stone-400" : "bg-white"}`}>{label}</button>
  );
  return (
    <form action={createLobby} className="flex flex-col gap-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="flatId" value={flatId} />
      {fixedGender && <input type="hidden" name="gender" value={fixedGender} />}
      <div className="flex flex-col gap-2">
        <div className="font-semibold">{t.who}</div>
        <div role="radiogroup" className="inline-flex w-fit flex-wrap overflow-hidden rounded-xl border border-stone-300 bg-white">
          {seg("mixed", t.mixed, 0)}{seg("female", t.female, 1)}{seg("male", t.male, 2)}
        </div>
        <div className="text-xs text-stone-500">{fixedGender ? t.genderFixed : t.genderHint}</div>
      </div>
      <div>
        <div className="font-semibold">{t.seatsPerRoom}</div>
        <div className="mb-1 text-xs text-stone-500"><span className="hidden md:inline">{t.seatsHint}</span><span className="md:hidden">{t.seatsHintPhone}</span></div>
        {rooms.map((r, i) => (
          <div key={i} className="flex flex-wrap items-center gap-3 border-t border-stone-100 py-3">
            <div className="min-w-0 flex-[1_1_220px]">
              <div className="font-semibold">{r.name}</div>
              <div className="text-xs text-stone-600">{r.quote ? <>{t.fromPost} <span lang="zh-TW">「{r.quote}」</span></> : t.nothing}</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <span className="chip text-stone-600">{r.max > 1 ? t.max2 : t.max1}</span>
                {r.mattress && counts[i] > 1 && <span className="chip bg-amber-50 text-amber-800">{t.mattress}</span>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {stepBtn("−", counts[i] <= 1, () => setCounts((c) => c.map((x, j) => (j === i ? x - 1 : x))))}
              <span className="min-w-16 text-center font-semibold">{counts[i]} {counts[i] > 1 ? t.seats : t.seat}</span>
              {stepBtn("+", counts[i] >= r.max, () => setCounts((c) => c.map((x, j) => (j === i ? x + 1 : x))))}
              <input type="hidden" name={`room${i + 1}`} value={counts[i]} />
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-baseline gap-2.5 rounded-xl bg-teal-50 px-3.5 py-3">
        <span className="text-sm text-teal-900">{t.total.replace("{n}", String(total)).replace("{rent}", rent != null ? n(rent) : "?")}</span>
        {rent != null && <span className="text-[22px] font-bold text-teal-800">{t.each.replace("{n}", n(Math.round(rent / total)))}</span>}
      </div>
      <div className="hidden justify-end gap-2 md:flex">
        <a href={cancelHref} className="btn">{t.cancel}</a>
        <Submit label={t.open} busy={t.opening} className="btn-primary gap-1.5" />
      </div>
      {/* phone: the action sits above the tab bar, as drawn */}
      <div className="fixed inset-x-0 bottom-[calc(57px+env(safe-area-inset-bottom))] z-30 flex border-t border-stone-200 bg-white px-4 py-2.5 md:hidden">
        <Submit label={t.open} busy={t.opening} className="btn-primary w-full gap-1.5" />
      </div>
    </form>
  );
}
