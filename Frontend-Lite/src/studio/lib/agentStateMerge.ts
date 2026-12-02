import type { AgentState, ColumnKey } from "@/studio/lib/workflow-types";

const COLUMN_RANK: Record<ColumnKey, number> = {
  bench: 0,
  working: 1,
  collaboration: 2,
  "human-review": 3,
  done: 4,
};

/** Ignore stale progress ticks that would flicker cards backward. */
function isStaleRegression(prev: ColumnKey, incoming: ColumnKey): boolean {
  const prevRank = COLUMN_RANK[prev];
  const incomingRank = COLUMN_RANK[incoming];
  if (incomingRank >= prevRank) return false;
  // Late "working" ticks during human-review or after approval.
  if (prev === "human-review" && incoming === "working") return true;
  if (prev === "done" && incoming === "working") return true;
  if (prev === "done" && incoming === "human-review") return true;
  return false;
}

export function mergeAgentState(
  prev: AgentState | undefined,
  incoming: AgentState,
): AgentState {
  if (!prev || prev.column === "bench") {
    return incoming;
  }

  if (prev.column === "done" && incoming.column === "human-review") {
    return prev;
  }

  if (prev.column === "human-review" && incoming.column === "collaboration") {
    return { ...incoming, progress: 0, startedAt: incoming.startedAt || Date.now() };
  }

  // Snapshot restores human-review while checkpoint column is still "working".
  if (prev.column === "working" && incoming.column === "human-review") {
    return incoming;
  }

  // Stale interrupt snapshot while agent is revising after rejection.
  if (prev.column === "collaboration" && incoming.column === "human-review") {
    const prevPayload = prev.interruptPayload ?? "";
    const incomingPayload = incoming.interruptPayload ?? "";
    if (
      incomingPayload &&
      incomingPayload === prevPayload &&
      incoming.startedAt <= prev.startedAt
    ) {
      return prev;
    }
  }

  if (isStaleRegression(prev.column, incoming.column)) {
    return {
      ...prev,
      progress: Math.max(prev.progress, incoming.progress),
      outputSummary: incoming.outputSummary ?? prev.outputSummary,
      task: prev.task,
    };
  }

  // Never regress from collaboration back to working (stale agent-completion ticks).
  if (prev.column === "collaboration" && incoming.column === "working") {
    return prev;
  }

  // Preserve approved payload when moving to done (HITL approve events may omit it).
  if (incoming.column === "done") {
    return {
      ...prev,
      ...incoming,
      interruptPayload: incoming.interruptPayload ?? prev.interruptPayload,
      outputSummary: incoming.outputSummary ?? prev.outputSummary,
    };
  }

  const activeColumn = (col: ColumnKey) => col === "working" || col === "collaboration";

  // Snapshot reconnect can carry progress 0 while the run is still in flight.
  if (prev.column === incoming.column && activeColumn(incoming.column)) {
    const prevStart = prev.startedAt > 0 ? prev.startedAt : null;
    const incomingStart = incoming.startedAt > 0 ? incoming.startedAt : null;
    const startedAt =
      prevStart && incomingStart
        ? Math.min(prevStart, incomingStart)
        : prevStart ?? incomingStart ?? incoming.startedAt;
    return {
      ...incoming,
      progress: Math.max(prev.progress, incoming.progress),
      startedAt,
    };
  }

  if (incoming.startedAt >= prev.startedAt) {
    return incoming;
  }

  // Older event — keep newer column, merge non-destructive fields.
  return {
    ...prev,
    progress: Math.max(prev.progress, incoming.progress),
    outputSummary: incoming.outputSummary ?? prev.outputSummary,
  };
}

export function mapSnapshotAgentState(
  agentId: string,
  raw: Record<string, unknown>,
): AgentState {
  return {
    agentId,
    column: raw.column as AgentState["column"],
    task: raw.task as string,
    startedAt: raw.started_at as number,
    progress: raw.progress as number,
    awaiting: (raw.awaiting ?? undefined) as AgentState["awaiting"],
    interruptPayload: (raw.interrupt_payload ?? undefined) as string | undefined,
    outputSummary: (raw.output_summary ?? undefined) as string | undefined,
  };
}

export function applyWorkflowSnapshot(
  msg: Record<string, unknown>,
): {
  states: Record<string, AgentState>;
  pendingHitl: Record<string, boolean>;
  audit?: Record<string, unknown>[];
} {
  const agentStates = msg.agentStates as Record<string, Record<string, unknown>>;
  const states = Object.fromEntries(
    Object.entries(agentStates).map(([agentId, as]) => [
      agentId,
      mapSnapshotAgentState(agentId, as),
    ]),
  );
  return {
    states,
    pendingHitl: (msg.pendingHitl ?? {}) as Record<string, boolean>,
    audit: Array.isArray(msg.auditTrail) ? (msg.auditTrail as Record<string, unknown>[]) : undefined,
  };
}
