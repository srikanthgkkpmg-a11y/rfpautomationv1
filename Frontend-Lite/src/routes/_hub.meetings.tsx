import { createFileRoute } from "@tanstack/react-router";
import { Meetings } from "@/components/vg/Meetings";

export const Route = createFileRoute("/_hub/meetings")({
  head: () => ({
    meta: [
      { title: "Meetings | Vanguard Workplace Solutions" },
      { name: "description", content: "AI meeting prep briefs, live notes and one-click Dynamics 365 follow-ups." },
      { property: "og:title", content: "Meetings | Vanguard Workplace Solutions" },
      { property: "og:description", content: "AI meeting prep briefs, live notes and one-click Dynamics 365 follow-ups." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Meetings,
});
