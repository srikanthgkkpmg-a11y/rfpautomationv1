import { useState, useEffect, useRef, useCallback } from "react";
import { makeApiUrl, makeWebSocketUrl } from "@/studio/lib/api";
import {
  applyWorkflowSnapshot,
  mergeAgentState,
} from "@/studio/lib/agentStateMerge";
import type { AgentState, AuditEntry, ColumnKey } from "@/studio/lib/workflow-types";

export type PendingHitl = Record<string, boolean>;

type RevisionGuard = {
  rejectedPayload: string;
  startedAt: number;
};

const REVISION_POLL_INTERVAL_MS = 2_000;
const REVISION_POLL_LIMIT = 150;
const WS_RECONNECT_MAX_DELAY_MS = 10_000;

function isStaleRevisionReview(guard: RevisionGuard, incoming: AgentState): boolean {
  const incomingPayload = incoming.interruptPayload ?? "";
  const sameRejectedPayload =
    incomingPayload && incomingPayload === guard.rejectedPayload;
  const predatesRevision = !incoming.startedAt || incoming.startedAt <= guard.startedAt;
  return Boolean(sameRejectedPayload && predatesRevision);
}

const DEFAULT_STATES: Record<string, AgentState> = Object.fromEntries(
  ["research", "requirements", "pricing", "draft"].map((id) => [
    id,
    { agentId: id, column: "bench" as const, task: "Idle", startedAt: 0, progress: 0 },
  ]),
);

function mapAuditEntry(raw: Record<string, unknown>): AuditEntry {
  return {
    id: raw.id as string,
    timestamp: raw.timestamp as number,
    fromAgentId: raw.from_agent_id as string,
    toAgentId: raw.to_agent_id as string,
    topic: raw.topic as string,
    snippet: raw.snippet as string,
    full: raw.full as string | undefined,
  };
}

