import { createFileRoute } from "@tanstack/react-router";
import { Opportunities } from "@/components/vg/Opportunities";

export const Route = createFileRoute("/_hub/opportunities")({
  head: () => ({
    meta: [
      { title: "Predictive Opportunity Engine | Vanguard Workplace Solutions" },
      { name: "description", content: "AI-scored institutional prospects from Form 5500, M&A and marketing signals." },
      { property: "og:title", content: "Predictive Opportunity Engine | Vanguard Workplace Solutions" },
      { property: "og:description", content: "AI-scored institutional prospects from Form 5500, M&A and marketing signals." },
    ],
  }),
  component: Opportunities,
});
