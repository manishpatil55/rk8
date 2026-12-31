import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/ui/Page";

export const metadata: Metadata = {
  title: "Legal notice",
  description: "What RK8 is, where its free games come from, and what happens to your files.",
};

const LINK = "cmd-link text-coin";

export default function LegalPage() {
  return (
    <Page title="Legal notice" intro="RK8 is a non-commercial fan project. This is what it is and what it isn't.">
      <article className="mt-10 flex max-w-[68ch] flex-col gap-10 leading-relaxed">
        <Section title="Your files stay with you">
          <p>
            Games, BIOS files and saves you add are kept in this browser. They are not uploaded, and nobody else can see
            them. Only add files you have the right to use.
          </p>
        </Section>
        <Section title="The free games">
          <p>
            They are homebrew, shareware and other games their makers let people share. Each one&apos;s page names its
            terms. If a game of yours shouldn&apos;t be here, the{" "}
            <Link href="/contact" className={LINK}>contact page</Link> says how to have it taken down.
          </p>
        </Section>
        <Section title="No BIOS files">
          <p>
            RK8 comes with no console BIOS or firmware. Where a machine needs one, you add your own under{" "}
            <Link href="/bios" className={LINK}>BIOS files</Link>.
          </p>
        </Section>
        <Section title="The emulators">
          <p>
            RK8 runs <a href="https://github.com/EmulatorJS/EmulatorJS" className={LINK}>EmulatorJS</a> with cores from the{" "}
            <a href="https://github.com/libretro" className={LINK}>libretro</a> projects,{" "}
            <a href="https://github.com/ruffle-rs/ruffle" className={LINK}>Ruffle</a> and{" "}
            <a href="https://github.com/caiiiycuk/js-dos" className={LINK}>js-dos</a>. Each belongs to its authors and keeps
            its own licence. Some of the cores may not be used commercially, and RK8 isn&apos;t.
          </p>
        </Section>
        <Section title="Trademarks">
          <p>
            Console names, game titles and company names belong to their owners and are only used to say what is what. RK8 is
            not affiliated with, endorsed by or sponsored by any of them.
          </p>
        </Section>
        <Section title="No warranty">
          <p>RK8 is provided as is. How well a game runs depends on the machine, the browser and the device.</p>
        </Section>
      </article>
    </Page>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="flex flex-col gap-3">
    <h2 className="text-2xl">{title}</h2>
    {children}
  </section>
);
