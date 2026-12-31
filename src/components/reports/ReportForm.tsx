"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Check } from "@/components/ui/Check";
import { Alert, Field } from "@/components/ui/Page";

const ERR: Record<string, string> = {
  invalid: "Check the marked fields and try again.",
  rate: "That is too many reports from your connection. Try again later.",
  not_found: "That game no longer exists.",
  already_down: "This game has already been taken down.",
  server: "Something went wrong on our side. Try again.",
};

const TYPES = [
  { value: "broken", label: "It doesn't run", hint: "The game fails to start or play" },
  { value: "wrong_info", label: "Wrong details", hint: "The name, year or cover is off" },
  { value: "dmca", label: "Copyright notice", hint: "A formal DMCA takedown request" },
  { value: "other", label: "Something else", hint: "Anything not listed here" },
] as const;

type ReportType = (typeof TYPES)[number]["value"];

export function ReportForm({
  gameId,
  gameTitle,
}: {
  gameId: string;
  gameTitle: string;
}) {
  const [type, setType] = useState<ReportType>("broken");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [done, setDone] = useState<null | { verifying: boolean }>(null);

  const isDmca = type === "dmca";

  const onSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const payload = {
        gameId,
        type,
        body: String(fd.get("body") ?? ""),
        reporterEmail: String(fd.get("reporterEmail") ?? "").trim() || undefined,
        signature: isDmca
          ? String(fd.get("signature") ?? "").trim() || undefined
          : undefined,
        sworn: isDmca ? fd.get("sworn") === "on" : undefined,
      };

      setBusy(true);
      setError(null);
      setFieldErrors({});
      try {
        const res = await fetch("/api/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          // surface per-field Zod errors next to the inputs, not a dead-end banner
          if (data.issues && typeof data.issues === "object")
            setFieldErrors(data.issues as Record<string, string[]>);
          throw new Error(data.message || ERR[data.error as string] || ERR.invalid);
        }
        setDone({ verifying: Boolean(data.verifying) });
      } catch (err) {
        setError(err instanceof Error ? err.message : ERR.server!);
      } finally {
        setBusy(false);
      }
    },
    [gameId, type, isDmca],
  );

  if (done)
    return (
      <div className="rk8-panel rk8-arrive mt-8 max-w-2xl p-5 md:p-6" role="status">
        <p className="flex items-center gap-2.5 text-xl font-semibold"><Check size={26} className="text-go" /> We have your report</p>
        <p className="mt-3">
          {done.verifying
            ? "Check your email and open the confirmation link to activate your DMCA notice. Once confirmed, a moderator is alerted and, if not actioned sooner, the listing is removed automatically within 72 hours."
            : "Thank you. A moderator will look at it."}
        </p>
        <Link href="/library" className="rk8-btn-ghost mt-6">Free games</Link>
      </div>
    );

  return (
    <form onSubmit={onSubmit} className="mt-8 flex max-w-2xl flex-col gap-7">
      <fieldset>
        <legend className="mb-3 font-semibold">What is it about?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {TYPES.map((t) => (
            <label
              key={t.value}
              className="flex cursor-pointer items-start gap-3 rounded-lg bg-surface p-4 hover:bg-surface-3 has-checked:bg-white has-checked:text-ink"
            >
              <input type="radio" name="type" value={t.value} checked={type === t.value} onChange={() => setType(t.value)} className="mt-1 h-4 w-4 accent-ink" />
              <span>
                <span className="block font-semibold">{t.label}</span>
                <span className={`block text-sm ${type === t.value ? "" : "text-dim"}`}>{t.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {isDmca && (
        <div className="rk8-panel flex flex-col gap-5 p-5 md:p-6">
          <p>
            A DMCA notice is a legal document. The fields below are required elements of a valid notice under 17 U.S.C. § 512(c)(3).
          </p>
          <Field label="Your email" error={fieldErrors.reporterEmail?.[0]}>
            <input type="email" name="reporterEmail" required maxLength={200} aria-invalid={!!fieldErrors.reporterEmail} className="rk8-input" autoComplete="email" />
          </Field>
          <Field label="Signature" hint="Your full legal name" error={fieldErrors.signature?.[0]}>
            <input type="text" name="signature" required maxLength={120} aria-invalid={!!fieldErrors.signature} className="rk8-input" autoComplete="name" />
          </Field>
        </div>
      )}

      <Field
        label={isDmca ? "The notice" : "What happens?"}
        hint={isDmca ? "Identify the copyrighted work, the infringing material on this site, your good-faith statement, and confirm the information is accurate." : undefined}
        error={fieldErrors.body?.[0]}
      >
        <textarea
          name="body" required maxLength={4000} rows={isDmca ? 8 : 4} aria-invalid={!!fieldErrors.body} className="rk8-input resize-y"
          placeholder={isDmca ? undefined : `${gameTitle} stops at the title screen, for example`}
        />
      </Field>

      {!isDmca && (
        <Field label="Your email, if you want an answer">
          <input type="email" name="reporterEmail" maxLength={200} className="rk8-input" autoComplete="email" />
        </Field>
      )}

      {/* the sworn statement starts the 72 hour clock */}
      {isDmca && (
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" name="sworn" required className="mt-1 h-5 w-5 shrink-0" />
            <span>
              I have a good-faith belief that the use is not authorized by the copyright owner, its agent, or the law; and I
              swear, under penalty of perjury, that this information is accurate and that I am the copyright owner or
              authorized to act on its behalf.
            </span>
          </label>
          {fieldErrors.sworn?.[0] && <p className="mt-2 text-sm font-semibold text-stop">{fieldErrors.sworn[0]}</p>}
        </div>
      )}

      {error && <Alert>{error}</Alert>}
      <button type="submit" disabled={busy} className="rk8-btn-primary self-start">
        <span className="rk8-stack">
          <span data-off={busy ? "" : undefined}>{isDmca ? "Send the notice" : "Send the report"}</span>
          <span data-off={busy ? undefined : ""}>Sending</span>
        </span>
      </button>
    </form>
  );
}
