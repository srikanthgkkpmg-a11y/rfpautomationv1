import { useMemo, useState } from "react";
import {
  ArrowDownUp,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Pause,
  PlayCircle,
  Search,
  User,
  X,
} from "lucide-react";
import type { AuditEntry, ColumnKey } from "@/studio/lib/workflow-types";
import {
  describeAuditEntry,
  filterAuditEntries,
  formatAuditTimestamp,
  kanbanColumnLabel,
  KANBAN_COLUMN_LABELS,
  KANBAN_COLUMN_ORDER,
  listKanbanColumns,
  listStageAgents,
  stageCompactName,
  type AuditHandoff,
  type AuditSortOrder,
} from "@/studio/lib/auditTrailUtils";
import { Input } from "@/studio/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/studio/components/ui/select";
import { Badge } from "@/studio/components/ui/badge";
import { AuditDetailView } from "@/studio/components/workflow/AuditDetailView";

/** Subtle frosted card for each audit event row. */
const AUDIT_ROW_GLASS =
  "rounded-md border border-border/20 bg-background/35 backdrop-blur-sm shadow-[inset_0_1px_0_0_hsl(var(--foreground)/0.04)] ring-1 ring-inset ring-foreground/[0.03]";

const AUDIT_ROW_GLASS_HIGHLIGHT =
  "border-primary/15 bg-primary/[0.04] ring-primary/10 shadow-[inset_0_1px_0_0_hsl(var(--primary)/0.08)]";

/** Visual styles aligned with KanbanBoard column accents. */
const COLUMN_STYLES: Record<ColumnKey, string> = {
  bench: "bg-muted text-muted-foreground border-border",
  working: "bg-primary/10 text-primary border-primary/25",
  collaboration: "bg-violet-500/10 text-violet-700 border-violet-400/30 dark:text-violet-300",
  "human-review": "bg-accent/15 text-accent-foreground border-accent/30",
  done: "bg-success/10 text-success border-success/25",
};

function ColumnIcon({ column }: { column: ColumnKey }) {
  const cls = "h-3.5 w-3.5 shrink-0";
  switch (column) {
    case "bench":
      return <Pause className={cls} />;
    case "working":
      return <PlayCircle className={cls} />;
    case "collaboration":
      return <MessageSquare className={cls} />;
    case "human-review":
      return <User className={cls} />;
    case "done":
      return <CheckCircle2 className={cls} />;
  }
}

const FILTER_TRIGGER =
  "h-8 text-[13px] font-medium text-foreground shadow-sm [&>span]:line-clamp-1 [&>span]:text-foreground";

