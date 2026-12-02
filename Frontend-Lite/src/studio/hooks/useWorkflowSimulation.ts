import { useEffect, useReducer, useRef } from "react";
import { agents } from "@/studio/mock/agents";
import { seedAudit } from "@/studio/mock/auditTrail";
import type { AgentState, AuditEntry, ColumnKey, HitlKind } from "@/studio/lib/workflow-types";

interface SimState {
  states: Record<string, AgentState>;
  audit: AuditEntry[];
  paused: boolean;
  speed: number;
  pendingHitl: Record<HitlKind, string | null>; // agentId or null
}

type Action =
  | { type: "tick" }
  | { type: "toggle-pause" }
  | { type: "set-speed"; speed: number }
  | { type: "approve-hitl"; kind: HitlKind };

const columnOrder: ColumnKey[] = ["bench", "working", "human-review", "done"];

// Initial scripted positions to make the board feel mid-flight
function initialStates(): Record<string, AgentState> {
  const now = Date.now();
  const seed: Record<string, Partial<AgentState>> = {
    research:     { column: "done",    task: "Profile synthesized", progress: 100 },
    requirements: { column: "done",    task: "Section map delivered", progress: 100 },
    draft:        { column: "working", task: "Cross-checking section refs", progress: 64 },
    pricing:      { column: "working", task: "Modeling Mexico onboarding surcharge", progress: 32 },

  };
  return Object.fromEntries(
    agents.map((a) => [
      a.id,
      {
        agentId: a.id,
        column: (seed[a.id]?.column ?? "bench") as ColumnKey,
        task: seed[a.id]?.task ?? "Idle on bench",
        startedAt: now - Math.floor(Math.random() * 1000 * 60 * 6),
        progress: seed[a.id]?.progress ?? 0,
      },
    ]),
  );
}

const initial: SimState = {
  states: initialStates(),
  audit: seedAudit,
  paused: false,
  speed: 1,
  pendingHitl: { pricing: "pricing", draft: null, research: null, requirements: null },
};

let auditCounter = seedAudit.length;
function addAudit(audit: AuditEntry[], entry: Omit<AuditEntry, "id" | "timestamp">): AuditEntry[] {
  auditCounter += 1;
  return [
    ...audit,
    { ...entry, id: `auto-${auditCounter}`, timestamp: Date.now() },
  ];
}

function advance(col: ColumnKey, hitl?: HitlKind): ColumnKey {
  if (col === "working") return hitl ? "human-review" : "done";
  if (col === "human-review") return "human-review"; // waits for approval
  if (col === "done") return "done";
  return "working"; // bench → working
}

function reducer(state: SimState, action: Action): SimState {
  switch (action.type) {
    case "toggle-pause":
      return { ...state, paused: !state.paused };
    case "set-speed":
      return { ...state, speed: action.speed };
    case "approve-hitl": {
      const agentId = state.pendingHitl[action.kind];
      if (!agentId) return state;
      const states = { ...state.states };
      states[agentId] = {
        ...states[agentId],
        column: "done",
        task: "Approved — handed back to bench",
        progress: 100,
      };
      return {
        ...state,
        states,
        pendingHitl: { ...state.pendingHitl, [action.kind]: null },
        audit: addAudit(state.audit, {
          fromAgentId: "human",
          toAgentId: agentId,
          topic: "Human approval",
          snippet: `${(action.kind as string) === "governance" ? "Governance" : action.kind === "pricing" ? "Pricing" : "Draft"} reviewer approved. Returning agent to bench.`,
        }),
      };
    }
    case "tick": {
      const states = { ...state.states };
      let audit = state.audit;
      const pendingHitl = { ...state.pendingHitl };

      for (const a of agents) {
        const s = states[a.id];
        if (s.column === "done" || s.column === "human-review") continue;
        if (s.column === "bench") {
          continue;
        }
        // increment progress
        const next = Math.min(100, s.progress + (6 + Math.random() * 4));
        if (next >= 100) {
          const nextCol = advance(s.column, a.hitl);
          states[a.id] = {
            ...s,
            column: nextCol,
            progress: nextCol === "human-review" ? 100 : 0,
            startedAt: Date.now(),
            task:
              nextCol === "human-review" ? `Awaiting ${a.hitl} reviewer` :
              nextCol === "done" ? "Complete — on bench" :
              s.task,
            awaiting: nextCol === "human-review" ? a.hitl : undefined,
          };
          if (nextCol === "human-review" && a.hitl) {
            pendingHitl[a.hitl] = a.id;
            audit = addAudit(audit, {
              fromAgentId: a.id,
              toAgentId: "human",
              topic: `${a.hitl} checkpoint`,
              snippet: `${a.name} completed analysis and is awaiting ${a.hitl} review.`,
            });
          }
        } else {
          states[a.id] = { ...s, progress: next };
        }
      }
      return { ...state, states, audit, pendingHitl };
    }
  }
}

export function useWorkflowSimulation() {
  const [state, dispatch] = useReducer(reducer, initial);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (state.paused) return;
    const interval = setInterval(() => dispatch({ type: "tick" }), 1200 / state.speed);
    return () => clearInterval(interval);
  }, [state.paused, state.speed]);

  return {
    states: state.states,
    audit: state.audit,
    paused: state.paused,
    speed: state.speed,
    pendingHitl: state.pendingHitl,
    togglePause: () => dispatch({ type: "toggle-pause" }),
    setSpeed: (s: number) => dispatch({ type: "set-speed", speed: s }),
    approveHitl: (kind: HitlKind) => dispatch({ type: "approve-hitl", kind }),
  };
}
