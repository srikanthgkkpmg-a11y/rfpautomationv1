import { useState, useEffect } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, ChevronDown, ChevronUp, FileOutput, FileText, Presentation } from "lucide-react";
import { Badge } from "@/studio/components/ui/badge";
import { Button } from "@/studio/components/ui/button";
import type { Rfp } from "@/studio/lib/workflow-types";
import { fetchRfp } from "@/studio/lib/api";
import { agents } from "@/studio/mock/agents";
import { useWorkflowWebSocket } from "@/studio/hooks/useWorkflowWebSocket";
import { KanbanBoard } from "@/studio/components/workflow/KanbanBoard";
import { AuditTrailPanel } from "@/studio/components/workflow/AuditTrailPanel";
import { HitlDrawer } from "@/studio/components/workflow/HitlDrawer";
import { AgentOutputDrawer } from "@/studio/components/workflow/AgentOutputDrawer";
import { SourceDocumentDrawer } from "@/studio/components/workflow/SourceDocumentDrawer";
import { ResponseDraftDrawer } from "@/studio/components/workflow/ResponseDraftDrawer";
import { ExecutiveSlideDrawer } from "@/studio/components/workflow/ExecutiveSlideDrawer";
import { DOC_ACTION_BTN } from "@/studio/lib/docActionButtonStyles";

