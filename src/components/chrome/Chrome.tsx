"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { AddButton } from "@/components/shelf/AddButton";
import { useGlide } from "@/components/ui/Glide";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import { buttonName, type PadBrand } from "@/lib/input/bindings";
import { startPadNavigation } from "@/lib/input/spatial";
import { FILES_ONLY } from "@/lib/site";
import { Footer } from "./Footer";
import { Search } from "./Search";

const TABS: { href: string; label: string; short: string; icon: IconName; also?: string }[] = [
  { href: "/", label: "My games", short: "My games", icon: "cartridge" },
  { href: "/library", label: "Free games", short: "Free", icon: "gift", also: "/charts" },
  { href: "/controls", label: "Controls", short: "Controls", icon: "pad" },
];

const isHere = (path: string, tab: (typeof TABS)[number]) =>
  tab.href === "/" ? path === "/" : path.startsWith(tab.href) || (!!tab.also && path.startsWith(tab.also));

/** Everything around the page. A running game gets the whole screen instead. */
export function Chrome({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [brand, setBrand] = useState<PadBrand | null>(null);
  useEffect(() => startPadNavigation(setBrand), []);

  if (/^\/(local\/)?play(\/|$)/.test(path)) return <main className="flex-1">{children}</main>;
  return (
    <>
      <a href="#main" className="rk8-btn-primary sr-only left-3 top-3 z-[90] focus:not-sr-only focus:fixed focus:px-4">
        Skip to the page
      </a>
      <Header path={path} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer />
      <TabBar path={path} />
      {brand && <PadHints brand={brand} />}
    </>
  );
}

const ICON = "grid h-11 w-11 place-items-center text-dim hover:text-white";

function Header({ path }: { path: string }) {
  const me = useMe(path);
  const tabs = useGlide<HTMLElement>(TABS.find((t) => isHere(path, t))?.href);
  return (
    <header className="sticky top-0 z-50 bg-bg shadow-[0_3px_0_var(--color-surface-2)]">
      <div className="mx-auto flex h-16 max-w-7xl items-center px-4 md:px-8">
        <Link href="/" className="flex h-11 items-center font-display text-[1.7rem] leading-none" aria-label="RK8, home">
          rk8
        </Link>
        <nav ref={tabs} aria-label="main" className="rk8-glide ml-5 hidden h-full items-stretch md:flex">
          <span aria-hidden className="rk8-glider bottom-0 h-[5px] bg-coin" />
          {TABS.map((t) => {
            const here = isHere(path, t);
            return (
              <Link
                key={t.href} href={t.href} data-nav-tab aria-current={here ? "page" : undefined}
                data-glide-on={here ? "" : undefined}
                className={`flex items-center px-3 font-semibold ${here ? "text-white" : "text-dim hover:text-white"}`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
        {/* on a phone the last icon's drawing, not its press area, ends on the page's line */}
        <div className="ml-auto flex items-center max-md:-mr-2.5">
          <Search />
          <ThemeSwitch className={ICON} />
          {(me?.role === "mod" || me?.role === "admin") && (
            <Link href="/admin" className="hidden h-11 items-center px-2.5 font-semibold text-dim hover:text-white md:flex">
              Moderation
            </Link>
          )}
          {!FILES_ONLY && <Link
            href={me ? "/profile" : "/login"}
            className="flex h-11 min-w-11 items-center justify-center gap-2 px-2.5 font-semibold text-dim hover:text-white"
            aria-label={me ? `Your account, ${me.name}` : "Sign in"}
          >
            <Icon name="user" />
            <span className="hidden max-w-32 truncate lg:block">{me?.name ?? "Sign in"}</span>
          </Link>}
          <AddButton className="ml-2 hidden md:inline-flex" />
        </div>
      </div>
    </header>
  );
}

/** undefined while loading, null when signed out */
function useMe(path: string) {
  const [me, setMe] = useState<{ name: string; role: string } | null>();
  // asked again after every page change, which also catches signing in and out
  useEffect(() => {
    if (FILES_ONLY) return;
    let gone = false;
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => !gone && setMe(d.user ? { name: d.user.name, role: d.user.role } : null))
      .catch(() => !gone && setMe(null));
    return () => {
      gone = true;
    };
  }, [path]);
  return me;
}

/** phones: within reach of a thumb */
function TabBar({ path }: { path: string }) {
  const bar = useGlide<HTMLElement>(TABS.find((t) => isHere(path, t))?.href);
  return (
    <nav
      ref={bar} aria-label="main"
      className="rk8-glide sticky bottom-0 z-50 grid grid-cols-4 bg-surface-2 px-1 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <span aria-hidden className="rk8-glider top-0 h-1 bg-coin" />
      {TABS.map((t) => {
        const here = isHere(path, t);
        return (
          <Link
            key={t.href} href={t.href} aria-current={here ? "page" : undefined} data-glide-on={here ? "" : undefined}
            className={`flex h-16 flex-col items-center justify-center gap-0.5 text-xs ${here ? "text-white" : "text-dim"}`}
          >
            <Icon name={t.icon} />
            {t.short}
          </Link>
        );
      })}
      <div className="grid h-16 place-items-center">
        <AddButton iconOnly className="h-12 w-14 px-0" />
      </div>
    </nav>
  );
}

function PadHints({ brand }: { brand: PadBrand }) {
  const [yes, no] = brand === "nintendo" ? [1, 0] : [0, 1];
  const hints: [string, string][] = [
    [buttonName(yes, brand), "Choose"],
    [buttonName(no, brand), "Back"],
    [`${buttonName(4, brand)} ${buttonName(5, brand)}`, "Switch page"],
  ];
  return (
    <div className="sticky bottom-0 z-40 hidden justify-end gap-6 bg-surface-2 px-8 py-2.5 font-semibold md:flex">
      {hints.map(([button, does]) => (
        <span key={does} className="flex items-center gap-2">
          <kbd className="grid h-7 min-w-7 place-items-center rounded-full bg-white px-2 font-sans text-sm font-bold text-ink">{button}</kbd>
          {does}
        </span>
      ))}
    </div>
  );
}
