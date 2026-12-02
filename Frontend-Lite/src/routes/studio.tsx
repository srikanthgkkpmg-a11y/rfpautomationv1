import { useEffect, useState } from "react";
import { ClientOnly, Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { getSessionUser } from "@/lib/auth";
import { Toaster as Sonner } from "@/studio/components/ui/sonner";
import { Toaster } from "@/studio/components/ui/toaster";
import { TooltipProvider } from "@/studio/components/ui/tooltip";
import studioCss from "@/studio/studio.css?url";

// Tailwind's base layer is global, so the stylesheet is attached only while the
// studio is mounted and removed on exit to keep it from leaking into the hub.
function useStudioStylesheet() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = studioCss;
    link.onload = link.onerror = () => setReady(true);
    document.head.appendChild(link);
    return () => link.remove();
  }, []);
  return ready;
}

function StudioShell() {
  const ready = useStudioStylesheet();
  if (!ready) return null;
  return (
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Outlet />
    </TooltipProvider>
  );
}

// Full RFP Studio (ported from Frontend-Lite-2). Not linked from the hub nav;
// reached via "Open Full RFP Studio" on the RFP Studio Hub panel.
function StudioLayout() {
  return (
    <ClientOnly fallback={null}>
      <StudioShell />
    </ClientOnly>
  );
}

export const Route = createFileRoute("/studio")({
  beforeLoad: async () => {
    if (!(await getSessionUser())) throw redirect({ to: "/login" });
  },
  head: () => ({ meta: [{ title: "RFP Orchestrator | Vanguard Workplace Solutions" }] }),
  component: StudioLayout,
});
