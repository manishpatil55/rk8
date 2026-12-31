"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { Check } from "@/components/ui/Check";
import { Alert, Field } from "@/components/ui/Page";
import { MANUFACTURERS, getSystem, systemsFor } from "@/config/systems.config";
import { bestSystem } from "@/lib/detect";

const ERR: Record<string, string> = {
  attestation: "Confirm that you have the right to share this file.",
  invalid: "Check the fields and try again.",
  system: "Choose the machine it runs on.",
  no_rom: "Choose the game's file first.",
  too_large: "The file is larger than 256 MB.",
  ext: "That machine doesn't take this type of file.",
  magic: "What is in the file doesn't match that machine.",
  duplicate: "This exact file is already in the library.",
  pending_cap: "Three of your games are waiting for review already.",
  cover_large: "The cover is larger than 5 MB.",
  cover_type: "The cover has to be a PNG, JPEG or WebP.",
  rate: "That was a bit fast. Wait a moment, then try again.",
  auth: "You were signed out. Sign in again.",
  banned: "This account can't share games.",
  email: "Confirm your email address with the service you sign in with first.",
  server: "Something went wrong on our side. Try again.",
  form: "The upload didn't go through. Try again.",
};

const MB = 1024 * 1024;

interface Done {
  slug: string;
  systemId: string;
}

export function ContributeForm({ slotsLeft }: { slotsLeft: number }) {
  const [file, setFile] = useState<File | null>(null);
  const [systemId, setSystemId] = useState("");
  const [detected, setDetected] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const onFile = useCallback(async (f: File) => {
    setError(null);
    setFile(f);
    if (titleRef.current && !titleRef.current.value)
      titleRef.current.value = f.name.replace(/\.[^.]+$/, "");
    // sniff the head for a magic-byte suggestion
    const head = new Uint8Array(await f.slice(0, MB).arrayBuffer());
    const guess = bestSystem(f.name, head);
    setDetected(guess);
    if (guess) setSystemId(guess);
  }, []);

  const onSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!file) return setError(ERR.no_rom!);
      if (!systemId) return setError(ERR.system!);
      const fd = new FormData(e.currentTarget);
      fd.set("rom", file);
      fd.set("systemId", systemId);

      setBusy(true);
      setProgress(0);
      setError(null);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/contribute");
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) setProgress(Math.round((ev.loaded / ev.total) * 100));
      };
      xhr.onload = () => {
        setBusy(false);
        let body: { ok?: boolean; error?: string; message?: string; slug?: string; systemId?: string } = {};
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          /* ignore */
        }
        if (xhr.status === 200 && body.ok) {
          setDone({ slug: body.slug!, systemId: body.systemId! });
        } else {
          setError(body.message || ERR[body.error ?? "server"] || ERR.server!);
        }
      };
      xhr.onerror = () => {
        setBusy(false);
        setError(ERR.server!);
      };
      xhr.send(fd);
    },
    [file, systemId],
  );

  if (done)
    return (
      <div className="rk8-panel rk8-arrive mt-8 max-w-2xl p-5 md:p-6" role="status">
        <p className="flex items-center gap-2.5 text-xl font-semibold"><Check size={26} className="text-go" /> Your game is in for review</p>
        <p className="mt-3">Nobody else sees it until a moderator has said yes. Your account page shows how it is going.</p>
        <div className="mt-6 flex flex-wrap gap-4">
          <Link href="/profile" className="rk8-btn-primary">My account</Link>
          <button
            type="button" className="rk8-btn-ghost"
            onClick={() => {
              setDone(null);
              setFile(null);
              setSystemId("");
              setDetected(null);
              setProgress(0);
            }}
          >
            Share another
          </button>
        </div>
      </div>
    );

  const system = systemId ? getSystem(systemId) : undefined;
  return (
    <form onSubmit={onSubmit} className="mt-8 flex max-w-2xl flex-col gap-7">
      <label
        data-own-drop
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files[0];
          if (f) onFile(f);
        }}
        className={`flex min-h-44 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-[3px] border-dashed p-6 text-center ${
          dragOver ? "border-coin bg-surface" : "border-rim"
        }`}
      >
        <span className="break-all text-lg font-semibold">{file ? file.name : "Drop the game's file here, or press to choose it"}</span>
        <span className="text-dim">{file ? `${(file.size / MB).toFixed(1)} MB` : "Up to 256 MB"}</span>
        <input
          type="file" name="rom" className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
          }}
        />
      </label>

      <div className="grid items-start gap-6 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2">
          <input ref={titleRef} name="title" required maxLength={120} className="rk8-input" />
        </Field>
        <Field label="Machine" hint={detected ? `The file looks like ${getSystem(detected)?.name ?? detected}` : undefined}>
          <select value={systemId} onChange={(e) => setSystemId(e.target.value)} required className="rk8-input">
            <option value="">Choose a machine</option>
            {MANUFACTURERS.map((m) => (
              <optgroup key={m.id} label={m.label}>
                {systemsFor(m.id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label="Why it may be shared">
          <select name="licenseClass" required className="rk8-input">
            <option value="homebrew">I made it, or its maker gives it away</option>
            <option value="public_domain">Public domain</option>
            <option value="open">Open licence</option>
          </select>
        </Field>
        <Field label="Year, if you know it">
          <input name="year" type="number" min={1970} max={2100} className="rk8-input" />
        </Field>
        <Field label="Players, if you know it">
          <input name="players" type="number" min={1} max={8} className="rk8-input" />
        </Field>
        <Field label="What is it like?" hint="A sentence or two, or leave it empty" className="sm:col-span-2">
          <textarea name="description" maxLength={2000} rows={3} className="rk8-input resize-y" />
        </Field>
        <Field label="Cover" hint="PNG, JPEG or WebP up to 5 MB, or leave it empty" className="sm:col-span-2">
          <input
            name="cover" type="file" accept="image/png,image/jpeg,image/webp"
            className="rk8-input file:mr-3 file:rounded-md file:border-0 file:bg-surface-3 file:px-3 file:py-1 file:font-semibold file:text-white"
          />
        </Field>
      </div>

      {system?.bios && (
        <p className="text-dim">Players add the BIOS for {system.name} themselves. Never put a BIOS file into your upload.</p>
      )}

      <label className="flex items-start gap-3">
        <input type="checkbox" name="attestation" required className="mt-1 h-5 w-5 shrink-0" />
        <span>
          I have the right to share this file. It is homebrew, public domain, or openly licensed, and I accept the submission
          policy. Commercial games are removed and repeat infringers are banned.
        </span>
      </label>

      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="submit" disabled={busy || slotsLeft <= 0} data-busy={busy ? "" : undefined} className="rk8-btn-primary">
          {busy ? <Faces busy progress={progress} /> : <Faces progress={0} />}
          {busy && (
            <span aria-hidden className="rk8-run bg-go text-ink" style={{ clipPath: `inset(0 ${100 - progress}% 0 0)` }}>
              <Faces busy progress={progress} />
            </span>
          )}
        </button>
        <span className="text-dim">
          {slotsLeft > 0 ? `You can have 3 games in review at a time, ${slotsLeft} more now.` : "Three of your games are in review. Wait for one of them first."}
        </span>
      </div>
    </form>
  );
}

/** the key's two wordings, in the same place */
const Faces = ({ busy, progress }: { busy?: boolean; progress: number }) => (
  <span className="rk8-stack">
    <span data-off={busy ? "" : undefined}>Send for review</span>
    <span data-off={busy ? undefined : ""} className="tabular-nums">{progress}% sent</span>
  </span>
);
