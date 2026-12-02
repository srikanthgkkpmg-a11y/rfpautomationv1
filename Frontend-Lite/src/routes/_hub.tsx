import { createFileRoute, redirect } from "@tanstack/react-router";
import { HubShell } from "@/components/vg/Shell";
import { getSessionUser } from "@/lib/auth";

export const Route = createFileRoute("/_hub")({
  beforeLoad: async () => {
    const user = await getSessionUser();
    if (!user) throw redirect({ to: "/login" });
    return { user };
  },
  component: HubShell,
});
