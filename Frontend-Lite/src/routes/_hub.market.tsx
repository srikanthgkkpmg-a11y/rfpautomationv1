import { createFileRoute } from "@tanstack/react-router";
import { Market } from "@/components/vg/Market";

export const Route = createFileRoute("/_hub/market")({
  head: () => ({
    meta: [
      { title: "Market Intelligence | Vanguard Workplace Solutions" },
      { name: "description", content: "Competitor moves, retirement industry news and economic trends mapped to your book." },
      { property: "og:title", content: "Market Intelligence | Vanguard Workplace Solutions" },
      { property: "og:description", content: "Competitor moves, retirement industry news and economic trends mapped to your book." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Market,
});
