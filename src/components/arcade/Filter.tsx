export interface FilterOption {
  value: string;
  label: string;
  count?: number;
  color?: string;
}

/** One question with many answers. Wide screens show them all, in as many rows
 *  as it takes; a phone gets a list to pick from, so nothing runs off the side. */
export function FilterRow({
  options, value, onChange, label, className = "",
}: {
  /** the first one means "all" */
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  className?: string;
}) {
  const all = options[0]!.value;
  return (
    <div role="group" aria-label={label} className={`hidden flex-wrap gap-3 md:flex ${className}`}>
      {options.map((o) => (
        <button
          key={o.value} type="button" className="rk8-chip" aria-pressed={o.value === value}
          onClick={() => onChange(o.value === value ? all : o.value)}
        >
          {o.color && <span aria-hidden className="h-4 w-4 rounded-[3px] ring-1 ring-current/50" style={{ background: o.color }} />}
          {o.label}
          {o.count !== undefined && <span className={`tabular-nums ${o.value === value ? "" : "text-dim"}`}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** the same question on a phone, to stand in line with the other fields */
export function FilterSelect({
  options, value, onChange, label, className = "",
}: {
  options: FilterOption[]; value: string; onChange: (value: string) => void; label: string; className?: string;
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={`rk8-input w-full min-w-0 md:hidden ${className}`}>
      {options.map((o, i) => (
        <option key={o.value} value={o.value}>
          {i === 0 ? `${label}: ${o.label.toLowerCase()}` : o.label}
          {i > 0 && o.count !== undefined ? ` (${o.count})` : ""}
        </option>
      ))}
    </select>
  );
}
