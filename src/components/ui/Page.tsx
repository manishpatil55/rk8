/** Every plain page starts on the same line as the header, with the same
 *  heading, however wide its content is. */
export function Page({
  title, intro, children, aside,
}: {
  title: string;
  intro?: React.ReactNode;
  children?: React.ReactNode;
  /** facts or a link, at the end of the heading's line */
  aside?: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-12 md:px-8">
      {/* on a phone what goes at the end of the line comes after the sentence instead */}
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <h1 className="min-w-0 text-[clamp(2.2rem,5vw,3.4rem)]">{title}</h1>
        {intro && <div className="max-w-[62ch] text-lg text-dim sm:col-span-2 sm:row-start-2">{intro}</div>}
        {aside && <div className="sm:col-start-2 sm:row-start-1 sm:pb-1">{aside}</div>}
      </div>
      {children}
    </div>
  );
}

/** a labelled field in a form */
export function Field({
  label, hint, error, className = "", children,
}: {
  label: string; hint?: string; error?: string; className?: string; children: React.ReactNode;
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-2 ${className}`}>
      <span className="font-semibold">{label}</span>
      {children}
      {hint && <span className="text-sm text-dim">{hint}</span>}
      {error && <span className="text-sm font-semibold text-stop">{error}</span>}
    </label>
  );
}

/** name and value pairs, lined up in columns */
export function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-12 sm:grid-cols-2 lg:grid-cols-3">
      {rows.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-6 border-b py-3">
          <dt className="shrink-0 text-dim">{k}</dt>
          <dd className="min-w-0 break-words text-right font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Alert({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border-2 border-stop px-4 py-3 font-semibold text-stop">
      {children}
    </p>
  );
}
