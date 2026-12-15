"use client";
import { useState } from "react";

/** Copies a text (e.g. the message for the landlord). */
export function CopyButton({ text, label, copied }: { text: string; label: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn min-h-9 px-3 py-1.5 text-sm"
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* clipboard blocked */ }
      }}
    >
      {done ? copied : label}
    </button>
  );
}
