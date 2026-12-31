import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert, Field, Page } from "@/components/ui/Page";
import { DEV_AUTH, DEV_AUTH_EMAIL, enabledProviders } from "@/lib/auth/config";
import { getCurrentUser } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  provider: "That way of signing in isn't set up here.",
  state: "Signing in took too long. Start again.",
  denied: "Signing in was cancelled.",
  email_required: "Your account didn't share an email address. Allow it, then try again.",
  email_unverified: "Confirm your email address with that service first, then try again.",
  banned: "This account is suspended.",
  invalid_credentials: "The email or the password is wrong.",
  orphaned_identity: "The record for this account is missing. Contact whoever runs this site.",
  exchange: "Signing in didn't work. Try again.",
  dev: "The local sign-in didn't work.",
};

function safeNext(v: string | undefined): string {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/";
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const sp = await searchParams;
  const next = safeNext(sp.next);

  // already signed in → bounce onward
  if (await getCurrentUser()) redirect(next);

  const providers = enabledProviders();
  const err = sp.error ? (ERRORS[sp.error] ?? "Signing in didn't work.") : null;

  return (
    <Page
      title="Sign in"
      intro="You don't need an account to play. It is for sharing games you made, and for having your saves on more than one device."
    >
      <div className="mt-8 flex max-w-md flex-col gap-6">
        {err && <Alert>{err}</Alert>}
        {providers.length > 0 && (
          <div className="flex flex-col gap-4">
            {providers.map((p) => (
              <a key={p.id} href={`/api/auth/signin/${p.id}?next=${encodeURIComponent(next)}`} className="rk8-btn-primary">
                Continue with {p.label}
              </a>
            ))}
          </div>
        )}
        {providers.length === 0 && !DEV_AUTH && (
          <p>
            Signing in isn&apos;t set up on this copy of RK8. Whoever runs it can add the Discord or Google keys to <code>.env</code>.
          </p>
        )}
        {DEV_AUTH && (
          <form action="/api/auth/dev" method="post" className="rk8-panel flex flex-col gap-5 p-5 md:p-6">
            <h2 className="text-2xl">On this computer only</h2>
            <input type="hidden" name="next" value={next} />
            <Field label="Email">
              <input name="email" type="email" defaultValue={DEV_AUTH_EMAIL} autoComplete="username" className="rk8-input" />
            </Field>
            <Field label="Password">
              <input name="password" type="password" autoComplete="current-password" className="rk8-input" />
            </Field>
            <button type="submit" className="rk8-btn-primary">Sign in as admin</button>
          </form>
        )}
      </div>
    </Page>
  );
}
