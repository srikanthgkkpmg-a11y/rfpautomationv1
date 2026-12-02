import { useState, useRef } from "react";
import * as Icons from "lucide-react";
import { agents } from "@/studio/mock/agents";
import type { AgentState, ResearchBrief, RequirementsPacket, VGPricingOutput } from "@/studio/lib/workflow-types";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/studio/components/ui/sheet";
import { ResearchOutputPanel } from "@/studio/components/workflow/ResearchOutputPanel";
import { RequirementsChecklistView } from "@/studio/components/workflow/RequirementsChecklistView";
import { PricingReviewPanel } from "@/studio/components/workflow/PricingReviewPanel";
import { DraftReviewPanel } from "@/studio/components/workflow/DraftReviewPanel";

const COLUMN_LABEL: Record<string, string> = {
  working: "In Progress",
  collaboration: "Revising with Feedback",
  "human-review": "Awaiting Review",
  done: "Completed",
  bench: "Idle",
};

const COLUMN_COLOR: Record<string, string> = {
  working: "text-primary",
  collaboration: "text-violet-400",
  "human-review": "text-accent",
  done: "text-success",
  bench: "text-muted-foreground",
};

export function AgentOutputDrawer({
  agentId,
  rfpId,
  states,
  onClose,
}: {
  agentId: string | null;
  rfpId: string;
  states: Record<string, AgentState>;
  onClose: () => void;
}) {
  const [drawerWidth, setDrawerWidth] = useState(() => Math.round(window.innerWidth * 0.5));
  const isResizing = useRef(false);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    const onMove = (ev: MouseEvent) => {
      if (!isResizing.current) return;
      const newW = window.innerWidth - ev.clientX;
      setDrawerWidth(Math.max(320, Math.min(Math.round(window.innerWidth * 0.9), newW)));
    };
    const onUp = () => {
      isResizing.current = false;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const agentDef = agentId ? agents.find((a) => a.id === agentId) : null;
  const state = agentId ? states[agentId] : null;
  const Icon = agentDef ? ((Icons as any)[agentDef.icon] ?? Icons.Bot) : Icons.Bot;

  // Parse interruptPayload for structured display
  let parsedOutput: Record<string, unknown> | null = null;
  try {
    if (state?.interruptPayload) parsedOutput = JSON.parse(state.interruptPayload);
  } catch { /* not JSON */ }

  const showApprovedDetails = Boolean(parsedOutput);
  const detailTitle =
    state?.column === "done"
      ? "Approved Output"
      : state?.column === "human-review"
        ? "Review Output"
        : "Agent Output";

  return (
    <Sheet open={!!agentId} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="right" className="w-full max-w-none flex flex-col gap-0 p-0" style={{ maxWidth: drawerWidth, minWidth: 320 }}>
        <div
          className="absolute left-0 top-0 bottom-0 w-3 cursor-ew-resize hover:bg-primary/10 transition-colors z-10"
          onMouseDown={startResize}
        />
        <SheetHeader className="px-6 pt-6 pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className={`h-9 w-9 rounded-sm flex-shrink-0 flex items-center justify-center ${
              state?.column === "done" ? "bg-success/10 text-success" :
              state?.column === "human-review" ? "bg-accent/15 text-accent" :
              state?.column === "collaboration" ? "bg-violet-500/15 text-violet-400" :
              "bg-primary/10 text-primary"
            }`}>
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <SheetTitle className="text-sm font-semibold leading-tight">
                {agentDef?.name ?? "Agent"}
              </SheetTitle>
              <SheetDescription className="text-[11px] mt-0.5">
                {agentDef?.role}
              </SheetDescription>
            </div>
          </div>

          {state && (
            <div className="flex items-center gap-2 mt-3">
              <span className={`text-[11px] font-medium ${COLUMN_COLOR[state.column] ?? "text-muted-foreground"}`}>
                {COLUMN_LABEL[state.column] ?? state.column}
              </span>
              {state.progress > 0 && state.column !== "done" && (
                <>
                  <span className="text-muted-foreground/40">·</span>
                  <span className="text-[11px] text-muted-foreground">{state.progress}%</span>
                </>
              )}
            </div>
          )}
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {state?.task && !(agentId === "draft" && showApprovedDetails) && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1.5">
                Current Task
              </div>
              <div className="rounded-md border border-border/80 bg-gradient-to-b from-card to-secondary/20 px-3.5 py-3">
                <p className="text-sm text-foreground leading-relaxed">{state.task}</p>
              </div>
            </div>
          )}

          {state?.outputSummary && !showApprovedDetails ? (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1.5">
                Output Summary
              </div>
              <div className="rounded-md border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card px-4 py-3.5">
                <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                  {state.outputSummary}
                </p>
              </div>
            </div>
          ) : state?.column !== "bench" && !showApprovedDetails ? (
            <div className="rounded-sm border border-dashed border-border px-3 py-6 text-center text-[11px] text-muted-foreground/60 italic">
              Output summary will appear once the agent completes its current step.
            </div>
          ) : null}

          {showApprovedDetails && agentId !== "draft" && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1.5">
                {detailTitle}
              </div>
            </div>
          )}

          {parsedOutput && agentId === "research" && (
            <ResearchOutputPanel data={parsedOutput as ResearchBrief} />
          )}

          {parsedOutput && agentId === "requirements" && (
            <RequirementsChecklistView data={parsedOutput as RequirementsPacket} />
          )}

          {parsedOutput && agentId === "pricing" && (
            <PricingReviewPanel
              data={parsedOutput as VGPricingOutput}
              panelResetKey={`${rfpId}-${state?.column ?? "view"}`}
            />
          )}

          {parsedOutput && agentId === "draft" && (
            <DraftReviewPanel
              data={parsedOutput as Record<string, unknown>}
              title="RFP Response Draft"
            />
          )}

        </div>
      </SheetContent>
    </Sheet>
  );
}
