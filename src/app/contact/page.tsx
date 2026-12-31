import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/ui/Page";

export const metadata: Metadata = {
  title: "Contact",
  description: "How to reach RK8 — copyright notices, abuse reports, and general inquiries.",
};

export default function ContactPage() {
  return (
    <Page
      title="Contact"
      intro={
        <>
          RK8 is a small non-commercial fan project. The fastest way to resolve
          most issues is the right channel below.
        </>
      }
    >

      <article className="mt-10 flex max-w-[68ch] flex-col gap-10 leading-relaxed">
        <Section title="Copyright takedowns">
          <p>
            Copyright owners and their agents should use the{" "}
            <Link href="/dmca" className="cmd-link text-coin">
              DMCA process
            </Link>
            . You can file a complete notice from the report button on any game
            page without creating an account, or contact our designated agent
            directly using the details on the DMCA page.
          </p>
        </Section>

        <Section title="Reporting a specific game">
          <p>
            For a broken game, incorrect information, or anything else about a
            particular listing, use the{" "}
            <span className="font-semibold">report</span> button on that game&rsquo;s
            page. It routes straight to the moderation queue.
          </p>
        </Section>

        {/* clearly-marked operator placeholder — fill before going live */}
        <section className="rk8-panel p-5 md:p-6">
          <p className="mb-3 font-semibold text-coin">Fill in before this site goes public: contact details</p>
          <div>
            <p className="text-dim">
              General inquiries: [hello@your-domain.example]
              <br />
              Copyright / DMCA: [dmca@your-domain.example]
              <br />
              Abuse / safety: [abuse@your-domain.example]
            </p>
          </div>
        </section>

        <Section title="A note on response times">
          <p>
            This is a volunteer-run project, so general replies may take time.
            Copyright notices are prioritized: a complete DMCA notice results in
            removal of the listing within 72 hours at the latest.
          </p>
        </Section>
      </article>
    </Page>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-2xl">{title}</h2>
      {children}
    </section>
  );
}
