import * as Icons from "lucide-react";
import type { AgentDef, AgentState } from "@/studio/lib/workflow-types";
import { useEffect, useRef, useState } from "react";

// Per-agent phase messages shown while an agent is working
const PHASE_MESSAGES: Record<string, string[]> = {
  research: [
    "Querying Form 5500 filings…",
    "Scanning recent news & market signals…",
    "Reviewing win/loss history…",
    "Classifying deal type & complexity…",
    "Building win themes from research…",
    "Generating citations & quality signals…",
  ],
  requirements: [
    "Parsing RFP document sections…",
    "Classifying functional requirements…",
    "Identifying commercial expectations…",
    "Extracting timeline & milestone items…",
    "Mapping scope-of-work deliverables…",
    "Flagging bespoke requirements…",
  ],
  pricing: [
    "Reading research & requirements…",
    "Modelling per-participant rates…",
    "Estimating hours per team level…",
    "Calculating contingency scenarios…",
    "Building line-item cost breakdown…",
    "Finalising client-facing quote…",
  ],
  draft: [
    "Reading research & pricing context…",
    "Drafting executive summary…",
    "Writing firm overview & technology sections…",
    "Composing service model & compliance sections…",
    "Running tone & coverage validation…",
    "Merging validation revisions into final draft…",
  ],
};

const PHASE_INTERVAL_MS = 5_000;

