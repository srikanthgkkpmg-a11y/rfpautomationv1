import { useState, useRef, useEffect } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/studio/components/ui/sheet";
import { Button } from "@/studio/components/ui/button";
import { Textarea } from "@/studio/components/ui/textarea";
import { AlertTriangle, Sparkles } from "lucide-react";
import { agentsById } from "@/studio/mock/agents";
import type { AgentState, ResearchBrief, RequirementsPacket, VGPricingOutput } from "@/studio/lib/workflow-types";
import { PricingReviewPanel, type PricingOverrides } from "@/studio/components/workflow/PricingReviewPanel";
import { PricingScenarioSelect } from "@/studio/components/workflow/PricingScenarioSelect";
import { PricingAiRecommendation } from "@/studio/components/workflow/PricingAiRecommendation";
import { PricingScenarioUpdations } from "@/studio/components/workflow/PricingScenarioUpdations";
import { DraftReviewPanel } from "@/studio/components/workflow/DraftReviewPanel";
import { ResearchOutputPanel } from "@/studio/components/workflow/ResearchOutputPanel";
import { RequirementsChecklistView } from "@/studio/components/workflow/RequirementsChecklistView";
import { computePricingDrawerWidth, defaultDrawerWidth } from "@/studio/components/workflow/pricingDrawerWidth";

const AGENT_SUBTITLES: Record<string, string> = {
  research:     "Review the research findings before requirements parsing begins",
  requirements: "Review the extracted requirements before pricing analysis",
  pricing:      "Review the pricing model — approve or request adjustments",
  draft:        "Review curated draft output with integrated tone and validation results",
};

