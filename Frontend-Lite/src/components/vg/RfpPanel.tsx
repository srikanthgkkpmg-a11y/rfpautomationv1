import { useNavigate } from "@tanstack/react-router";
import { InfoTip } from "./Explain";
import { Button } from "@/components/ui";
import { findSponsorRfp, useHub } from "./store";
import { agents } from "@/studio/mock/agents";
import { useWorkflowWebSocket } from "@/studio/hooks/useWorkflowWebSocket";
import { KANBAN_COLUMN_LABELS } from "@/studio/lib/auditTrailUtils";
import type { ColumnKey, Rfp } from "@/studio/lib/workflow-types";

/** Without `clientName` (RFP Studio Hub) shows the run picked in the top-bar dropdown; with it (Client 360) only that sponsor's run. */
export function RfpPanel({ clientName }: { clientName?: string }) {
  const { rfps, rfpsFailed, selectedRfp } = useHub();
  const navigate = useNavigate();
  const openRun = (id: string) => navigate({ to: "/studio/rfp/$id", params: { id } });

  if (rfps === null) return <div className="card"><span className="small muted">Loading RFP runs from the RFP Orchestrator…</span></div>;

  if (clientName) {
    const own = findSponsorRfp(rfps, clientName);
    if (own) return <LiveRfpPanel key={own.id} rfp={own} onOpen={() => openRun(own.id)} />;
    return <div className="card"><h2 className="h-section">No active RFP</h2><p className="small muted">{clientName} has no proposal in flight.</p></div>;
  }

  if (!selectedRfp) {
    return (
      <div className="card">
        <h2 className="h-section">No RFP runs</h2>
        <p className="small muted">{rfpsFailed ? "Could not reach the RFP Orchestrator. Retrying every 15 seconds." : "The RFP Orchestrator has no runs yet. Start one from RFP Studio."}</p>
      </div>
    );
  }
  return <LiveRfpPanel key={selectedRfp.id} rfp={selectedRfp} onOpen={() => openRun(selectedRfp.id)} />;
}

type StepStatus = "completed" | "active" | "review" | "revising" | "upcoming";

const COLUMN_STATUS: Record<ColumnKey, StepStatus> = {
  bench: "upcoming",
  working: "active",
  collaboration: "revising",
  "human-review": "review",
  done: "completed",
};

function LiveRfpPanel({ rfp, onOpen }: { rfp: Rfp; onOpen: () => void }) {
  const { states } = useWorkflowWebSocket(rfp.id);

  const raw = agents.map((a) => {
    const s = states[a.id];
    const column = s?.column ?? "bench";
    const caption = column === "working" && s?.progress ? `${KANBAN_COLUMN_LABELS.working} · ${Math.round(s.progress)}%` : KANBAN_COLUMN_LABELS[column];
    return { id: a.id, label: a.name, status: COLUMN_STATUS[column], caption };
  });
  // Stages run in order, so any stage before one that has started is finished even if the
  // orchestrator still reports it on the bench (e.g. Research after a run is reloaded).
  const furthest = raw.reduce((max, s, i) => (s.status !== "upcoming" ? i : max), -1);
  const steps = raw.map((s, i) => (i < furthest && s.status === "upcoming" ? { ...s, status: "completed" as const, caption: KANBAN_COLUMN_LABELS.done } : s));

  const allDone = steps.every((s) => s.status === "completed");
  const currentIdx = allDone ? steps.length - 1 : steps.findIndex((s) => s.status !== "completed");
  const awaiting = steps.filter((s) => s.status === "review").length;
  const due = new Date(rfp.dueAt).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });

  return (
    <div className="card">
      <div className="row between">
        <div className="stack" style={{ gap: "var(--spacing-size-1)" }}>
          <h2 className="h-section">{rfp.name}</h2>
          <span className="small muted">{rfp.client} · {rfp.type === "rebid" ? "Rebid" : "Prospect"} · Due {due}{rfp.value ? ` · ${rfp.value}` : ""}</span>
        </div>
        <span className="row">
          {awaiting > 0 && <span className="chip amber">{awaiting} in {KANBAN_COLUMN_LABELS["human-review"]}</span>}
          <span className={`chip ${allDone ? "emerald" : "amber"}`}>{allDone ? "Complete" : `Stage ${currentIdx + 1} of ${steps.length}`}</span>
          <InfoTip what="Live progress of the RFP agent workflow." calc="The same four agents and Bench → Working → Human-Agent Collaboration → Human Review → Completed states shown on the RFP Studio board. Updates in real time from the RFP Orchestrator." />
        </span>
      </div>
      <ol className="ui-progress-steps rfp-live-steps">
        {steps.map((step, i) => (
          <li key={step.id} className={step.status}>
            <button type="button" aria-current={i === currentIdx ? "step" : undefined} onClick={onOpen} title="Open this run in RFP Studio">
              <span className="ui-step-number">{step.status === "completed" ? "✓" : i + 1}</span>
              <span>{step.label}</span>
              <span className="tiny rfp-step-caption">{step.caption}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Button variant="primary" size="small" label="Open Full RFP Studio ↗" onClick={onOpen} />
      </div>
    </div>
  );
}