export default function RfpWorkflow() {
  const { id } = useParams({ from: "/studio/rfp/$id" });
  const [rfp, setRfp] = useState<Rfp | null>(null);
  useEffect(() => {
    if (id) fetchRfp(id).then(setRfp).catch(() => {});
  }, [id]);
  const { states, audit, pendingHitl, connected, approveHitl, rejectHitl } = useWorkflowWebSocket(id ?? "");
  const [auditCollapsed, setAuditCollapsed] = useState(false);
  const [drawer, setDrawer] = useState<string | null>(null);
  const [detailsDrawer, setDetailsDrawer] = useState<string | null>(null);
  const [sourceDocOpen, setSourceDocOpen] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const [executiveOpen, setExecutiveOpen] = useState(false);

  const daysOut = rfp ? Math.ceil((new Date(rfp.dueAt).getTime() - Date.now()) / 86400000) : 0;
  const pendingCount = Object.values(pendingHitl).filter(Boolean).length;
  const allAgentsDone = Object.values(states).every((s) => (s as { column: string }).column === "done");
  const hasPendingHitl = Object.values(pendingHitl).some(Boolean);
  const workflowCompleted = rfp != null && (rfp.progress >= 100 || (allAgentsDone && !hasPendingHitl));

  if (!rfp) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header strip */}
      <header className="border-b border-border bg-card">
        <div className="max-w-[1480px] mx-auto px-6 py-4">
          <Link to="/studio" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-3">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to queue
          </Link>
          <div className="flex items-start gap-6">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <Badge
                  variant="outline"
                  className={
                    rfp.type === "prospect"
                      ? "border-primary/30 text-primary bg-primary/5 rounded-sm font-normal text-[10px] uppercase tracking-wider"
                      : "border-muted-foreground/30 text-muted-foreground bg-muted/40 rounded-sm font-normal text-[10px] uppercase tracking-wider"
                  }
                >
                  {rfp.type}
                </Badge>
                <span className="text-xs text-muted-foreground">{rfp.client}</span>
              </div>
              <h1 className="font-serif text-2xl font-semibold tracking-tight">{rfp.name}</h1>
              <div className="flex items-center gap-3 mt-2.5 text-xs text-muted-foreground">
                <span className="tabular">
                  <span className="text-muted-foreground/75">Due </span>
                  <span className="text-foreground/85 font-medium">
                    {new Date(rfp.dueAt).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}
                  </span>
                  <span className={`ml-1 ${daysOut < 0 ? "text-amber-700/90" : "text-muted-foreground/70"}`}>
                    ({daysOut < 0 ? `${Math.abs(daysOut)}d overdue` : `${daysOut}d left`})
                  </span>
                </span>
                <span className="h-3.5 w-px shrink-0 bg-border/80" aria-hidden />
                <span className="tabular">
                  <span className="text-muted-foreground/75">Received </span>
                  <span className="text-foreground/85 font-medium">
                    {new Date(rfp.submittedAt).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}
                  </span>
                </span>
              </div>
            </div>

            {/* Top-right: Download + HITL review pills */}
            <div className="flex items-center gap-2.5 flex-wrap flex-shrink-0">
              <Button
                size="sm"
                variant="soft"
                onClick={() => setSourceDocOpen(true)}
                className={DOC_ACTION_BTN}
              >
                <FileText className="h-3.5 w-3.5" />
                View Source RFP
              </Button>
              {workflowCompleted && (
                <>
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => setDraftOpen(true)}
                    className={DOC_ACTION_BTN}
                  >
                    <FileOutput className="h-3.5 w-3.5" />
                    View Response Draft
                  </Button>
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => setExecutiveOpen(true)}
                    className={DOC_ACTION_BTN}
                  >
                    <Presentation className="h-3.5 w-3.5" />
                    Executive Slide Deck
                  </Button>
                </>
              )}
              {Object.entries(pendingHitl)
                .filter(([agentId, pending]) => pending && states[agentId]?.column === "human-review")
                .map(([agentId]) => {
                  const agent = agents.find((a) => a.id === agentId);
                  return (
                    <button
                      key={agentId}
                      onClick={() => setDrawer(agentId)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-sm text-xs border border-accent bg-accent/10 text-accent-foreground animate-pulse"
                    >
                      <span>{agent?.name?.replace(" Agent", "") ?? agentId}</span>
                      <span className="text-[10px] uppercase tracking-wider text-accent font-medium">Pending</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      </header>

      {/* Body: Kanban + Audit */}
      <div className="flex-1 max-w-[1480px] mx-auto w-full px-6 py-5 flex flex-col gap-4 min-h-0">
        <section className="flex-1 min-h-0">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-serif text-lg font-semibold">Agent Orchestration</h2>
              <p className="text-xs text-muted-foreground">
                Four agents · HITL checkpoint after every stage · {pendingCount > 0 ? `${pendingCount} awaiting review` : "No pending reviews"}
              </p>
            </div>
          </div>
          <KanbanBoard
            states={states}
            onCardClick={(agentId) => {
              const isAwaitingReview = pendingHitl[agentId] && states[agentId]?.column === "human-review";
              if (isAwaitingReview) setDrawer(agentId);
              else setDetailsDrawer(agentId);
            }}
          />
        </section>

        <section className={`card-surface rounded-sm ${auditCollapsed ? "" : "flex-shrink-0"}`}>
          <div className="w-full flex items-center px-4 py-2.5 border-b border-border">
            <button
              onClick={() => setAuditCollapsed((c) => !c)}
              className="flex items-center gap-3 hover:text-foreground text-left transition-colors"
            >
              <h3 className="font-serif text-sm font-semibold">Agent Audit Trail</h3>
              <span className="text-xs text-muted-foreground">
                {audit.length} event{audit.length === 1 ? "" : "s"} · chronological log with filters
              </span>
              {auditCollapsed ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
            </button>
          </div>
          {!auditCollapsed && <AuditTrailPanel entries={audit} />}
        </section>
      </div>

      <HitlDrawer
        agentId={drawer}
        rfpId={id ?? ""}
        states={states}
        onClose={() => setDrawer(null)}
        onApprove={(notes, overrides) => { if (drawer) approveHitl(drawer, notes, overrides); setDrawer(null); }}
        onReject={(notes) => { if (drawer) rejectHitl(drawer, notes); setDrawer(null); }}
      />
      <AgentOutputDrawer
        agentId={detailsDrawer}
        rfpId={id ?? ""}
        states={states}
        onClose={() => setDetailsDrawer(null)}
      />
      <SourceDocumentDrawer
        rfpId={id ?? ""}
        open={sourceDocOpen}
        onClose={() => setSourceDocOpen(false)}
      />
      <ResponseDraftDrawer
        rfpId={id ?? ""}
        open={draftOpen}
        onClose={() => setDraftOpen(false)}
      />
      <ExecutiveSlideDrawer
        rfpId={id ?? ""}
        open={executiveOpen}
        onClose={() => setExecutiveOpen(false)}
      />
    </div>
  );
}