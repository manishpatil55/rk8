import type { Metadata } from "next";
import { Page } from "@/components/ui/Page";
import { REPO } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "How to report a broken game, or ask for one to be taken down.",
};

export default function ContactPage() {
  return (
    <Page title="Contact" intro="RK8 is one person's hobby project. Messages go through its page on GitHub.">
      <article className="mt-10 flex max-w-[68ch] flex-col gap-10 leading-relaxed">
        <section className="flex flex-col gap-3">
          <h2 className="text-2xl">Something is broken</h2>
          <p>Say which game or page it is, and which browser and device you used.</p>
          <p className="mt-2">
            <a href={`${REPO}/issues`} className="rk8-btn-primary">Report it on GitHub</a>
          </p>
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="text-2xl">A game of yours is here and shouldn&apos;t be</h2>
          <p>
            Every free game is here because its maker lets people share it. If that is wrong for yours, open a report on
            GitHub with the game&apos;s name and where you published it, and it will be taken down. What you write there is
            public, so leave out private details.
          </p>
        </section>
      </article>
    </Page>
  );
}