const UPDATION_COPY: Record<string, { title: string; placeholder: string }> = {
  research: {
    title: "RFP research updations",
    placeholder:
      "Correct a value, drop an item, reword a section, ask for a lookup, or ask a question — " +
      'e.g. "shorten the summary", "add revenue detail"',
  },
  requirements: {
    title: "Requirements Updations",
    placeholder: "Describe checklist or extraction changes to apply (required for Request Updation)…",
  },
  draft: {
    title: "Draft Updations",
    placeholder: "Describe draft revisions to apply (required for Request Updation)…",
  },
};
export function HitlDrawer({
  agentId,
  rfpId,
  states,
  onClose,
  onApprove,
  onReject,
}: {
  agentId: string | null;
  rfpId: string;
  states: Record<string, AgentState>;
  onClose: () => void;
  onApprove: (notes: string, overrides?: Record<string, unknown>) => void;
  onReject: (notes: string) => void;
}) {
  const [notes, setNotes] = useState("");
  const [pricingOverrides, setPricingOverrides] = useState<PricingOverrides>({});
  const [drawerWidth, setDrawerWidth] = useState(defaultDrawerWidth);
  const isResizing = useRef(false);
  const userResizedRef = useRef(false);

  const agentState = agentId ? states[agentId] : undefined;
  const isPricing = agentId === "pricing";
  const rawPayload = agentState?.interruptPayload ?? "";

  let parsedOutput: Record<string, unknown> | null = null;
  if (rawPayload) {
    try {
      parsedOutput = JSON.parse(rawPayload);
    } catch { /* not JSON */ }
  }

  const pricingScenarioCount =
    isPricing && parsedOutput
      ? ((parsedOutput as VGPricingOutput).scenarios ?? []).length
      : 0;

  useEffect(() => {
    userResizedRef.current = false;
  }, [agentId, pricingScenarioCount]);

  useEffect(() => {
    if (!agentId || userResizedRef.current) return;

    if (isPricing) {
      setDrawerWidth(computePricingDrawerWidth(pricingScenarioCount));
      return;
    }
    setDrawerWidth(defaultDrawerWidth());
  }, [agentId, isPricing, pricingScenarioCount, rawPayload]);

  if (!agentId) return null;

  const agent = agentsById[agentId];
  const subtitle = AGENT_SUBTITLES[agentId] ?? "Review the agent output and decide.";

  const summary = agentState?.outputSummary;
  const isResearch = agentId === "research";
  const isRequirements = agentId === "requirements";
  const isDraft = agentId === "draft";

  // Pricing: approval only allowed when a scenario is explicitly selected
  const pricingSelectedScenario = pricingOverrides.selected_scenario_id ?? null;
  const pricingScenarioIds = isPricing
    ? ((parsedOutput as VGPricingOutput | null)?.scenarios ?? []).map((s) => s.id)
    : [];
  const pricingScenarioValid =
    isPricing && pricingSelectedScenario != null && pricingScenarioIds.includes(pricingSelectedScenario);

  function getResearchQualitySignals(output: Record<string, unknown> | null) {
    if (!output) return null;

    const rawSignals = output.quality_signals;
    const signals = (rawSignals && typeof rawSignals === "object" ? rawSignals : {}) as Record<string, unknown>;
    const rawCitations = Array.isArray(output.citations) ? output.citations : [];

    const trustFromModel = Number(signals.trust_score);
    const evidenceFromModel = Number(signals.evidence_coverage);

    const citationCount = rawCitations.length;
    const citationCoverageHeuristic = Math.min(100, citationCount * 20);
    const trustHeuristic = Math.min(10, Math.max(1, Math.round(citationCount * 1.5)));

    const trustScore = Number.isFinite(trustFromModel) && trustFromModel > 0 ? Math.min(10, Math.max(1, Math.round(trustFromModel))) : trustHeuristic;
    const evidenceCoverage = Number.isFinite(evidenceFromModel) && evidenceFromModel >= 0
      ? Math.min(100, Math.max(0, Math.round(evidenceFromModel)))
      : citationCoverageHeuristic;
    const rationale = String(signals.quality_rationale ?? "").trim();

    return {
      trustScore,
      evidenceCoverage,
      rationale,
      citationCount,
    };
  }

  const qualitySignals = isResearch ? getResearchQualitySignals(parsedOutput) : null;

  const reqPacket: RequirementsPacket | null = isRequirements && parsedOutput ? parsedOutput as RequirementsPacket : null;

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    const onMove = (ev: MouseEvent) => {
      if (!isResizing.current) return;
      userResizedRef.current = true;
      const newW = window.innerWidth - ev.clientX;
      setDrawerWidth(Math.max(320, Math.min(Math.round(window.innerWidth * 0.9), newW)));
    };
    const onUp = () => {
      isResizing.current = false;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleApprove = () => {
    if (notes.trim()) return;
    const approveOverrides: Record<string, unknown> | undefined = isPricing && pricingScenarioValid
      ? { selected_scenario_id: pricingSelectedScenario }
      : undefined;
    onApprove("", approveOverrides);
    setNotes("");
    setPricingOverrides({});
  };

  const handleReject = () => {
    if (!notes.trim()) return;
    onReject(notes.trim());
    setNotes("");
    setPricingOverrides({});
  };

  const hasNotes = Boolean(notes.trim());
  const approveDisabled = hasNotes || (isPricing && !pricingScenarioValid);
  const rejectDisabled = !hasNotes;
  const updationCopy = UPDATION_COPY[agentId] ?? {
    title: "Request Updations",
    placeholder: "Describe revisions to apply (required for Request Updation)…",
  };

  return (
    <Sheet open={!!agentId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full max-w-none p-0 flex flex-col" style={{ maxWidth: drawerWidth, minWidth: 320 }}>
        <div
          className="absolute left-0 top-0 bottom-0 w-3 cursor-ew-resize hover:bg-primary/10 transition-colors z-10"
          onMouseDown={startResize}
        />
        <SheetHeader className="p-5 border-b border-border space-y-1">
          <SheetTitle className="font-serif text-lg">
            {agent?.name ?? agentId} — Review
          </SheetTitle>
          <SheetDescription className="text-xs">{subtitle}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">

          {/* Summary — hidden for agents that render a detailed panel below */}
          {!isResearch && !isPricing && !isRequirements && !isDraft && summary ? (
            <Section title="Summary">
              <div className="rounded-md border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card px-4 py-3.5">
                <div className="mb-2 flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-primary font-semibold">
                  <Sparkles className="h-3.5 w-3.5" />
                  Key Takeaways
                </div>
                <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{summary}</p>
              </div>
            </Section>
          ) : !isResearch && !isPricing && !isRequirements && !isDraft && !summary ? (
            <div className="rounded-sm border border-dashed border-border px-3 py-6 text-center text-[11px] text-muted-foreground/60 italic">
              Output summary will appear once the agent completes its current step.
            </div>
          ) : null}

          {/* ── Research ─────────────────────────────────────────────── */}
          {isResearch && parsedOutput && (
            <ResearchOutputPanel data={parsedOutput as ResearchBrief} />
          )}

          {/* ── Requirements ─────────────────────────────────────────── */}
          {isRequirements && parsedOutput && (
            <RequirementsChecklistView data={reqPacket!} />
          )}

          {/* ── Pricing ──────────────────────────────────────────────── */}
          {isPricing && parsedOutput && (
              <PricingReviewPanel
                data={parsedOutput as VGPricingOutput}
                highlightScenarioId={pricingOverrides.selected_scenario_id}
                panelResetKey={`${rfpId}-${rawPayload.length}-${(parsedOutput as VGPricingOutput).revision_history?.length ?? 0}`}
              />
          )}

          {/* ── Draft ────────────────────────────────────────────────── */}
          {isDraft && parsedOutput && (
            <DraftReviewPanel
              rfpId={rfpId}
              showDownloadBar
              data={parsedOutput as Record<string, unknown>}
              title="RFP Response Draft"
            />
          )}

          {isPricing && parsedOutput && (
            <PricingAiRecommendation
              data={parsedOutput as VGPricingOutput}
              overrides={pricingOverrides}
              onOverridesChange={setPricingOverrides}
              resetKey={`${agentId}-${rawPayload.length}`}
            />
          )}

          {isPricing ? (
            <PricingScenarioUpdations value={notes} onChange={setNotes} />
          ) : (
            <Section title={updationCopy.title}>
              <Textarea
                placeholder={updationCopy.placeholder}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="bg-background min-h-[90px] text-sm resize-none"
              />
            </Section>
          )}

          {isPricing && parsedOutput && (
            <PricingScenarioSelect
              data={parsedOutput as VGPricingOutput}
              overrides={pricingOverrides}
              onOverridesChange={setPricingOverrides}
            />
          )}

          <div className="flex items-start gap-2 text-xs text-muted-foreground bg-accent/5 border border-accent/20 rounded-sm px-2.5 py-2">
            <AlertTriangle className="h-3.5 w-3.5 mt-0.5 flex-shrink-0 text-accent" />
            <span>
              {isPricing
                ? "Clear scenario updations to approve. Select a scenario before approving — Request Updation uses the notes above."
                : hasNotes
                  ? `Clear ${updationCopy.title.toLowerCase()} to approve, or use Request Updation to send revision instructions.`
                  : `Approve to release the agent, or add ${updationCopy.title.toLowerCase()} and use Request Updation for changes.`}
            </span>
          </div>
        </div>

        <div className="border-t border-border p-4 flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          <Button
            variant="outline"
            size="sm"
            disabled={rejectDisabled}
            className="border-destructive/30 text-destructive hover:bg-destructive/5"
            onClick={handleReject}
          >
            Request Updation
          </Button>
          <Button
            size="sm"
            className="bg-primary hover:bg-primary-hover"
            disabled={approveDisabled}
            onClick={handleApprove}
          >
            Approve &amp; Release
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1.5">{title}</div>
      {children}
    </div>
  );
}