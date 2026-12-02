import type { AuditEntry, ColumnKey } from "@/studio/lib/workflow-types";
import { agentsById } from "@/studio/mock/agents";

/** Matches KanbanBoard column labels exactly. */
export const KANBAN_COLUMN_LABELS: Record<ColumnKey, string> = {
  bench: "Bench",
  working: "Working",
  collaboration: "Human-Agent Collaboration",
  "human-review": "Human Review",
  done: "Completed",
};

export const KANBAN_COLUMN_ORDER: ColumnKey[] = [
  "bench",
  "working",
  "collaboration",
  "human-review",
  "done",
];

export type AuditSortOrder = "newest" | "oldest";

export interface AuditDateParts {
  dayKey: string;
  dateLabel: string;
  calendarDateLabel: string;
  timeLabel: string;
  dateTimeLabel: string;
  fullLabel: string;
  groupHeaderLabel: string;
}

export interface AuditHandoff {
  fromId: string;
  fromLabel: string;
  toId: string;
  toLabel: string;
}

export interface AuditEventDescription {
  title: string;
  summary: string;
  stageAgentId: string;
  stageLabel: string;
  actorLabel: string;
  kanbanColumn: ColumnKey;
  handoff?: AuditHandoff;
}

const STAGE_ORDER = ["research", "requirements", "pricing", "draft"] as const;

const STAGE_COMPACT: Record<string, string> = {
  research: "Research",
  requirements: "Requirements",
  pricing: "Pricing",
  draft: "Draft",
};

export function kanbanColumnLabel(column: ColumnKey): string {
  return KANBAN_COLUMN_LABELS[column];
}

export function agentDisplayName(agentId: string): string {
  if (agentId === "human") return "Human reviewer";
  if (agentId === "system") return "System";
  const agent = agentsById[agentId];
  if (!agent) return agentId;
  return agent.name.replace(" Agent", "");
}

export function stageShortName(agentId: string): string {
  if (agentId === "human") return "Human";
  if (agentId === "system") return "System";
  return agentDisplayName(agentId);
}

export function stageCompactName(agentId: string): string {
  if (STAGE_COMPACT[agentId]) return STAGE_COMPACT[agentId];
  if (agentId === "human") return "Human reviewer";
  if (agentId === "system") return "System";
  return stageShortName(agentId);
}

export function formatAuditTimestamp(ts: number): AuditDateParts {
  const date = new Date(ts);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfEntry = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDiff = Math.floor((startOfToday.getTime() - startOfEntry.getTime()) / 86_400_000);

  let dateLabel: string;
  if (dayDiff === 0) dateLabel = "Today";
  else if (dayDiff === 1) dateLabel = "Yesterday";
  else {
    dateLabel = date.toLocaleDateString([], {
      weekday: "short",
      month: "short",
      day: "numeric",
      ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" as const } : {}),
    });
  }

  const calendarDateLabel = date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const timeLabel = date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  const dateTimeLabel = `${calendarDateLabel} · ${timeLabel}`;

  const fullLabel = date.toLocaleString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  const groupHeaderLabel =
    dayDiff === 0 || dayDiff === 1
      ? `${dateLabel} · ${calendarDateLabel}`
      : dateLabel;

  const dayKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

  return {
    dayKey,
    dateLabel,
    calendarDateLabel,
    timeLabel,
    dateTimeLabel,
    fullLabel,
    groupHeaderLabel,
  };
}

/** Map an audit entry to the Kanban column it corresponds to on the board. */
export function resolveKanbanColumn(entry: AuditEntry): ColumnKey {
  switch (entry.topic) {
    case "Agent started":
      return "working";
    case "Revision started":
    case "Revision requested":
      return "collaboration";
    case "Awaiting human review":
      return "human-review";
    case "HITL approved":
    case "Auto-approved":
      return "done";
    case "Research brief complete":
    case "Checklist extracted":
    case "Pricing model ready":
    case "Draft generation complete":
    case "Validation complete":
    case "Revision complete":
      return "human-review";
    default:
      break;
  }

  const topic = entry.topic.toLowerCase();
  if (topic.includes("auto-approved") || topic.includes("hitl approved")) return "done";
  if (topic.includes("revision requested") || topic.includes("revision started")) return "collaboration";
  if (topic.includes("awaiting") && topic.includes("review")) return "human-review";
  if (topic.includes("started")) return "working";
  if (
    topic.includes("complete") ||
    topic.includes("extracted") ||
    topic.includes("ready") ||
    topic.includes("validation")
  ) {
    return "human-review";
  }
  return "working";
}

