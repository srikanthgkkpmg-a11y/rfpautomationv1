import type { AgentState, ColumnKey } from "@/studio/lib/workflow-types";
import { agents } from "@/studio/mock/agents";
import { AgentCard } from "./AgentCard";

const columns: { key: ColumnKey; label: string; hint: string }[] = [
  { key: "bench", label: "Bench", hint: "Idle / awaiting trigger" },
  { key: "working", label: "Working", hint: "Active execution" },
  { key: "collaboration", label: "Human-Agent Collaboration", hint: "Revising with human feedback" },
  { key: "human-review", label: "Human Review", hint: "Governance checkpoint" },
  { key: "done", label: "Completed", hint: "Released / approved" },
];

export function KanbanBoard({
  states,
  onCardClick,
}: {
  states: Record<string, AgentState>;
  onCardClick: (agentId: string) => void;
}) {
  return (
    <div className="grid grid-cols-5 gap-3 h-full">
      {columns.map((col) => {
        const inCol = agents.filter((a) => states[a.id]?.column === col.key);
        const isHitl = col.key === "human-review";
        const isCollab = col.key === "collaboration";
        return (
          <div
            key={col.key}
            className={`flex flex-col rounded-sm border bg-secondary/30 min-h-[420px] ${
              isHitl ? "border-accent/40 bg-accent/5" :
              isCollab ? "border-violet-400/40 bg-violet-500/5" :
              "border-border"
            }`}
          >
            <div className="px-3 py-2.5 border-b border-border/60 flex items-baseline justify-between">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-foreground">{col.label}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5">{col.hint}</div>
              </div>
              <span className="text-xs tabular text-muted-foreground">{inCol.length}</span>
            </div>
            <div className="flex-1 p-2 space-y-2 overflow-y-auto">
              {inCol.length === 0 && (
                <div className="text-[11px] text-muted-foreground/60 italic px-2 py-4 text-center">
                  No agents
                </div>
              )}
              {inCol.map((a) => (
                <AgentCard
                  key={a.id}
                  agent={a}
                  state={states[a.id]}
                  onClick={() => onCardClick(a.id)}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
