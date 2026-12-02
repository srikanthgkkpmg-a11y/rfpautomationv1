import type { LucideIcon } from "lucide-react";
import { CheckCircle2, AlertCircle, HelpCircle, MinusCircle } from "lucide-react";
import type { RequirementResponse, RequirementResponseStatus } from "@/studio/lib/workflow-types";

const STATUS_META: Record<
  RequirementResponseStatus,
  { label: string; icon: LucideIcon; className: string }
> = {
  answered: {
    label: "Answered",
    icon: CheckCircle2,
    className: "bg-emerald-100 text-emerald-800 border-emerald-200/80",
  },
  partial: {
    label: "Partial",
    icon: AlertCircle,
    className: "bg-amber-100 text-amber-900 border-amber-200/80",
  },
  needs_data: {
    label: "Needs data",
    icon: HelpCircle,
    className: "bg-slate-100 text-slate-700 border-slate-200/80",
  },
  not_applicable: {
    label: "N/A",
    icon: MinusCircle,
    className: "bg-muted text-muted-foreground border-border",
  },
};

const SECTION_LABELS: Record<string, string> = {
  executive_summary: "Executive Summary",
  firm_overview: "Firm Overview",
  technology_platform: "Technology",
  service_model: "Service Model",
  fee_structure: "Fee Structure",
  compliance_approach: "Compliance",
  implementation_plan: "Implementation",
};

export function RequirementCoveragePanel({
  responses,
  validation,
}: {
  responses: RequirementResponse[];
  validation?: { requirement_coverage_score?: number; missing_item_ids?: string[]; summary?: string };
}) {
  if (!responses.length) {
    return (
      <div className="rounded-lg border border-dashed border-border/80 px-4 py-10 text-center text-sm text-muted-foreground">
        No checklist responses recorded yet.
      </div>
    );
  }

  const score = validation?.requirement_coverage_score;
  const missing = new Set(validation?.missing_item_ids ?? []);

  return (
    <div className="space-y-4">
      {(score != null || validation?.summary) && (
        <div className="rounded-lg border border-border/60 bg-muted/15 px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {score != null && (
            <span className="text-sm font-medium text-foreground">
              Checklist coverage: <span className="tabular-nums text-primary">{score}/10</span>
            </span>
          )}
          {missing.size > 0 && (
            <span className="text-xs text-amber-800 bg-amber-50 border border-amber-200/80 rounded-full px-2.5 py-0.5">
              {missing.size} item{missing.size === 1 ? "" : "s"} still need attention
            </span>
          )}
          {validation?.summary ? (
            <p className="text-xs text-muted-foreground w-full leading-relaxed">{validation.summary}</p>
          ) : null}
        </div>
      )}

      <div className="rounded-xl border border-border/70 bg-card shadow-sm overflow-hidden divide-y divide-border/50">
        {responses.map((r) => {
          const status = (r.status ?? "answered") as RequirementResponseStatus;
          const meta = STATUS_META[status] ?? STATUS_META.answered;
          const Icon = meta.icon;
          const sectionLabel = SECTION_LABELS[r.draft_section ?? ""] ?? r.draft_section?.replace(/_/g, " ");

          return (
            <div
              key={r.item_id}
              className={`px-4 py-4 ${missing.has(r.item_id) ? "bg-amber-50/40" : "bg-background"}`}
            >
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="text-[10px] font-mono font-medium text-primary/80 bg-primary/5 px-1.5 py-0.5 rounded">
                  {r.item_id}
                </span>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{r.item_type}</span>
                {sectionLabel ? (
                  <span className="text-[10px] text-muted-foreground">→ {sectionLabel}</span>
                ) : null}
                <span
                  className={`ml-auto inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${meta.className}`}
                >
                  <Icon className="h-3 w-3" />
                  {meta.label}
                </span>
              </div>
              <p className="text-[12px] text-muted-foreground leading-relaxed mb-2 font-medium">
                {r.source_text}
              </p>
              <p className="text-[13px] text-foreground/90 leading-[1.7] whitespace-pre-wrap">{r.answer}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
