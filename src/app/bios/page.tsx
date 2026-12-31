import { BiosManager } from "@/components/bios/BiosManager";
import { Page } from "@/components/ui/Page";
import { requiresBios, SYSTEM_COUNT, systemsWithBios } from "@/config/systems.config";

export const metadata = {
  title: "BIOS files",
  description: "Most machines in RK8 need nothing extra. A few start only with a file from the real console.",
};

export default function BiosPage() {
  const need = systemsWithBios().filter(requiresBios).length;
  return (
    <Page
      title="BIOS files"
      intro={
        <>
          You can skip this page for {SYSTEM_COUNT - need} of the {SYSTEM_COUNT} machines. The other {need} have no free
          replacement for their start-up software, so they need the file from the real console, once.
        </>
      }
    >
      <BiosManager />
    </Page>
  );
}
