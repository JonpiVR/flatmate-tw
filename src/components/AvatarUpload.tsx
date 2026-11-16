"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { downscale } from "@/lib/client-image";
import Avatar from "./Avatar";

export default function AvatarUpload({ url, name }: { url: string | null; name: string }) {
  const t = useTranslations("profile");
  const [src, setSrc] = useState(url);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  return (
    <div className="flex items-center gap-4">
      <Avatar url={src} name={name} size={72} />
      <label className="btn cursor-pointer text-sm">
        {busy ? "…" : t("changePhoto")}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy(true);
            setErr(false);
            const fd = new FormData();
            fd.append("file", await downscale(f, 1024));
            const res = await fetch("/api/me/avatar", { method: "POST", body: fd });
            setBusy(false);
            if (res.ok) setSrc((await res.json()).url);
            else setErr(true);
          }}
        />
      </label>
      {err && <span className="text-sm text-red-600">{t("photoError")}</span>}
    </div>
  );
}
