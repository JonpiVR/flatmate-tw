"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";

export default function CopyLink({ url }: { url: string }) {
  const t = useTranslations("common");
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <input readOnly value={url} className="input text-xs" onFocus={(e) => e.target.select()} />
      <button
        type="button"
        className="btn shrink-0 text-sm"
        onClick={async () => {
          if (navigator.share) {
            try {
              await navigator.share({ url });
              return;
            } catch {}
          }
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? t("copied") : t("share")}
      </button>
    </div>
  );
}