export function AgentCard({
  agent,
  state,
  partnerName,
  showConvergence,
  onClick,
}: {
  agent: AgentDef;
  state: AgentState;
  partnerName?: string;
  showConvergence?: boolean;
  onClick: () => void;
}) {
  const Icon = (Icons as any)[agent.icon] ?? Icons.Bot;
  // Track when THIS agent *locally* entered working/collaboration so the timer
  // starts at 0:00:00 and never resets due to backend progress-tick startedAt updates.
  const workingStartRef = useRef<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [phaseIdx, setPhaseIdx] = useState(0);

  useEffect(() => {
    const active = state.column === "working" || state.column === "collaboration";
    if (active) {
      // Seed from server run start when available (survives page refresh).
      if (state.startedAt > 0) {
        workingStartRef.current = state.startedAt;
      } else if (workingStartRef.current === null) {
        workingStartRef.current = Date.now();
      }
    } else {
      workingStartRef.current = null;
      setElapsed(0);
    }
  }, [state.column, state.startedAt]);

  useEffect(() => {
    if (state.column !== "working" && state.column !== "collaboration") return;
    const origin =
      state.startedAt > 0
        ? state.startedAt
        : workingStartRef.current ?? Date.now();
    const tick = () => setElapsed(Math.max(0, Date.now() - origin));
    tick();
    const i = setInterval(tick, 1000);
    return () => clearInterval(i);
  }, [state.column, state.startedAt]);

  // Rotate through meaningful phase messages while working
  useEffect(() => {
    if (state.column !== "working" && state.column !== "collaboration") {
      setPhaseIdx(0);
      return;
    }
    const messages = PHASE_MESSAGES[agent.id] ?? [];
    if (messages.length === 0) return;
    const i = setInterval(() => {
      setPhaseIdx((p) => (p + 1) % messages.length);
    }, PHASE_INTERVAL_MS);
    return () => clearInterval(i);
  }, [agent.id, state.column]);

  const showProgress = state.column === "working" || state.column === "collaboration";
  const awaitingHuman = state.column === "human-review";
  const isCollab = state.column === "collaboration";
  const done = state.column === "done";
  const isBench = state.column === "bench";
  const reviewPreview = awaitingHuman ? state.outputSummary?.trim() ?? "" : "";
  const isInteractive = !isBench;

  // Active phase message (beats elapsed timer while working)
  const phaseMessages = PHASE_MESSAGES[agent.id] ?? [];
  const activePhaseMsg = showProgress && phaseMessages.length > 0
    ? phaseMessages[phaseIdx % phaseMessages.length]
    : null;

  // Progress bar pct: prefer live backend progress; otherwise estimate from run start.
  // Use startedAt from the server so refresh mid-run doesn't reset the bar.
  const runOriginMs =
    state.startedAt > 0
      ? state.startedAt
      : workingStartRef.current ?? Date.now();
  const elapsedMs = Math.max(0, Date.now() - runOriginMs);
  const estimatedPct = Math.min(85, Math.floor(elapsedMs / 1500));
  const rawPct =
    state.progress > 0
      ? Math.max(state.progress, estimatedPct)
      : estimatedPct;
  // Collaboration = revising — never show 100% until human review or done.
  const displayPct = isCollab ? Math.min(rawPct, 90) : rawPct;

  return (
    <div
      onClick={isInteractive ? onClick : undefined}
      className={`group rounded-sm bg-card border px-2.5 py-2 animate-fade-in transition-all ${
        awaitingHuman ? "border-accent shadow-[0_0_0_1px_hsl(var(--accent)/0.3)]" :
        isCollab ? "border-violet-400 shadow-[0_0_0_1px_rgba(139,92,246,0.3)]" :
        done ? "border-border opacity-70" :
        "border-border hover:border-foreground/30"
      } ${isInteractive ? "cursor-pointer" : ""} ${
        awaitingHuman ? "hover:shadow-[0_0_0_2px_hsl(var(--accent)/0.4)]" :
        isCollab ? "hover:shadow-[0_0_0_2px_rgba(139,92,246,0.4)]" :
        isInteractive ? "hover:shadow-[0_0_0_1px_hsl(var(--foreground)/0.2)]" : ""
      }`}
    >
      <div className="flex items-start gap-2">
        <div className={`h-7 w-7 rounded-sm flex-shrink-0 flex items-center justify-center ${
          done ? "bg-success/10 text-success" :
          awaitingHuman ? "bg-accent/15 text-accent" :
          isCollab ? "bg-violet-500/15 text-violet-400" :
          isBench ? "bg-muted text-muted-foreground" :
          "bg-primary/10 text-primary"
        }`}>
          <Icon className="h-3.5 w-3.5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium leading-tight truncate">{agent.name.replace(" Agent", "")}</div>
          <div className="text-[10px] text-muted-foreground leading-tight mt-0.5 line-clamp-2">
            {activePhaseMsg ?? state.task}
          </div>
        </div>
        <div className={`h-1.5 w-1.5 rounded-full mt-1 flex-shrink-0 ${
          done ? "bg-success" :
          awaitingHuman ? "bg-accent animate-pulse" :
          isCollab ? "bg-violet-400 animate-pulse" :
          isBench ? "bg-muted-foreground/40" :
          "bg-primary animate-pulse"
        }`} />
      </div>

      {showProgress && (
        <div className="mt-2 space-y-1">
          <div className="h-0.5 bg-secondary rounded-sm overflow-hidden">
            <div
              className={`h-full rounded-sm transition-all duration-1000 ${isCollab ? "bg-violet-400" : "bg-primary"}`}
              style={{ width: `${displayPct}%` }}
            />
          </div>
          {displayPct > 0 && displayPct < 100 && (
            <div className="flex items-center justify-between">
              <span className={`text-[9px] tabular ${isCollab ? "text-violet-400" : "text-primary/60"}`}>
                {displayPct}%
              </span>
              <span className="text-[9px] text-muted-foreground tabular">{formatElapsed(elapsed)}</span>
            </div>
          )}
        </div>
      )}

      {awaitingHuman && reviewPreview && (
        <div className="mt-2 rounded-md border border-accent/30 bg-gradient-to-b from-accent/10 to-card px-2.5 py-2">
          <div className="text-[9px] uppercase tracking-[0.14em] text-accent font-semibold mb-1">Output Preview</div>
          <p className="text-[10px] text-foreground/90 leading-relaxed line-clamp-3">{reviewPreview}</p>
        </div>
      )}

      {showConvergence && partnerName && (
        <div className="mt-2 flex items-center gap-1.5 text-[10px] text-muted-foreground border-t border-dashed border-border pt-1.5">
          <Icons.GitMerge className="h-3 w-3" />
          <span className="truncate">w/ {partnerName.replace(" Agent", "")}</span>
        </div>
      )}

      <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground tabular">
        <span className="truncate">
          {done
            ? "Completed"
            : isBench
            ? agent.role.split(" ").slice(0, 5).join(" ")
            : showProgress
            ? (isCollab ? "Incorporating feedback" : "Running")
            : ""}
        </span>
        {awaitingHuman && <span className="text-accent font-medium uppercase tracking-wider flex-shrink-0">Review</span>}
        {isCollab && <span className="text-violet-400 font-medium uppercase tracking-wider flex-shrink-0">Revising</span>}
        {isInteractive && !awaitingHuman && !isCollab && !isBench && !showProgress && <span className="opacity-0 group-hover:opacity-60 transition-opacity text-[9px] flex-shrink-0">Details</span>}
      </div>
    </div>
  );
}

function formatElapsed(ms: number) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
