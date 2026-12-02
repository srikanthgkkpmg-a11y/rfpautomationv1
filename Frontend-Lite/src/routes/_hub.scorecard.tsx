import { createFileRoute } from "@tanstack/react-router";
import { Scorecard } from "@/components/vg/Scorecard";
import { getScorecard } from "@/lib/scorecard";

export const Route = createFileRoute("/_hub/scorecard")({
  head: () => ({
    meta: [
      { title: "Territory Scorecard | Vanguard Workplace Solutions" },
      { name: "description", content: "Institutional sales KPIs: book AUM, flows, retention, NBA completion and CRM hygiene." },
      { property: "og:title", content: "Territory Scorecard | Vanguard Workplace Solutions" },
      { property: "og:description", content: "Institutional sales KPIs: book AUM, flows, retention, NBA completion and CRM hygiene." },
    ],
  }),
  loader: () => getScorecard(),
  component: Scorecard,
});
