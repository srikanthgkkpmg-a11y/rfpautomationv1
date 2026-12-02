import { useState, useEffect } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  GitBranch,
  MessageSquareQuote,
} from "lucide-react";
import type { VGRevisionRecord } from "@/studio/lib/workflow-types";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/studio/components/ui/collapsible";

function formatAppliedAt(iso?: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function revisionStatus(r: VGRevisionRecord): "applied" | "partial" | "failed" {
  const errs = r.validation_errors ?? [];
  const ops = r.operations_applied ?? [];
  if (ops.length === 0 && errs.length > 0) return "failed";
  if (errs.length > 0) return "partial";
  return "applied";
}

const STATUS_META = {
  applied: {
    label: "Applied",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: CheckCircle2,
  },
  partial: {
    label: "Partially applied",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    icon: AlertTriangle,
  },
  failed: {
    label: "Not applied",
    className: "bg-rose-50 text-rose-700 border-rose-200",
    icon: AlertTriangle,
  },
} as const;

export function PricingRevisionHistory({
  history,
  resetKey,
}: {
  history: VGRevisionRecord[];
  resetKey?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [resetKey]);

  if (history.length === 0) return null;

  const ordered = [...history].map((r, i) => ({
    ...r,
    revision_number: r.revision_number ?? i + 1,
  }));

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="flex w-full items-center gap-2.5 rounded-xl border border-border/70 bg-gradient-to-r from-muted/30 to-background px-4 py-3 text-left hover:bg-muted/40 transition-colors shadow-sm">
        <GitBranch className="h-4 w-4 text-primary flex-shrink-0" />
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
        )}
        <div className="flex-1 min-w-0">
          <div className="text-xs font-semibold text-foreground">Revision History</div>
          <div className="text-[10px] text-muted-foreground mt-0.5">
            {ordered.length} update{ordered.length !== 1 ? "s" : ""}
          </div>
        </div>
      </CollapsibleTrigger>

      <CollapsibleContent className="pt-3">
        <div className="relative pl-4 ml-2 space-y-0">
          <div className="absolute left-[7px] top-2 bottom-2 w-px bg-border/80" aria-hidden />

          {ordered.map((r, idx) => {
            const num = r.revision_number ?? idx + 1;
            const isFirst = idx === 0;
            const isLatest = idx === ordered.length - 1;
            const status = revisionStatus(r);
            const meta = STATUS_META[status];
            const StatusIcon = meta.icon;
            const opCount = (r.operations_applied ?? []).length;

            return (
              <div key={`${num}-${idx}`} className="relative pb-5 last:pb-0">
                <div
                  className={`absolute -left-4 top-3 h-3.5 w-3.5 rounded-full border-2 border-background ${
                    isLatest ? "bg-primary ring-2 ring-primary/20" : "bg-muted-foreground/40"
                  }`}
                />

                <div className="ml-4 rounded-xl border border-border/60 bg-card shadow-sm overflow-hidden">
                  <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 border-b border-border/50 bg-muted/20">
                    <span className="inline-flex items-center justify-center h-6 min-w-[1.5rem] px-1.5 rounded-md bg-primary/10 text-primary text-[11px] font-bold tabular-nums">
                      #{num}
                    </span>
                    {isFirst && (
                      <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                        First request
                      </span>
                    )}
                    {isLatest && ordered.length > 1 && (
                      <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                        Latest
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border ${meta.className}`}
                    >
                      <StatusIcon className="h-3 w-3" />
                      {meta.label}
                    </span>
                    {opCount > 0 && (
                      <span className="text-[10px] text-muted-foreground ml-auto">
                        {opCount} change{opCount !== 1 ? "s" : ""}
                      </span>
                    )}
                    {r.applied_at && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground w-full sm:w-auto sm:ml-auto">
                        <Clock className="h-3 w-3" />
                        {formatAppliedAt(r.applied_at)}
                      </span>
                    )}
                  </div>

                  <div className="px-3.5 py-3 space-y-2.5">
                    <div className="flex gap-2">
                      <MessageSquareQuote className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-foreground/90 leading-relaxed italic">
                        &ldquo;{r.request_notes}&rdquo;
                      </p>
                    </div>

                    {r.change_summary && r.change_summary !== "No changes." && (
                      <div className="rounded-lg bg-muted/30 border border-border/40 px-3 py-2">
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1">
                          What changed
                        </div>
                        <p className="text-xs text-foreground/85 leading-relaxed">{r.change_summary}</p>
                      </div>
                    )}

                    {(r.validation_errors ?? []).length > 0 && (
                      <div className="rounded-lg bg-rose-50/80 border border-rose-200/80 px-3 py-2 space-y-1">
                        <div className="text-[10px] uppercase tracking-wider text-rose-700 font-medium">
                          Issues
                        </div>
                        {r.validation_errors.map((e, i) => (
                          <p key={i} className="text-[11px] text-rose-700 leading-relaxed">
                            {e}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
