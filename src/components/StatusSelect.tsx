"use client";

const ARROW =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='%23765a6a' stroke-width='3'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";

/** A status as a colored pill that is also the menu to change it. */
export function StatusSelect<T extends string>({
  value,
  options,
  styles,
  label,
  onChange,
}: {
  value: T;
  options: readonly T[];
  styles: Record<T, string>;
  label: string;
  onChange: (v: T) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={`cursor-pointer appearance-none rounded-full border-0 py-1 pl-3 pr-7 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${styles[value]}`}
      style={{ backgroundImage: ARROW, backgroundRepeat: "no-repeat", backgroundPosition: "right 0.6rem center" }}
    >
      {options.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}
