// Radio/checkbox chips without client JS (styled via peer-checked).
type Opt = { value: string; label: string };

export function ChoiceChips({
  name,
  options,
  value,
  multiple = false,
  required = false,
}: {
  name: string;
  options: Opt[];
  value?: string | string[] | null;
  multiple?: boolean;
  required?: boolean;
}) {
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o, i) => (
        <label key={o.value} className="cursor-pointer">
          <input
            type={multiple ? "checkbox" : "radio"}
            name={name}
            value={o.value}
            defaultChecked={selected.includes(o.value)}
            required={required && !multiple && i === 0}
            className="peer sr-only"
          />
          <span className="inline-block rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm peer-checked:border-teal-700 peer-checked:bg-teal-700 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-teal-600/40">
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}
