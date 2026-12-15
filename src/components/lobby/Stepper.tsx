import { CheckIcon } from "./icons";

/** The 6 lobby steps: Seats › Lock › Team contract › Viewing › Lease (off Flatmate) › Move in. `current` is 0-based; 6 = all done. */
export function Stepper({ current, labels }: { current: number; labels: string[] }) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto">
      {labels.map((label, i) => {
        const done = i < current, now = i === current;
        return (
          <div key={label} className="contents">
            <div className="flex flex-none items-center gap-1.5">
              <span
                className={`inline-flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                  done ? "border-teal-700 bg-teal-700 text-white" : now ? "border-teal-700 bg-white text-teal-700" : "border-stone-300 bg-stone-100 text-stone-400"
                }`}
              >
                {done ? <CheckIcon /> : i + 1}
              </span>
              <span className={`whitespace-nowrap text-xs ${now ? "font-semibold text-teal-800" : "text-stone-500"} ${now ? "" : "hidden md:inline"}`}>{label}</span>
            </div>
            {i < labels.length - 1 && <span className={`h-0.5 min-w-2 flex-1 ${done ? "bg-teal-700" : "bg-stone-200"}`} />}
          </div>
        );
      })}
    </div>
  );
}
