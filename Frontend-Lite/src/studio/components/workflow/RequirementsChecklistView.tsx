import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
} from "lucide-react";
import { Button } from "@/studio/components/ui/button";
import type { RequirementsPacket, RequirementItem } from "@/studio/lib/workflow-types";

const PAGE_SIZE = 5;

type ItemType = RequirementItem["item_type"];

const ITEM_TYPE_META: Record<
  ItemType,
  {
    label: string;
    /** Short form for the row badge — item_id is positional, so the type needs saying */
    badgeLabel: string;
    badge: string;
    accent: string;
    rowBorder: string;
    cardSelected: string;
    description: string;
  }
> = {
  question: {
    label: "Question",
    badgeLabel: "Question",
    badge: "bg-blue-100 text-blue-800",
    accent: "from-blue-500/80 to-blue-400/20",
    rowBorder: "border-l-blue-500/70",
    cardSelected: "border-blue-300/80 bg-gradient-to-br from-blue-50/90 to-background ring-1 ring-blue-400/20",
    description: "Something the RFP explicitly asks you to answer in the proposal.",
  },
  requirement: {
    label: "Requirement",
    badgeLabel: "Requirement",
    badge: "bg-emerald-100 text-emerald-800",
    accent: "from-emerald-500/80 to-emerald-400/20",
    rowBorder: "border-l-emerald-500/70",
    cardSelected: "border-emerald-300/80 bg-gradient-to-br from-emerald-50/90 to-background ring-1 ring-emerald-400/20",
    description: "An obligation or capability your response must demonstrate or commit to.",
  },
  submission_instruction: {
    label: "Submission instruction",
    badgeLabel: "Instruction",
    badge: "bg-amber-100 text-amber-900",
    accent: "from-amber-500/80 to-amber-400/20",
    rowBorder: "border-l-amber-500/70",
    cardSelected: "border-amber-300/80 bg-gradient-to-br from-amber-50/90 to-background ring-1 ring-amber-400/20",
    description:
      "Rules for submitting the response — deadlines, file format, page limits, attachments, and delivery method.",
  },
};

const REQUIREMENT_TYPE_LABELS: Record<string, string> = {
  functional: "Functional — what the solution must do",
  non_functional: "Non-functional — performance, security, scalability",
  scope_of_work: "Scope of work — services to be performed",
  deliverable: "Deliverable — tangible outputs",
  commercial: "Commercial — fees, pricing, contract terms",
  timeline: "Timeline — dates and milestones",
  query: "Query — explicit question to answer",
  other: "General — other classification",
};

const CATEGORY_LABELS: Record<string, string> = {
  technology: "Technology & platform",
  compliance: "Compliance & regulatory",
  fees: "Fees & pricing",
  investments: "Investments & funds",
  service: "Service & operations",
  reporting: "Reporting & analytics",
  commercial: "Commercial terms",
  timeline: "Timeline & milestones",
  other: "General",
};

const PRIORITY_LABELS: Record<string, string> = {
  high: "High — mandatory language in the item",
  medium: "Medium — standard expectation",
  low: "Low — optional or preferred language",
};

const FILTER_CARDS: {
  key: ItemType;
  label: string;
  hint: string;
  metaKey: ItemType;
}[] = [
  { key: "question", label: "Questions", hint: "Explicit asks your proposal must answer", metaKey: "question" },
  { key: "requirement", label: "Requirements", hint: "Obligations and capabilities to address", metaKey: "requirement" },
  { key: "submission_instruction", label: "Instructions", hint: "Submission deadlines, format, and delivery rules", metaKey: "submission_instruction" },
];

