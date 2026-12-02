import { Download, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/studio/components/ui/button";
import type { DraftReviewPacket, SectionDocument, SectionQaPair, DraftPricingTable } from "@/studio/lib/workflow-types";
import { downloadRfpDraft } from "@/studio/lib/api";
import { DOC_ACTION_BTN } from "@/studio/lib/docActionButtonStyles";
import { DraftPricingTablePanel } from "@/studio/components/workflow/DraftPricingTablePanel";

const SECTION_LABELS: Record<string, string> = {
  executive_summary: "Executive Summary",
  firm_overview: "Firm Overview",
  technology_platform: "Technology Platform",
  service_model: "Service Model",
  fee_structure: "Fee Structure & Pricing",
  compliance_approach: "Compliance Approach",
  implementation_plan: "Implementation Plan",
};

const SECTION_ORDER = [
  "executive_summary",
  "firm_overview",
  "technology_platform",
  "service_model",
  "fee_structure",
  "compliance_approach",
  "implementation_plan",
];

function orderedSections(sections: Record<string, string>): [string, string][] {
  const entries = Object.entries(sections);
  const rank = new Map(SECTION_ORDER.map((k, i) => [k, i]));
  return entries.sort(([a], [b]) => {
    const ra = rank.get(a) ?? 999;
    const rb = rank.get(b) ?? 999;
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b);
  });
}

function RfpDraftContent({
  sections,
  sectionDocuments,
  pricingTable,
}: {
  sections: Record<string, string>;
  sectionDocuments?: Record<string, SectionDocument>;
  pricingTable?: DraftPricingTable | null;
}) {
  const keys = sectionDocuments
    ? SECTION_ORDER.filter((k) => sectionDocuments[k])
    : orderedSections(sections).map(([k]) => k);

  if (keys.length === 0 && !pricingTable?.rows?.length) {
    return (
      <div className="rounded-xl border border-dashed border-border/80 px-6 py-12 text-center text-sm text-muted-foreground">
        No draft sections available yet.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border/50 bg-gradient-to-b from-background via-background to-muted/10 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-border/40 bg-muted/15">
        <p className="font-serif text-base font-semibold text-foreground">RFP Response Document</p>
        <p className="text-xs text-muted-foreground mt-0.5">
          Full proposal with section narratives, Q&amp;A responses, and approved pricing.
        </p>
      </div>

      <div className="divide-y divide-border/40">
        {keys.map((key, idx) => {
          const label = SECTION_LABELS[key] ?? key.replace(/_/g, " ");
          const doc = sectionDocuments?.[key];
          const narrative = doc?.narrative ?? sections[key] ?? "";
          const qaPairs = doc?.qa_pairs ?? [];
          const isFee = key === "fee_structure";

          return (
            <section key={key} className="px-6 py-6 sm:px-8">
              <div className="flex items-baseline gap-3 mb-4">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold tabular-nums flex-shrink-0">
                  {idx + 1}
                </span>
                <h3 className="font-serif text-[16px] font-semibold text-foreground tracking-tight">{label}</h3>
              </div>

              {narrative.trim() ? (
                <div className="text-[13.5px] leading-[1.8] text-foreground/92 whitespace-pre-wrap pl-10 mb-5">
                  {narrative}
                </div>
              ) : null}

              {isFee && pricingTable?.rows?.length ? (
                <div className="pl-10 mb-5">
                  <DraftPricingTablePanel data={pricingTable} embedded />
                </div>
              ) : null}

              {qaPairs.length > 0 ? (
                <div className="pl-10 space-y-3">
                  {qaPairs.map((qa) => (
                    <QaBlock key={qa.item_id} qa={qa} />
                  ))}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function QaBlock({ qa }: { qa: SectionQaPair }) {
  return (
    <div className="rounded-xl border border-border/50 bg-background overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="px-4 py-3 bg-gradient-to-r from-muted/30 to-transparent border-b border-border/30">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className="text-[10px] font-mono font-semibold text-primary bg-primary/8 px-2 py-0.5 rounded-md">
            {qa.item_id}
          </span>
        </div>
        <p className="font-serif text-[13px] font-medium text-foreground leading-relaxed">{qa.question}</p>
      </div>
      <div className="px-4 py-3.5 border-l-[3px] border-l-emerald-500/70 ml-0">
        <p className="text-[10px] uppercase tracking-wider font-semibold text-emerald-800/90 mb-1.5">Response</p>
        <p className="text-[13px] leading-[1.75] text-foreground/90 whitespace-pre-wrap">{qa.answer}</p>
      </div>
    </div>
  );
}

export function DraftReviewPanel({
  data,
  title,
  subtitle,
  rfpId,
  showDownloadBar = false,
}: {
  data: DraftReviewPacket | Record<string, unknown>;
  title?: string;
  subtitle?: string;
  rfpId?: string;
  showDownloadBar?: boolean;
}) {
  const [downloadingDocx, setDownloadingDocx] = useState(false);
  const packet = data as DraftReviewPacket;
  const sections = packet.draft_sections ?? packet.draft_generation ?? {};
  const sectionDocuments = packet.section_documents;
  const pricingTable = packet.pricing_table;

  const hasDraft = Object.keys(sections).length > 0 || !!sectionDocuments;

  const handleDownloadDocx = async () => {
    if (!rfpId || downloadingDocx) return;
    setDownloadingDocx(true);
    try {
      await downloadRfpDraft(rfpId);
    } finally {
      setDownloadingDocx(false);
    }
  };

  if (!hasDraft) {
    return (
      <div className="rounded-lg border border-dashed border-border/80 px-4 py-10 text-center text-sm text-muted-foreground">
        No draft content available yet.
      </div>
    );
  }

  const downloadBar =
    showDownloadBar && rfpId ? (
      <div className="flex flex-wrap items-center gap-2 mb-5 pb-4 border-b border-border/40">
        <Button
          type="button"
          variant="soft"
          size="sm"
          className={DOC_ACTION_BTN}
          disabled={downloadingDocx}
          onClick={() => void handleDownloadDocx()}
        >
          {downloadingDocx ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          Download DOCX
        </Button>
      </div>
    ) : null;

  return (
    <article className="rounded-lg border border-border/70 bg-background shadow-[var(--shadow-card)] overflow-hidden">
      {(title || subtitle) && (
        <header className="px-6 pt-6 pb-4 border-b border-border/50 bg-muted/10">
          {title ? (
            <h2 className="font-serif text-lg font-semibold tracking-tight text-foreground">{title}</h2>
          ) : null}
          {subtitle ? <p className="text-xs text-muted-foreground mt-1">{subtitle}</p> : null}
        </header>
      )}

      <div className="px-6 py-7 sm:px-8 sm:py-8 max-w-none">
        {downloadBar}
        <RfpDraftContent
          sections={sections}
          sectionDocuments={sectionDocuments}
          pricingTable={pricingTable}
        />
      </div>
    </article>
  );
}