export function useWorkflowWebSocket(rfpId: string) {
  const [states, setStates] = useState<Record<string, AgentState>>(DEFAULT_STATES);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [pendingHitl, setPendingHitl] = useState<PendingHitl>({});
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const revisionPollTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // Latest states snapshot for reading inside callbacks without stale closures.
  const statesRef = useRef<Record<string, AgentState>>(states);
  useEffect(() => {
    statesRef.current = states;
  }, [states]);

  // A matching payload is stale only when it also predates this revision cycle.
  // A newer review may legitimately contain unchanged output.
  const revisingRef = useRef<Record<string, RevisionGuard>>({});

  // Merge one agent's incoming state, honoring the revising guard.
  const applyAgentState = useCallback(
    (
      prevStates: Record<string, AgentState>,
      agentId: string,
      incoming: AgentState,
    ): Record<string, AgentState> => {
      const revisionGuard = revisingRef.current[agentId];

      if (revisionGuard !== undefined) {
        if (incoming.column === "human-review") {
          if (isStaleRevisionReview(revisionGuard, incoming)) {
            // Stale pre-revision review — ignore while revising.
            return prevStates;
          }
          // Revised checklist arrived — accept it outright and stop guarding.
          delete revisingRef.current[agentId];
          return { ...prevStates, [agentId]: incoming };
        }
        if (incoming.column === "done" || incoming.column === "bench") {
          delete revisingRef.current[agentId];
        }
        // collaboration / working → keep guarding, fall through to merge.
      }

      return {
        ...prevStates,
        [agentId]: mergeAgentState(prevStates[agentId], incoming),
      };
    },
    [],
  );

  const applySnapshotMessage = useCallback(
    (msg: Record<string, unknown>) => {
      const { states: snapStates, pendingHitl: snapHitl, audit: snapAudit } =
        applyWorkflowSnapshot(msg);

      // Collaboration in checkpoint means reject already landed — no HITL badge.
      for (const [agentId, incoming] of Object.entries(snapStates)) {
        if (incoming.column === "collaboration") {
          snapHitl[agentId] = false;
          if (!revisingRef.current[agentId]) {
            revisingRef.current[agentId] = {
              rejectedPayload: incoming.interruptPayload ?? "",
              startedAt: incoming.startedAt || Date.now(),
            };
          }
        } else if (incoming.column === "human-review") {
          const guard = revisingRef.current[agentId];
          if (guard && !isStaleRevisionReview(guard, incoming)) {
            delete revisingRef.current[agentId];
          }
        } else if (incoming.column === "done" || incoming.column === "bench") {
          delete revisingRef.current[agentId];
        }
      }

      setStates((prev) => {
        let next = prev;
        for (const [agentId, incoming] of Object.entries(snapStates)) {
          next = applyAgentState(next, agentId, incoming);
        }
        return next;
      });

      setPendingHitl((prevHitl) => {
        const merged = { ...prevHitl, ...snapHitl };
        // An agent that is still revising must not show a pending HITL badge for
        // its stale review.
        for (const agentId of Object.keys(revisingRef.current)) {
          if (merged[agentId]) merged[agentId] = false;
        }
        return merged;
      });

      if (snapAudit && snapAudit.length > 0) {
        setAudit(snapAudit.map(mapAuditEntry));
      }
    },
    [applyAgentState],
  );

  const refreshWorkflowState = useCallback(async () => {
    if (!rfpId) return null;
    try {
      const res = await fetch(makeApiUrl(`/api/rfps/${rfpId}/workflow-state`));
      if (!res.ok) return null;
      const msg = (await res.json()) as Record<string, unknown>;
      applySnapshotMessage(msg);
      return msg;
    } catch {
      return null;
    }
  }, [rfpId, applySnapshotMessage]);

  const stopRevisionPolling = useCallback((agentId: string) => {
    const timer = revisionPollTimersRef.current[agentId];
    if (timer !== undefined) clearTimeout(timer);
    delete revisionPollTimersRef.current[agentId];
  }, []);

  const startRevisionPolling = useCallback(
    (agentId: string) => {
      stopRevisionPolling(agentId);
      let attempts = 0;

      const poll = async () => {
        attempts += 1;
        const snapshot = await refreshWorkflowState();
        const rawStates = snapshot?.agentStates as
          | Record<string, Record<string, unknown>>
          | undefined;
        const column = rawStates?.[agentId]?.column as ColumnKey | undefined;

        if (column === "human-review" || column === "done" || attempts >= REVISION_POLL_LIMIT) {
          stopRevisionPolling(agentId);
          return;
        }
        revisionPollTimersRef.current[agentId] = setTimeout(
          () => void poll(),
          REVISION_POLL_INTERVAL_MS,
        );
      };

      revisionPollTimersRef.current[agentId] = setTimeout(
        () => void poll(),
        REVISION_POLL_INTERVAL_MS,
      );
    },
    [refreshWorkflowState, stopRevisionPolling],
  );

  useEffect(
    () => () => {
      for (const timer of Object.values(revisionPollTimersRef.current)) {
        clearTimeout(timer);
      }
      revisionPollTimersRef.current = {};
    },
    [rfpId],
  );

  useEffect(() => {
    void refreshWorkflowState();
  }, [refreshWorkflowState]);

  useEffect(() => {
    if (!rfpId) return;

    let disposed = false;
    let reconnectAttempts = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      if (disposed) return;
      const ws = new WebSocket(makeWebSocketUrl(`/ws/rfps/${rfpId}`));
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttempts = 0;
        setConnected(true);
        void refreshWorkflowState();
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        setConnected(false);
        if (disposed) return;
        const delay = Math.min(1_000 * 2 ** reconnectAttempts, WS_RECONNECT_MAX_DELAY_MS);
        reconnectAttempts += 1;
        reconnectTimer = setTimeout(connect, delay);
      };
      ws.onerror = () => {
        setConnected(false);
        ws.close();
      };

      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data as string) as Record<string, unknown>;
          if (msg.type === "ping") return;

          if (msg.type === "snapshot") {
            applySnapshotMessage(msg);
            return;
          }

          if (msg.type === "agent_update") {
            const as = msg.agentState as Record<string, unknown>;
            const agentId = msg.agentId as string;
            const incoming: AgentState = {
              agentId,
              column: as.column as ColumnKey,
              task: as.task as string,
              startedAt: as.startedAt as number,
              progress: as.progress as number,
              awaiting: (as.awaiting ?? undefined) as AgentState["awaiting"],
              interruptPayload: (as.interruptPayload ?? undefined) as string | undefined,
              outputSummary: (as.outputSummary ?? undefined) as string | undefined,
            };

            const guard = revisingRef.current[agentId];
            if (
              incoming.column === "human-review" &&
              guard &&
              !isStaleRevisionReview(guard, incoming)
            ) {
              delete revisingRef.current[agentId];
            } else if (incoming.column === "done" || incoming.column === "bench") {
              delete revisingRef.current[agentId];
            }

            setStates((prev) => applyAgentState(prev, agentId, incoming));

            const hitlUpdate = msg.pendingHitlUpdate as Record<string, boolean> | undefined;
            if (hitlUpdate && Object.keys(hitlUpdate).length > 0) {
              setPendingHitl((prev) => {
                const merged = { ...prev, ...hitlUpdate };
                for (const id of Object.keys(revisingRef.current)) {
                  if (merged[id]) merged[id] = false;
                }
                return merged;
              });
            }

            const newAudit = msg.newAuditEntries as Record<string, unknown>[] | undefined;
            if (Array.isArray(newAudit) && newAudit.length > 0) {
              setAudit((prev) => [...prev, ...newAudit.map(mapAuditEntry)]);
            }
          }
        } catch {
          // malformed JSON — ignore
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== undefined) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [rfpId, applySnapshotMessage, applyAgentState, refreshWorkflowState]);

  const approveHitl = useCallback(
    async (agentId: string, notes = "", overrides?: Record<string, unknown>) => {
      const now = Date.now();
      delete revisingRef.current[agentId];
      setPendingHitl((prev) => ({ ...prev, [agentId]: false }));
      setStates((prev) => ({
        ...prev,
        [agentId]: mergeAgentState(prev[agentId], {
          agentId,
          column: "done",
          task: "Approved",
          startedAt: now,
          progress: 100,
          interruptPayload: prev[agentId]?.interruptPayload,
          outputSummary: prev[agentId]?.outputSummary,
        }),
      }));

      const body: Record<string, unknown> = { notes };
      if (overrides && Object.keys(overrides).length > 0) {
        body.overrides = overrides;
      }

      try {
        const res = await fetch(makeApiUrl(`/api/rfps/${rfpId}/hitl/${agentId}/approve`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          await refreshWorkflowState();
        }
      } catch {
        await refreshWorkflowState();
      }
    },
    [rfpId, refreshWorkflowState],
  );

  const rejectHitl = useCallback(
    async (agentId: string, notes: string) => {
      const now = Date.now();
      // Remember which review payload we are rejecting so stale human-review
      // snapshots for it are ignored until the revised checklist arrives.
      revisingRef.current[agentId] = {
        rejectedPayload: statesRef.current[agentId]?.interruptPayload ?? "",
        startedAt: now,
      };

      setPendingHitl((prev) => ({ ...prev, [agentId]: false }));
      setStates((prev) => ({
        ...prev,
        [agentId]: mergeAgentState(prev[agentId], {
          agentId,
          column: "collaboration",
          task: "Incorporating feedback\u2026",
          startedAt: now,
          progress: 0,
        }),
      }));

      try {
        const res = await fetch(makeApiUrl(`/api/rfps/${rfpId}/hitl/${agentId}/reject`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes }),
        });
        if (!res.ok) {
          delete revisingRef.current[agentId];
          await refreshWorkflowState();
          return;
        }
        startRevisionPolling(agentId);
      } catch {
        delete revisingRef.current[agentId];
        await refreshWorkflowState();
      }
    },
    [rfpId, refreshWorkflowState, startRevisionPolling],
  );

  return { states, audit, pendingHitl, connected, approveHitl, rejectHitl };
}
