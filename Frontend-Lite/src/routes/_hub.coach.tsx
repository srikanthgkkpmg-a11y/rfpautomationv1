import { createFileRoute } from "@tanstack/react-router";
import { Coach } from "@/components/vg/Coach";

export const Route = createFileRoute("/_hub/coach")({
  head: () => ({
    meta: [
      { title: "AI Sales Coach | Vanguard Workplace Solutions" },
      { name: "description", content: "Personalized coaching, organizational objectives and custom rep goals." },
      { property: "og:title", content: "AI Sales Coach | Vanguard Workplace Solutions" },
      { property: "og:description", content: "Personalized coaching, organizational objectives and custom rep goals." },
    ],
  }),
  component: Coach,
});
