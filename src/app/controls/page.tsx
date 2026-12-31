import type { Metadata } from "next";
import { KeyEditor } from "@/components/pad/KeyEditor";
import { Page } from "@/components/ui/Page";

export const metadata: Metadata = {
  title: "Controls",
  description: "Choose which key is which button, for every machine and up to four players.",
};

export default function ControlsPage() {
  return (
    <Page
      title="Controls"
      intro="Pick a machine, press a key cap, then press the key you want. Controllers work as soon as you plug them in."
    >
      <KeyEditor />
    </Page>
  );
}
