"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { deletePhoto, reorderPhotos } from "@/app/actions/listing";
import { downscale } from "@/lib/client-image";

type Photo = { id: string; thumb: string };

export default function PhotoManager({ listingId, initial, max }: { listingId: string; initial: Photo[]; max: number }) {
  const t = useTranslations("photos");
  const [photos, setPhotos] = useState(initial);
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  async function upload(files: FileList) {
    setErr(null);
    const list = Array.from(files).slice(0, max - photos.length);
    setBusy(list.length);
    for (const f of list) {
      const fd = new FormData();
      fd.append("file", await downscale(f));
      const res = await fetch(`/api/listings/${listingId}/photos`, { method: "POST", body: fd });
      if (res.ok) {
        const p = (await res.json()) as Photo;
        setPhotos((cur) => [...cur, p]);
      } else setErr(t("error"));
      setBusy((b) => b - 1);
    }
  }

  async function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= photos.length) return;
    const next = photos.slice();
    [next[i], next[j]] = [next[j], next[i]];
    setPhotos(next);
    await reorderPhotos(listingId, next.map((p) => p.id));
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {photos.map((p, i) => (
          <div key={p.id} className="group relative aspect-square overflow-hidden rounded-xl bg-stone-200">
            <img src={p.thumb} alt="" className="h-full w-full object-cover" />
            {i === 0 && <span className="absolute left-1 top-1 chip bg-teal-700 text-white">{t("cover")}</span>}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/50 p-1 text-white">
              <button type="button" onClick={() => move(i, -1)} className="px-2" aria-label={t("left")}>‹</button>
              <button
                type="button"
                className="px-2"
                aria-label={t("delete")}
                onClick={async () => {
                  setPhotos((cur) => cur.filter((x) => x.id !== p.id));
                  await deletePhoto(listingId, p.id);
                }}
              >
                ✕
              </button>
              <button type="button" onClick={() => move(i, 1)} className="px-2" aria-label={t("right")}>›</button>
            </div>
          </div>
        ))}
        {photos.length < max && (
          <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-300 text-sm text-stone-500 hover:border-teal-600 hover:text-teal-700">
            <span className="text-3xl">+</span>
            {busy > 0 ? t("uploading", { n: busy }) : t("add")}
            <input type="file" accept="image/*" multiple className="sr-only" disabled={busy > 0} onChange={(e) => e.target.files && upload(e.target.files)} />
          </label>
        )}
      </div>
      <p className="hint mt-2">{t("hint", { max })}</p>
      {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
    </div>
  );
}
