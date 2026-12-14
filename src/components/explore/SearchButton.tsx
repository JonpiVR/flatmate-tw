"use client";
import { useFormStatus } from "react-dom";

export function SearchButton({ label, busy }: { label: string; busy: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary min-w-32" disabled={pending}>
      {pending ? (
        <span className="flex items-center gap-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> {busy}
        </span>
      ) : (
        <>🔎 {label}</>
      )}
    </button>
  );
}
