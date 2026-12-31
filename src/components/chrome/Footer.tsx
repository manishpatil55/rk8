import Link from "next/link";
import { FILES_ONLY } from "@/lib/site";

const LINKS = FILES_ONLY ? [
  ["/bios", "BIOS files"],
  ["/legal", "Legal"],
  ["/contact", "Contact"],
] as const : [
  ["/contribute", "Share a game you made"],
  ["/charts", "Most played"],
  ["/bios", "BIOS files"],
  ["/legal", "Legal"],
  ["/dmca", "Takedown requests"],
  ["/contact", "Contact"],
] as const;

export function Footer() {
  return (
    <footer className="mt-20 bg-surface-2">
      <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-x-12 gap-y-6 px-4 py-10 md:px-8">
        <p className="max-w-[46ch] text-dim">
          RK8 is a free player with no ads and no tracking. It comes with no commercial games. Machine names belong to
          their owners.
        </p>
        <nav aria-label="more" className="grid grid-cols-2 gap-x-10 gap-y-1 sm:grid-cols-3">
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} className="flex min-h-9 items-center text-dim hover:text-white hover:underline">
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
