"use client";
import { useState } from "react";

/** Shares (or copies) the lobby's link. */
export function InviteButton({ url, label, copied, small = false, icon }: { url: string; label: string; copied: string; small?: boolean; icon?: React.ReactNode }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`btn gap-1.5 ${small ? "min-h-9 px-3 py-1.5 text-sm" : "min-h-11"}`}
      onClick={async () => {
        if (navigator.share) {
          try { await navigator.share({ url }); return; } catch {}
        }
        await navigator.clipboard.writeText(url);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
    >
      {icon}
      {done ? copied : label}
    </button>
  );
}
