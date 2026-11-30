"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";

export default function CopyText({ text }: { text: string }) {
  const t = useTranslations("common");
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="text-xs font-medium text-teal-700 hover:underline"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setOk(true);
        setTimeout(() => setOk(false), 2000);
      }}
    >
      {ok ? t("copied") : t("copy")}
    </button>
  );
}
