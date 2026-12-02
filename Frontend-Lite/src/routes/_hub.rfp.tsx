import { createFileRoute } from "@tanstack/react-router";
import { RfpPanel } from "@/components/vg/RfpPanel";
import { ValueNote } from "@/components/vg/Explain";

function RfpView() {
  return (
    <>
      <h1 className="h-display">RFP Studio Hub</h1>
      <ValueNote title="Stage tracker">See exactly where each proposal stands and what is next, so deadlines with the consultant never slip.</ValueNote>
      <RfpPanel />
    </>
  );
}

export const Route = createFileRoute("/_hub/rfp")({
  head: () => ({
    meta: [
      { title: "RFP Studio Hub | Vanguard Workplace Solutions" },
      { name: "description", content: "Track active institutional RFPs and review AI-drafted, cited proposal responses." },
      { property: "og:title", content: "RFP Studio Hub | Vanguard Workplace Solutions" },
      { property: "og:description", content: "Track active institutional RFPs and review AI-drafted, cited proposal responses." },
    ],
  }),
  component: RfpView,
});