export function resolveStageAgent(entry: AuditEntry): string {
  const { fromAgentId, toAgentId } = entry;
  if (fromAgentId === "human") return toAgentId;
  if (toAgentId === "human") return fromAgentId;
  if (fromAgentId === "system") return toAgentId;
  if (toAgentId === "system") return fromAgentId;
  if (STAGE_ORDER.includes(fromAgentId as (typeof STAGE_ORDER)[number])) return fromAgentId;
  return fromAgentId;
}

export function describeAuditEntry(entry: AuditEntry): AuditEventDescription {
  const kanbanColumn = resolveKanbanColumn(entry);
  const stageAgentId = resolveStageAgent(entry);
  const stageLabel = stageCompactName(stageAgentId);
  const topic = entry.topic;
  const snippet = entry.snippet?.trim() || "";

  const isHandoff =
    entry.fromAgentId !== "human" &&
    entry.toAgentId !== "human" &&
    entry.fromAgentId !== "system" &&
    entry.toAgentId !== "system" &&
    STAGE_ORDER.includes(entry.fromAgentId as (typeof STAGE_ORDER)[number]) &&
    STAGE_ORDER.includes(entry.toAgentId as (typeof STAGE_ORDER)[number]);

  const handoff: AuditHandoff | undefined = isHandoff
    ? {
        fromId: entry.fromAgentId,
        fromLabel: stageCompactName(entry.fromAgentId),
        toId: entry.toAgentId,
        toLabel: stageCompactName(entry.toAgentId),
      }
    : undefined;

  switch (topic) {
    case "Agent started":
      return {
        title: `${stageLabel} run started`,
        summary: snippet || "Agent began active execution on the board.",
        stageAgentId,
        stageLabel,
        actorLabel: stageLabel,
        kanbanColumn,
        handoff,
      };
    case "Revision started":
      return {
        title: `${stageLabel} revision in progress`,
        summary: snippet || "Incorporating reviewer feedback.",
        stageAgentId,
        stageLabel,
        actorLabel: "Human reviewer",
        kanbanColumn,
      };
    case "Awaiting human review":
      return {
        title: `${stageLabel} ready for review`,
        summary: snippet || "Output is waiting for a human decision.",
        stageAgentId,
        stageLabel,
        actorLabel: stageLabel,
        kanbanColumn,
      };
    case "HITL approved":
      return {
        title: `${stageLabel} approved by reviewer`,
        summary: snippet || "Reviewer approved this stage.",
        stageAgentId,
        stageLabel,
        actorLabel: "Human reviewer",
        kanbanColumn,
      };
    case "Revision requested":
      return {
        title: `${stageLabel} sent back for revision`,
        summary: snippet || "Reviewer requested changes.",
        stageAgentId,
        stageLabel,
        actorLabel: "Human reviewer",
        kanbanColumn,
      };
    case "Auto-approved":
      return {
        title: `${stageLabel} auto-approved`,
        summary: snippet || "HITL bypass enabled for this stage.",
        stageAgentId,
        stageLabel,
        actorLabel: "System",
        kanbanColumn,
      };
    case "Research brief complete":
      return {
        title: "Research brief completed",
        summary: snippet,
        stageAgentId: "research",
        stageLabel: stageCompactName("research"),
        actorLabel: stageCompactName("research"),
        kanbanColumn,
        handoff,
      };
    case "Checklist extracted":
      return {
        title: "Requirements checklist extracted",
        summary: snippet,
        stageAgentId: "requirements",
        stageLabel: stageCompactName("requirements"),
        actorLabel: stageCompactName("requirements"),
        kanbanColumn,
        handoff,
      };
    case "Pricing model ready":
      return {
        title: "Pricing model ready",
        summary: snippet,
        stageAgentId: "pricing",
        stageLabel: stageCompactName("pricing"),
        actorLabel: stageCompactName("pricing"),
        kanbanColumn,
        handoff,
      };
    case "Draft generation complete":
      return {
        title: "Draft sections generated",
        summary: snippet,
        stageAgentId: "draft",
        stageLabel: stageCompactName("draft"),
        actorLabel: stageCompactName("draft"),
        kanbanColumn,
      };
    case "Validation complete":
      return {
        title: "Draft validation completed",
        summary: snippet,
        stageAgentId: "draft",
        stageLabel: stageCompactName("draft"),
        actorLabel: stageCompactName("draft"),
        kanbanColumn,
      };
    default:
      if (topic === "Revision complete") {
        return {
          title: `${stageLabel} revision completed`,
          summary: snippet,
          stageAgentId,
          stageLabel,
          actorLabel: stageLabel,
          kanbanColumn,
          handoff,
        };
      }
      return {
        title: topic,
        summary: snippet,
        stageAgentId,
        stageLabel,
        actorLabel: entry.fromAgentId === "human" ? "Human reviewer" : stageCompactName(entry.fromAgentId),
        kanbanColumn,
        handoff,
      };
  }
}

