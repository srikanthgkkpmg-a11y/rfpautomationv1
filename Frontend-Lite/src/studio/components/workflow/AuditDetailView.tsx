import type { ReactNode } from "react";
import type { AuditEntry } from "@/studio/lib/workflow-types";
import { stageCompactName } from "@/studio/lib/auditTrailUtils";

function DetailBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/90">{title}</p>
      {children}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value?: string | number | null }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="flex gap-2 text-[11px] leading-snug">
      <span className="w-28 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-foreground/90 break-words">{String(value)}</span>
    </div>
  );
}

function BulletList({ items, limit = 6 }: { items: string[]; limit?: number }) {
  const shown = items.filter(Boolean).slice(0, limit);
  if (shown.length === 0) return null;
  return (
    <ul className="space-y-1 text-[11px] text-foreground/85 list-disc pl-4">
      {shown.map((item, i) => (
        <li key={i} className="leading-snug">
          {item}
        </li>
      ))}
      {items.length > limit ? (
        <li className="list-none pl-0 text-muted-foreground italic">+ {items.length - limit} more</li>
      ) : null}
    </ul>
  );
}

function findingValue(f: unknown): string {
  if (!f || typeof f !== "object") return "";
  const v = (f as { value?: string }).value;
  return v?.trim() || "";
}

function renderRequirements(data: Record<string, unknown>) {
  const quality = (data.quality || {}) as Record<string, unknown>;
  const items = Array.isArray(data.line_items) ? data.line_items : [];
  const questions = items.filter((i) => (i as { item_type?: string }).item_type === "question");
  const sample = questions.slice(0, 4).map((q) => {
    const item = q as { item_id?: string; text?: string };
    const id = item.item_id ? `${item.item_id}: ` : "";
    return `${id}${(item.text || "").slice(0, 120)}${(item.text || "").length > 120 ? "…" : ""}`;
  });

  return (
    <>
      <DetailBlock title="Checklist overview">
        <DetailRow label="Summary" value={data.summary as string} />
        <DetailRow label="Total items" value={data.total_items as number} />
        <DetailRow label="Questions" value={data.question_count as number} />
        <DetailRow label="Requirements" value={data.requirement_count as number} />
        <DetailRow label="Instructions" value={data.submission_instruction_count as number} />
        <DetailRow label="Sections" value={Array.isArray(data.sections) ? (data.sections as string[]).join(", ") : undefined} />
      </DetailBlock>
      {(quality.coverage_pct != null || quality.verified_count != null) && (
        <DetailBlock title="Quality">
          <DetailRow label="Source verified" value={quality.verified_count as number} />
          <DetailRow label="Coverage" value={quality.coverage_pct != null ? `${quality.coverage_pct}%` : undefined} />
        </DetailBlock>
      )}
      {sample.length > 0 && (
        <DetailBlock title="Sample questions">
          <BulletList items={sample} limit={4} />
        </DetailBlock>
      )}
    </>
  );
}

function renderResearch(data: Record<string, unknown>) {
  const cls = (data.rfp_classification || {}) as Record<string, unknown>;
  return (
    <>
      <DetailBlock title="Research brief">
        <DetailRow label="Company" value={data.company_name as string} />
        <DetailRow label="Summary" value={data.summary as string} />
        <DetailRow label="Industry" value={findingValue(data.industry)} />
        <DetailRow label="Participants" value={findingValue(data.plan_participants)} />
        <DetailRow label="Plan assets" value={findingValue(data.plan_assets)} />
        <DetailRow
          label="Deal type"
          value={[cls.deal_type, cls.complexity].filter(Boolean).join(" · ") || undefined}
        />
      </DetailBlock>
      {Array.isArray(data.key_risks) && (data.key_risks as string[]).length > 0 && (
        <DetailBlock title="Key risks">
          <BulletList items={data.key_risks as string[]} />
        </DetailBlock>
      )}
      {Array.isArray(data.key_opportunities) && (data.key_opportunities as string[]).length > 0 && (
        <DetailBlock title="Opportunities">
          <BulletList items={data.key_opportunities as string[]} />
        </DetailBlock>
      )}
    </>
  );
}

