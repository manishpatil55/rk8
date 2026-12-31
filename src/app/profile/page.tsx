import type { Metadata } from "next";
import Link from "next/link";
import { Facts, Page } from "@/components/ui/Page";
import { getSystem } from "@/config/systems.config";
import { requireUser } from "@/lib/auth/guards";
import { getUserSubmissions } from "@/lib/games";

export const metadata: Metadata = { title: "Your account" };
export const dynamic = "force-dynamic";

const ROLES: Record<string, string> = { user: "Member", mod: "Moderator", admin: "Admin" };
const STATUS: Record<string, [string, string]> = {
  pending: ["Being reviewed", "text-coin"],
  approved: ["In the library", "text-go"],
  rejected: ["Not accepted", "text-stop"],
  takedown: ["Taken down", "text-stop"],
};

export default async function ProfilePage() {
  const user = await requireUser("/profile");
  const submissions = await getUserSubmissions(user.id);
  return (
    <Page
      title={user.name ?? user.email.split("@")[0]!}
      aside={
        <form action="/api/auth/signout" method="post">
          <button type="submit" className="rk8-btn-ghost">Sign out</button>
        </form>
      }
    >
      <div className="mt-8">
        <Facts
          rows={[
            ["Email", user.email],
            ["Role", ROLES[user.role] ?? user.role],
            ["Member since", new Date(user.createdAt).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" })],
            ["Strikes", user.strikes > 0 ? user.strikes : null],
          ]}
        />
      </div>
      <section aria-labelledby="shared" className="pt-14">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 id="shared" className="text-3xl">Games you shared</h2>
          <Link href="/contribute" className="cmd-link font-semibold text-coin">Share a game</Link>
        </div>
        {submissions.length === 0 ? (
          <p className="text-dim">None yet. When you share one, you can follow its review here.</p>
        ) : (
          <ul>
            {submissions.map((g) => {
              const [label, tone] = STATUS[g.status] ?? [g.status, ""];
              return (
                <li key={g.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b py-4">
                  <span>
                    {g.status === "approved" ? (
                      <Link href={`/play/${g.systemId}/${g.slug}`} className="cmd-link font-semibold">{g.title}</Link>
                    ) : (
                      <span className="font-semibold">{g.title}</span>
                    )}
                    <span className="block text-sm text-dim">
                      {getSystem(g.systemId)?.name ?? g.systemId}
                      {g.status === "rejected" && g.rejectReason && `. ${g.rejectReason}`}
                    </span>
                  </span>
                  <span className={`font-semibold ${tone}`}>{label}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Page>
  );
}