export function AuditTrailPanel({ entries }: { entries: AuditEntry[] }) {
  const [stageFilter, setStageFilter] = useState("all");
  const [columnFilter, setColumnFilter] = useState<ColumnKey | "all">("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<AuditSortOrder>("newest");

  const stageOptions = useMemo(() => listStageAgents(entries), [entries]);
  const columnOptions = useMemo(() => listKanbanColumns(entries), [entries]);

  const filtered = useMemo(
    () =>
      filterAuditEntries(entries, {
        stageFilter,
        columnFilter,
        query,
        sort,
      }),
    [entries, stageFilter, columnFilter, query, sort],
  );

  const hasActiveFilters =
    stageFilter !== "all" || columnFilter !== "all" || query.trim().length > 0;
  const newestEntryId = sort === "newest" && filtered.length > 0 ? filtered[0].id : null;

  const clearFilters = () => {
    setStageFilter("all");
    setColumnFilter("all");
    setQuery("");
  };

  return (
    <div className="flex flex-col">
      <div className="px-4 py-3 border-b border-border bg-secondary/15 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search events, summaries, agents…"
              className="h-8 pl-8 text-xs"
            />
          </div>

          <Select value={stageFilter} onValueChange={setStageFilter}>
            <SelectTrigger className={`w-[148px] ${FILTER_TRIGGER}`}>
              <SelectValue placeholder="All Agents" />
            </SelectTrigger>
            <SelectContent className="text-[13px]">
              <SelectItem value="all" className="font-medium">
                All Agents
              </SelectItem>
              {stageOptions.map((id) => (
                <SelectItem key={id} value={id}>
                  {stageCompactName(id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={columnFilter} onValueChange={(v) => setColumnFilter(v as ColumnKey | "all")}>
            <SelectTrigger className={`w-[148px] ${FILTER_TRIGGER}`}>
              <SelectValue placeholder="All Stages" />
            </SelectTrigger>
            <SelectContent className="text-[13px]">
              <SelectItem value="all" className="font-medium">
                All Stages
              </SelectItem>
              {(columnOptions.length > 0 ? columnOptions : KANBAN_COLUMN_ORDER).map((col) => (
                <SelectItem key={col} value={col}>
                  {KANBAN_COLUMN_LABELS[col]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <button
            type="button"
            onClick={() => setSort((s) => (s === "newest" ? "oldest" : "newest"))}
            className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-red-500/35 bg-red-500/10 px-2.5 text-[13px] font-semibold text-red-700 shadow-sm hover:bg-red-500/15 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300"
            title={sort === "newest" ? "Showing newest first" : "Showing oldest first"}
          >
            <ArrowDownUp className="h-3.5 w-3.5" />
            {sort === "newest" ? "Newest" : "Oldest"}
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-8 items-center gap-1 rounded-sm px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span>
            Showing <strong className="text-foreground tabular-nums">{filtered.length}</strong>
            {filtered.length !== entries.length ? ` of ${entries.length}` : ""} events
          </span>
          {hasActiveFilters && <span className="text-muted-foreground/60">· Filters active</span>}
        </div>
      </div>

      <div className="max-h-[min(480px,42vh)] min-h-[160px] overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            {entries.length === 0
              ? "No audit events yet — activity will appear here as agents run."
              : "No events match your filters."}
          </div>
        ) : (
          <ol className="flex flex-col gap-1.5 px-2 pb-2 pt-1">
            {filtered.map((entry) => (
              <AuditRow
                key={entry.id}
                entry={entry}
                isNewest={entry.id === newestEntryId}
              />
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function auditMetaLine(desc: ReturnType<typeof describeAuditEntry>): string | null {
  const parts: string[] = [];
  if (desc.actorLabel !== desc.stageLabel) {
    parts.push(desc.actorLabel);
  } else if (!desc.handoff) {
    parts.push(desc.stageLabel);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

function AgentHandoff({ handoff }: { handoff: AuditHandoff }) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-border/15 bg-background/25 backdrop-blur-sm px-2 py-1 text-[10px] ring-1 ring-inset ring-foreground/[0.02]">
      <span className="text-muted-foreground/80">Handoff</span>
      <span className="inline-flex items-center gap-1 rounded-sm bg-background/90 px-1.5 py-0.5 font-medium text-foreground border border-border/50">
        {handoff.fromLabel}
      </span>
      <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
      <span className="inline-flex items-center gap-1 rounded-sm bg-primary/10 px-1.5 py-0.5 font-medium text-primary border border-primary/20">
        {handoff.toLabel}
      </span>
    </div>
  );
}

function AuditRow({
  entry,
  isNewest,
}: {
  entry: AuditEntry;
  isNewest: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const desc = describeAuditEntry(entry);
  const ts = formatAuditTimestamp(entry.timestamp);
  const columnStyle = COLUMN_STYLES[desc.kanbanColumn];
  const meta = auditMetaLine(desc);

  return (
    <li>
      <div
        className={`grid grid-cols-[5.5rem_1.75rem_minmax(0,1fr)] items-start gap-x-2 py-2.5 pl-2 pr-2.5 ${AUDIT_ROW_GLASS} ${
          isNewest ? AUDIT_ROW_GLASS_HIGHLIGHT : ""
        }`}
      >
        <div className="pt-0.5 leading-tight" title={ts.fullLabel}>
          <time
            dateTime={new Date(entry.timestamp).toISOString()}
            className="block text-[10px] font-medium text-foreground/85 tabular-nums leading-snug whitespace-nowrap"
          >
            {ts.calendarDateLabel}
          </time>
          <time
            dateTime={new Date(entry.timestamp).toISOString()}
            className="mt-0.5 block text-[10px] text-muted-foreground tabular-nums leading-snug whitespace-nowrap"
          >
            {ts.timeLabel}
          </time>
        </div>

        <div
          className={`mt-0.5 flex h-7 w-7 items-center justify-center rounded-full border ${columnStyle}`}
          title={kanbanColumnLabel(desc.kanbanColumn)}
        >
          <ColumnIcon column={desc.kanbanColumn} />
        </div>

        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h4 className="text-[13px] font-semibold leading-snug text-foreground">{desc.title}</h4>
            <Badge variant="outline" className={`h-5 shrink-0 px-1.5 text-[10px] font-medium border ${columnStyle}`}>
              {kanbanColumnLabel(desc.kanbanColumn)}
            </Badge>
          </div>

          {desc.handoff ? <AgentHandoff handoff={desc.handoff} /> : null}

          {meta ? (
            <p className="text-[11px] text-muted-foreground">
              {desc.actorLabel === "Human reviewer" ? (
                <span className="inline-flex items-center gap-1">
                  <User className="h-3 w-3" />
                  {meta}
                </span>
              ) : (
                meta
              )}
            </p>
          ) : null}

          {desc.summary ? (
            <p className="text-[12px] leading-relaxed text-foreground/85">{desc.summary}</p>
          ) : null}

          {entry.full?.trim() ? (
            <div>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                {expanded ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    Hide details
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    View details
                  </>
                )}
              </button>
              {expanded ? <AuditDetailView entry={entry} full={entry.full} /> : null}
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}