export function formatAuditDetail(full?: string): { text: string; isJson: boolean } | null {
  if (!full?.trim()) return null;
  const trimmed = full.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return { text: JSON.stringify(JSON.parse(trimmed), null, 2), isJson: true };
    } catch {
      /* fall through */
    }
  }
  return { text: full, isJson: false };
}

export function listStageAgents(entries: AuditEntry[]): string[] {
  const seen = new Set<string>();
  for (const entry of entries) {
    const stage = resolveStageAgent(entry);
    if (stage && stage !== "human" && stage !== "system") seen.add(stage);
  }
  return STAGE_ORDER.filter((id) => seen.has(id));
}

export function listKanbanColumns(entries: AuditEntry[]): ColumnKey[] {
  const seen = new Set<ColumnKey>();
  for (const entry of entries) {
    seen.add(resolveKanbanColumn(entry));
  }
  return KANBAN_COLUMN_ORDER.filter((col) => seen.has(col));
}

export function filterAuditEntries(
  entries: AuditEntry[],
  {
    stageFilter = "all",
    columnFilter = "all",
    query = "",
    sort = "newest",
  }: {
    stageFilter?: string;
    columnFilter?: ColumnKey | "all";
    query?: string;
    sort?: AuditSortOrder;
  },
): AuditEntry[] {
  const q = query.trim().toLowerCase();

  const filtered = entries.filter((entry) => {
    const desc = describeAuditEntry(entry);
    if (stageFilter !== "all" && desc.stageAgentId !== stageFilter) return false;
    if (columnFilter !== "all" && desc.kanbanColumn !== columnFilter) return false;
    if (!q) return true;

    const ts = formatAuditTimestamp(entry.timestamp);
    const haystack = [
      entry.topic,
      entry.snippet,
      entry.full,
      desc.title,
      desc.summary,
      desc.actorLabel,
      desc.stageLabel,
      kanbanColumnLabel(desc.kanbanColumn),
      desc.handoff ? `${desc.handoff.fromLabel} ${desc.handoff.toLabel}` : "",
      ts.calendarDateLabel,
      ts.dateTimeLabel,
      agentDisplayName(entry.fromAgentId),
      agentDisplayName(entry.toAgentId),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(q);
  });

  filtered.sort((a, b) => (sort === "newest" ? b.timestamp - a.timestamp : a.timestamp - b.timestamp));
  return filtered;
}

export function groupAuditByDay(entries: AuditEntry[]): {
  dayKey: string;
  dateLabel: string;
  groupHeaderLabel: string;
  entries: AuditEntry[];
}[] {
  const groups: {
    dayKey: string;
    dateLabel: string;
    groupHeaderLabel: string;
    entries: AuditEntry[];
  }[] = [];
  const indexByDay = new Map<string, number>();

  for (const entry of entries) {
    const { dayKey, dateLabel, groupHeaderLabel } = formatAuditTimestamp(entry.timestamp);
    const existing = indexByDay.get(dayKey);
    if (existing === undefined) {
      indexByDay.set(dayKey, groups.length);
      groups.push({ dayKey, dateLabel, groupHeaderLabel, entries: [entry] });
    } else {
      groups[existing].entries.push(entry);
    }
  }

  return groups;
}