export function RequirementsChecklistView({
  data,
  responseById,
}: {
  data: RequirementsPacket;
  /** Draft answers keyed by item_id — shows answered badges in draft review context */
  responseById?: Record<string, { status?: string; answer?: string }>;
}) {
  const items = data.line_items ?? [];
  const sections = data.sections ?? [];
  const [filterType, setFilterType] = useState<string>("all");
  const [filterSection, setFilterSection] = useState<string>("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const visible = items.filter((item) => {
    if (filterType !== "all" && item.item_type !== filterType) return false;
    if (filterSection !== "all" && item.section !== filterSection) return false;
    return true;
  });

  useEffect(() => {
    setPage(0);
    setExpanded(null);
  }, [filterType, filterSection]);

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageStart = safePage * PAGE_SIZE;
  const paged = visible.slice(pageStart, pageStart + PAGE_SIZE);

  const countFor = (key: ItemType) => {
    if (key === "question") return data.question_count ?? 0;
    if (key === "requirement") return data.requirement_count ?? 0;
    return data.submission_instruction_count ?? 0;
  };

  return (
    <div className="rounded-xl border border-border/70 bg-card shadow-[var(--shadow-card)] overflow-hidden">
      {/* Filter cards */}
      <div className="grid grid-cols-3 gap-px bg-border/50 border-b border-border/60">
        {FILTER_CARDS.map((card) => {
          const selected = filterType === card.key;
          const meta = ITEM_TYPE_META[card.metaKey];
          return (
            <button
              key={card.key}
              type="button"
              title={
                selected
                  ? `Showing only ${card.label.toLowerCase()} — click to show all`
                  : `Show only ${card.label.toLowerCase()}`
              }
              onClick={() => setFilterType(selected ? "all" : card.key)}
              className={`group relative px-4 py-3.5 text-left transition-all duration-200 ${
                selected
                  ? meta.cardSelected
                  : "bg-card hover:bg-muted/30"
              }`}
            >
              <div
                className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${meta.accent} ${
                  selected ? "opacity-100" : "opacity-0 group-hover:opacity-60"
                }`}
              />
              <p className="text-[10px] uppercase tracking-[0.12em] font-semibold text-muted-foreground mb-2">
                {card.label}
              </p>
              <p className="font-serif text-2xl font-semibold tabular text-foreground leading-none">
                {countFor(card.key)}
              </p>
              <p className="text-[10px] text-muted-foreground mt-2 leading-snug line-clamp-2">{card.hint}</p>
              <p
                className={`text-[10px] font-medium mt-2 transition-all ${
                  selected ? "invisible" : "text-muted-foreground/0 group-hover:text-muted-foreground"
                }`}
              >
                Click to filter
              </p>
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 bg-muted/20 border-b border-border/50">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground mr-1">
          <ClipboardList className="h-3.5 w-3.5" />
          <span className="font-medium text-foreground tabular">{visible.length}</span>
          {filterType === "all" ? " items" : " filtered"}
        </span>
        {sections.length > 1 && (
          <select
            className="ml-auto text-[11px] border border-border/60 rounded-md bg-background px-2.5 py-1.5 text-foreground outline-none focus:ring-1 focus:ring-primary/30"
            value={filterSection}
            onChange={(e) => setFilterSection(e.target.value)}
          >
            <option value="all">All sections</option>
            {sections.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        )}
      </div>

      {/* List */}
      <div className="p-3 pt-2">
        {visible.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border/80 px-4 py-10 text-center">
            <p className="text-sm text-muted-foreground">No items match the current filter.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {paged.map((item, idx) => (
              <ChecklistRow
                key={`${item.item_id}-${pageStart + idx}`}
                item={item}
                expanded={expanded === item.item_id}
                onToggle={() => setExpanded(expanded === item.item_id ? null : item.item_id)}
                draftResponse={responseById?.[item.item_id]}
              />
            ))}
          </div>
        )}
      </div>

      {/* Pagination footer */}
      {visible.length > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-border/50 bg-muted/10">
          <p className="text-[11px] text-muted-foreground tabular">
            {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, visible.length)} of {visible.length}
          </p>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2.5 text-xs"
              disabled={safePage <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-[4rem] text-center text-[11px] font-medium text-foreground tabular">
              {safePage + 1} / {pageCount}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2.5 text-xs"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ChecklistRow({
  item,
  expanded,
  onToggle,
  draftResponse,
}: {
  item: RequirementItem;
  expanded: boolean;
  onToggle: () => void;
  draftResponse?: { status?: string; answer?: string };
}) {
  const meta = ITEM_TYPE_META[item.item_type] ?? ITEM_TYPE_META.requirement;
  const reqTypeKey = item.requirement_type ?? "other";
  const catKey = item.category ?? "other";
  const priKey = item.priority ?? "medium";

  return (
    <div
      className={`rounded-lg border border-border/60 bg-background overflow-hidden transition-shadow hover:shadow-sm border-l-[3px] ${meta.rowBorder} ${
        expanded ? "shadow-sm ring-1 ring-primary/10" : ""
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-start gap-3 px-3.5 py-3.5 hover:bg-muted/20 transition-colors text-left"
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <span className="text-[10px] font-mono font-medium text-primary/80 bg-primary/5 px-1.5 py-0.5 rounded">
              {item.item_id}
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${meta.badge}`}
            >
              {meta.badgeLabel}
            </span>
            <span className="text-[10px] text-muted-foreground truncate max-w-[200px]">{item.section}</span>
            {item.reviewer_added && (
              <span className="inline-flex items-center rounded-full bg-sky-100 text-sky-800 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide">
                Added
              </span>
            )}
            {item.priority === "high" && (
              <span className="inline-flex items-center rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide">
                High
              </span>
            )}
            {draftResponse && (
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                  draftResponse.status === "answered"
                    ? "bg-emerald-100 text-emerald-800"
                    : draftResponse.status === "partial"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-slate-100 text-slate-700"
                }`}
              >
                {draftResponse.status === "answered" ? "Answered in draft" : draftResponse.status ?? "Drafted"}
              </span>
            )}
            {item.due_reference && (
              <span className="text-[10px] text-amber-700/90 font-medium ml-auto">{item.due_reference}</span>
            )}
          </div>
          <p className={`font-serif text-[13px] leading-relaxed text-foreground/95 ${!expanded ? "line-clamp-2" : ""}`}>
            {item.text}
          </p>
          {expanded && draftResponse?.answer ? (
            <div className="mt-3 rounded-md border border-emerald-200/70 bg-emerald-50/50 px-3 py-2.5">
              <p className="text-[9px] uppercase tracking-wider font-semibold text-emerald-800 mb-1">
                Draft answer
              </p>
              <p className="text-[12px] leading-relaxed text-emerald-950/90 whitespace-pre-wrap">
                {draftResponse.answer}
              </p>
            </div>
          ) : null}
        </div>
        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-muted-foreground/70 bg-muted/40 mt-0.5">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {expanded && (
        <div className="px-3.5 pb-3.5 pt-0 mx-3.5 mb-3.5 rounded-lg bg-muted/25 border border-border/40">
          <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground font-semibold pt-3 pb-2">
            Details
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <DetailCard title="Item kind" value={meta.label} hint={meta.description} />
            <DetailCard
              title="Requirement nature"
              value={reqTypeKey.replace(/_/g, " ")}
              hint={REQUIREMENT_TYPE_LABELS[reqTypeKey] ?? "How this item affects scope or deliverables"}
            />
            <DetailCard
              title="Topic area"
              value={CATEGORY_LABELS[catKey]?.split(" — ")[0] ?? catKey.replace(/_/g, " ")}
              hint={CATEGORY_LABELS[catKey] ?? "Thematic grouping for drafting and pricing"}
            />
            <DetailCard
              title="Priority"
              value={priKey.charAt(0).toUpperCase() + priKey.slice(1)}
              hint={PRIORITY_LABELS[priKey] ?? "Priority assigned during extraction"}
            />
            {item.bespoke && (
              <DetailCard
                title="Client-specific"
                value="Yes"
                hint="Unique to this client rather than standard boilerplate."
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function DetailCard({
  title,
  value,
  hint,
}: {
  title: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-md border border-border/50 bg-background/90 px-3 py-2.5">
      <p className="text-[9px] uppercase tracking-wider text-muted-foreground font-medium">{title}</p>
      <p className="text-xs font-semibold text-foreground mt-1 capitalize">{value}</p>
      <p className="text-[10px] text-muted-foreground/90 mt-1 leading-relaxed">{hint}</p>
    </div>
  );
}

