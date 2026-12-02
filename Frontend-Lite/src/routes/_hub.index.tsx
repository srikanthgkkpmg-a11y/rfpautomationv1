import { createFileRoute } from "@tanstack/react-router";
import { Client360 } from "@/components/vg/Client360";

export const Route = createFileRoute("/_hub/")({
  head: () => ({
    meta: [
      { title: "Client 360° Workspace | Vanguard Workplace Solutions" },
      { name: "description", content: "Real-time plan sponsor intelligence, call notes, next best actions and Dynamics 365 sync." },
      { property: "og:title", content: "Client 360° Workspace | Vanguard Workplace Solutions" },
      { property: "og:description", content: "Real-time plan sponsor intelligence, call notes, next best actions and Dynamics 365 sync." },
    ],
  }),
  component: Client360,
});