function renderPricing(data: Record<string, unknown>) {
  const ai = (data.ai_recommendation || {}) as Record<string, unknown>;
  const outputs = (data.scenario_outputs || {}) as Record<string, Record<string, unknown>>;
  const scenarios = Array.isArray(data.scenarios) ? data.scenarios : [];
  const scenarioLines = scenarios.slice(0, 4).map((s) => {
    const row = s as { id?: string; label?: string };
    const id = row.id || "";
    const label = row.label || id || "Scenario";
    const out = id ? outputs[id] : undefined;
    const price = out?.net_price_f != null ? ` — $${Number(out.net_price_f).toFixed(2)}/participant` : "";
    return `${label}${price}`;
  });
  const highlights = Array.isArray(ai.scenario_highlights) ? (ai.scenario_highlights as string[]) : [];

  return (
    <>
      <DetailBlock title="Pricing model">
        <DetailRow label="Summary" value={data.summary as string} />
        <DetailRow label="Recommended" value={(ai.recommended_scenario_id || data.selected_scenario_id) as string} />
        <DetailRow label="Confidence" value={ai.confidence as string} />
        <DetailRow label="Headline" value={ai.headline as string} />
        <DetailRow label="Rationale" value={ai.rationale as string} />
      </DetailBlock>
      {scenarioLines.length > 0 && (
        <DetailBlock title="Scenarios">
          <BulletList items={scenarioLines} limit={4} />
        </DetailBlock>
      )}
      {highlights.length > 0 && (
        <DetailBlock title="Highlights">
          <BulletList items={highlights} limit={4} />
        </DetailBlock>
      )}
    </>
  );
}

function renderDraft(data: Record<string, unknown>) {
  const validation = (data.validation || {}) as Record<string, unknown>;
  const sections = data.draft_sections || data.draft_narrative;
  const sectionNames =
    sections && typeof sections === "object" ? Object.keys(sections as object).join(", ") : "";
  const responses = Array.isArray(data.requirement_responses) ? data.requirement_responses : [];

  return (
    <>
      <DetailBlock title="Draft output">
        <DetailRow label="Ready to submit" value={validation.ready_to_submit != null ? (validation.ready_to_submit ? "Yes" : "No") : undefined} />
        <DetailRow label="Coverage score" value={validation.coverage_score as number} />
        <DetailRow label="Tone score" value={validation.tone_score as number} />
        <DetailRow label="Checklist score" value={validation.requirement_coverage_score as number} />
        <DetailRow label="Sections" value={sectionNames || undefined} />
        <DetailRow label="Q&A answers" value={responses.length || undefined} />
        <DetailRow label="Assessment" value={validation.summary as string} />
      </DetailBlock>
      {validation.overall_assessment && (
        <DetailBlock title="Validation notes">
          <p className="text-[11px] leading-relaxed text-foreground/85">{String(validation.overall_assessment)}</p>
        </DetailBlock>
      )}
    </>
  );
}

function renderGeneric(data: Record<string, unknown>) {
  const rows = Object.entries(data)
    .filter(([, v]) => v != null && typeof v !== "object")
    .slice(0, 12);

  if (rows.length === 0) {
    return <p className="text-[11px] text-muted-foreground italic">Structured output available — expand raw view below.</p>;
  }

  return (
    <DetailBlock title="Summary">
      {rows.map(([key, value]) => (
        <DetailRow key={key} label={key.replace(/_/g, " ")} value={String(value).slice(0, 240)} />
      ))}
    </DetailBlock>
  );
}

function detectPayloadType(data: unknown, entry: AuditEntry): string {
  if (!data || typeof data !== "object") return "text";
  const d = data as Record<string, unknown>;
  if (Array.isArray(d.line_items) || d.question_count != null) return "requirements";
  if (d.company_name != null && (d.financial_signals != null || d.recent_news != null || d.summary != null)) {
    return "research";
  }
  if (d.scenarios != null || d.ai_recommendation != null || d.pricing_calculator != null) return "pricing";
  if (d.validation != null || d.draft_sections != null || d.requirement_responses != null) return "draft";
  return stageCompactName(entry.fromAgentId === "human" ? entry.toAgentId : entry.fromAgentId) || "generic";
}

export function AuditDetailView({ entry, full }: { entry: AuditEntry; full: string }) {
  const trimmed = full.trim();

  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    return (
      <div className="mt-2 rounded-md border border-border/15 bg-background/30 backdrop-blur-sm p-3 ring-1 ring-inset ring-foreground/[0.03]">
        <p className="text-[11px] leading-relaxed whitespace-pre-wrap text-foreground/85">{trimmed}</p>
      </div>
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return (
      <div className="mt-2 rounded-md border border-border/15 bg-background/30 p-3">
        <p className="text-[11px] whitespace-pre-wrap text-foreground/85">{trimmed}</p>
      </div>
    );
  }

  if (!parsed || typeof parsed !== "object") {
    return null;
  }

  const payloadType = detectPayloadType(parsed, entry);
  const data = parsed as Record<string, unknown>;

  return (
    <div className="mt-2 space-y-3 rounded-md border border-border/15 bg-background/30 backdrop-blur-sm p-3 ring-1 ring-inset ring-foreground/[0.03]">
      {payloadType === "requirements" && renderRequirements(data)}
      {payloadType === "research" && renderResearch(data)}
      {payloadType === "pricing" && renderPricing(data)}
      {payloadType === "draft" && renderDraft(data)}
      {!["requirements", "research", "pricing", "draft"].includes(payloadType) && renderGeneric(data)}
    </div>
  );
}
