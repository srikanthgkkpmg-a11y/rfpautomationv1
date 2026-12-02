import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Info,
  Layers,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import type { VGPricingOutput, VGScenarioInput, VGScenarioOutput, VGFeeConfig } from "@/studio/lib/workflow-types";
import { pricingGridColumns, pricingGridMinWidth } from "@/studio/components/workflow/pricingDrawerWidth";
import { PricingRevisionHistory } from "@/studio/components/workflow/PricingRevisionHistory";

export type PricingOverrides = {
  selected_scenario_id?: string;
};

const fmt = (v: number) =>
  v == null || isNaN(v)
    ? "—"
    : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(v);

const fmtFull = (v: number) =>
  v == null || isNaN(v)
    ? "—"
    : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

const SCENARIO_THEME: Record<
  string,
  { header: string; cell: string; value: string }
> = {
  low: {
    header: "bg-emerald-50/90 text-success border-t-success/80",
    cell: "bg-emerald-50/25",
    value: "text-emerald-900/90",
  },
  medium: {
    header: "bg-slate-50 text-slate-800 border-t-slate-400/70",
    cell: "bg-slate-50/40",
    value: "text-slate-900",
  },
  high: {
    header: "bg-amber-50/80 text-amber-950 border-t-accent/90",
    cell: "bg-amber-50/30",
    value: "text-amber-950/90",
  },
};
const themeFor = (id: string) =>
  SCENARIO_THEME[id] ?? {
    header: "bg-orange-50/70 text-orange-950 border-t-orange-400/60",
    cell: "bg-orange-50/20",
    value: "text-orange-950/90",
  };

const selectedHeaderClass =
  "!border-t-primary border-t-[4px] bg-primary/10 ring-2 ring-inset ring-primary/35 shadow-sm";
const selectedCellClass =
  "bg-primary/[0.12] ring-1 ring-inset ring-primary/30 relative z-[1]";

export function PricingReviewPanel({
  data,
  panelResetKey,
  highlightScenarioId,
}: {
  data: VGPricingOutput;
  panelResetKey?: string;
  /** Overrides data.selected_scenario_id during HITL selection */
  highlightScenarioId?: string | null;
}) {
  const planCtx = data.plan_context ?? {};
  const feeConfig = data.fee_config ?? ({} as VGFeeConfig);
  const scenarios = data.scenarios ?? [];
  const scnOutputs = data.scenario_outputs ?? {};
  const valErrors = data.validation_errors ?? [];
  const revisionHistory = data.revision_history ?? [];
  const selectedScenarioId = highlightScenarioId ?? data.selected_scenario_id ?? null;
  const selectedScenario = scenarios.find((s) => s.id === selectedScenarioId);

  const participants = planCtx.participants;
  const aum = planCtx.expected_aum;
  const contextOk = Boolean(participants && aum && participants > 0 && aum > 0);

  return (
    <div className="space-y-6">
      {valErrors.length > 0 && (
        <div className="rounded-lg border border-rose-200 bg-rose-50/90 px-4 py-3 space-y-1 shadow-sm">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-rose-700 uppercase tracking-wider">
            <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
            Revision not applied
          </div>
          {valErrors.map((e, i) => (
            <p key={i} className="text-xs text-rose-700 leading-relaxed pl-5">{e}</p>
          ))}
        </div>
      )}

      {/* Plan context */}
      <div className="rounded-xl border border-border/80 bg-gradient-to-br from-slate-50/90 via-background to-background shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border/60 bg-muted/30">
          <div className="flex items-center gap-2">
            <Building2 className="h-3.5 w-3.5 text-primary" />
            <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
              Plan Overview
            </span>
          </div>
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <MetricCard
            icon={Building2}
            label="Company"
            value={planCtx.company_name || "—"}
            className="sm:col-span-2"
          />
          <MetricCard
            icon={Users}
            label="Plan Participants"
            value={participants != null ? participants.toLocaleString() : "Not found"}
            missing={!participants}
          />
          <MetricCard
            icon={Wallet}
            label="Avg Balance / Participant"
            value={planCtx.avg_participant_balance != null ? fmt(planCtx.avg_participant_balance) : "Not found"}
            missing={!planCtx.avg_participant_balance}
          />
          <MetricCard
            icon={TrendingUp}
            label={planCtx.aum_derived ? "Expected AUM (derived)" : "Expected AUM"}
            value={aum != null ? fmt(aum) : "Not found"}
            missing={!aum}
            highlight
            className="sm:col-span-2"
          />
        </div>
        {(planCtx.missing_fields ?? []).length > 0 && (
          <div className="mx-4 mb-4 flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
            Missing: {planCtx.missing_fields!.join(", ")}
          </div>
        )}
      </div>

      {/* Pricing details + calculator */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-3.5 w-3.5 text-primary" />
          <span className="font-serif text-sm font-semibold text-foreground/85 tracking-tight">
            Pricing Details
          </span>
        </div>

        <div className="rounded-lg border border-border/70 bg-card px-4 py-3.5 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-2 mb-3">
            <span className="font-serif text-sm font-semibold text-foreground tracking-tight">
              Fee Rates &amp; Basis Points
            </span>
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground ml-auto font-sans">
              <Info className="h-3 w-3" />
              Editable via Scenario Updations
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            <FeeChip label="Fund Fee" value={`${feeConfig.fund_fee_bps ?? 7} bps`} />
            <FeeChip label="Advice Fee" value={`${feeConfig.advice_fee_bps ?? 15} bps`} />
            <FeeChip label="Fund Discount" value={`${feeConfig.fund_discount_pct ?? 5}%`} />
            <FeeChip label="Advice Discount" value={`${feeConfig.advice_discount_pct ?? 7}%`} />
          </div>
        </div>

        {selectedScenario && (
          <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2.5">
            <CheckCircle2 className="h-4 w-4 text-primary flex-shrink-0" />
            <span className="text-sm text-foreground">
              Selected case:{" "}
              <span className="font-semibold text-primary">{selectedScenario.label}</span>
            </span>
          </div>
        )}

        {contextOk && scenarios.length > 0 ? (
          <div className="rounded-lg border border-border/70 bg-card overflow-x-auto shadow-[var(--shadow-card)] font-sans">
            <div
              className="min-w-full"
              style={{ minWidth: pricingGridMinWidth(scenarios.length) }}
            >
            <div
              className="grid border-b border-border/60"
              style={{ gridTemplateColumns: pricingGridColumns(scenarios.length) }}
            >
              <div className="px-4 py-3.5 bg-muted/30">
                <span className="font-serif text-sm font-semibold text-foreground/80 tracking-tight">
                  Line item
                </span>
              </div>
              {scenarios.map((s) => {
                const t = themeFor(s.id);
                const isSelected = s.id === selectedScenarioId;
                return (
                  <div
                    key={s.id}
                    className={`px-3 py-3.5 text-center border-l border-border/40 border-t-[3px] ${t.header} ${
                      isSelected ? selectedHeaderClass : ""
                    }`}
                  >
                    <div className="font-serif text-sm font-semibold tracking-tight">{s.label}</div>
                    {isSelected && (
                      <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                        <CheckCircle2 className="h-3 w-3" />
                        Selected
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <CalcSection label="Scenario inputs" hint="Editable via Scenario Updations" />
            <CalcRow label="Vanguard Fund %" scenarios={scenarios} selectedScenarioId={selectedScenarioId} field="vanguard_fund_pct" format={(v) => `${v}%`} />
            <CalcRow label="Relationship Discount %" scenarios={scenarios} selectedScenarioId={selectedScenarioId} field="relationship_discount_pct" format={(v) => `${v}%`} />
            <CalcRow label="Anticipated Advice Adoption" scenarios={scenarios} selectedScenarioId={selectedScenarioId} field="advice_adoption_pct" format={(v) => `${v}%`} />
            <CalcRow label="Fixed Fee / Plan" scenarios={scenarios} selectedScenarioId={selectedScenarioId} field="fixed_fee" format={fmt} />
            <CalcRow label="Base Price / Participant" scenarios={scenarios} selectedScenarioId={selectedScenarioId} field="base_price_per_participant" format={fmtFull} />

            <CalcSection label="Calculated outputs" />
            <OutputRow code="A" title="Price for the Plan" field="price_a" outputs={scnOutputs} scenarios={scenarios} selectedScenarioId={selectedScenarioId} formula="Fixed Fee + Base Price × Participants" />
            <OutputRow code="B" title="Relationship Discount" field="discount_b" outputs={scnOutputs} scenarios={scenarios} selectedScenarioId={selectedScenarioId} formula="A × Relationship Discount %" />
            <OutputRow code="H" title="Fees from Vanguard Funds" field="fees_h" outputs={scnOutputs} scenarios={scenarios} selectedScenarioId={selectedScenarioId} formula="Fund bps ÷ 10,000 × AUM × Vanguard Fund %" />
            <OutputRow code="C" title="Fund Fee Discount" field="discount_c" outputs={scnOutputs} scenarios={scenarios} selectedScenarioId={selectedScenarioId} formula="H × Fund Discount %" />
            <OutputRow code="I" title="Fees from Advice" field="fees_i" outputs={scnOutputs} scenarios={scenarios} selectedScenarioId={selectedScenarioId} formula="Advice bps ÷ 10,000 × AUM × Advice Adoption %" />
            <OutputRow code="D" title="Advice Fee Discount" field="discount_d" outputs={scnOutputs} scenarios={scenarios} selectedScenarioId={selectedScenarioId} formula="I × Advice Discount %" />
            <OutputRow code="E" title="Total Discounts" field="total_discounts_e" outputs={scnOutputs} scenarios={scenarios} selectedScenarioId={selectedScenarioId} formula="B + C + D" />
            <OutputRow code="F" title="Net Plan Cost" field="net_price_f" outputs={scnOutputs} scenarios={scenarios} selectedScenarioId={selectedScenarioId} formula="A − E" tone="success" />
            <OutputRow code="G" title="Total to Vanguard" field="total_vanguard_g" outputs={scnOutputs} scenarios={scenarios} selectedScenarioId={selectedScenarioId} formula="H + I + F" tone="primary" />
            </div>
          </div>
        ) : !contextOk ? (
          <div className="rounded-xl border border-dashed border-amber-300/60 bg-amber-50/50 px-4 py-8 text-center text-sm text-amber-800">
            Calculator unavailable — plan participants and expected AUM are required.
          </div>
        ) : null}
      </div>

      {revisionHistory.length > 0 && (
        <PricingRevisionHistory history={revisionHistory} resetKey={panelResetKey} />
      )}

    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  missing,
  highlight,
  className = "",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  missing?: boolean;
  highlight?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`rounded-lg border px-3.5 py-3 transition-colors ${
        highlight
          ? "border-primary/25 bg-primary/5"
          : missing
            ? "border-amber-200/70 bg-amber-50/50"
            : "border-border/60 bg-background/80"
      } ${className}`}
    >
      <div className="flex items-center gap-2 mb-1.5">
        <Icon className={`h-3.5 w-3.5 ${highlight ? "text-primary" : "text-muted-foreground"}`} />
        <span className="text-[11px] tracking-wide text-muted-foreground font-medium">{label}</span>
      </div>
      <div
        className={`text-base font-semibold tabular-nums tracking-tight ${
          missing ? "text-amber-700" : highlight ? "text-primary" : "text-foreground"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function FeeChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border/60 bg-muted/20 px-3 py-2.5">
      <div className="text-[11px] text-muted-foreground font-medium tracking-wide">{label}</div>
      <div className="font-serif text-base font-semibold text-foreground mt-0.5 tabular-nums tracking-tight">
        {value}
      </div>
    </div>
  );
}

function CalcSection({ label, hint }: { label: string; hint?: string }) {
  return (
    <div className="px-4 py-2.5 bg-muted/25 border-t border-border/50 flex items-center justify-between gap-2">
      <span className="font-serif text-xs font-semibold text-foreground/75 tracking-tight">{label}</span>
      {hint ? (
        <span className="flex items-center gap-1 text-[11px] text-muted-foreground shrink-0 font-sans">
          <Info className="h-3 w-3 opacity-60" />
          {hint}
        </span>
      ) : null}
    </div>
  );
}

function LineItemCell({
  children,
  formula,
  tone,
}: {
  children: React.ReactNode;
  formula?: string;
  tone?: "success" | "primary" | "default";
}) {
  const titleCls =
    tone === "success"
      ? "text-success"
      : tone === "primary"
        ? "text-primary"
        : "text-foreground/85";

  return (
    <div className="px-4 py-2.5 bg-muted/[0.08]">
      <div className={`font-serif text-[13px] font-semibold leading-snug tracking-tight ${titleCls}`}>
        {children}
      </div>
      {formula ? (
        <p className="mt-1.5 text-xs italic text-muted-foreground leading-relaxed font-sans">
          ({formula})
        </p>
      ) : null}
    </div>
  );
}

function CalcRow({
  label,
  scenarios,
  selectedScenarioId,
  field,
  format,
}: {
  label: string;
  scenarios: VGScenarioInput[];
  selectedScenarioId?: string | null;
  field: keyof VGScenarioInput;
  format: (v: number) => string;
}) {
  return (
    <div
      className="grid border-t border-border/40"
      style={{ gridTemplateColumns: pricingGridColumns(scenarios.length) }}
    >
      <LineItemCell>{label}</LineItemCell>
      {scenarios.map((s) => {
        const t = themeFor(s.id);
        const isSelected = s.id === selectedScenarioId;
        return (
          <div
            key={s.id}
            className={`px-3 py-2.5 text-right text-[13px] tabular-nums font-semibold border-l border-border/35 font-sans tracking-tight ${t.cell} ${t.value} ${
              isSelected ? selectedCellClass : ""
            }`}
          >
            {format(Number(s[field]))}
          </div>
        );
      })}
    </div>
  );
}

function OutputRow({
  code,
  title,
  field,
  outputs,
  scenarios,
  selectedScenarioId,
  formula,
  tone,
}: {
  code: string;
  title: string;
  field: keyof VGScenarioOutput;
  outputs: Record<string, VGScenarioOutput>;
  scenarios: VGScenarioInput[];
  selectedScenarioId?: string | null;
  formula: string;
  tone?: "success" | "primary";
}) {
  const rowBg =
    tone === "success"
      ? "bg-success/[0.04]"
      : tone === "primary"
        ? "bg-primary/[0.035]"
        : "";

  const titleCls =
    tone === "success"
      ? "text-success"
      : tone === "primary"
        ? "text-primary"
        : "text-foreground/85";

  const codeCls =
    tone === "success"
      ? "text-success/90"
      : tone === "primary"
        ? "text-primary/90"
        : "text-foreground/65";

  return (
    <div
      className={`grid border-t border-border/40 ${rowBg}`}
      style={{ gridTemplateColumns: pricingGridColumns(scenarios.length) }}
    >
      <LineItemCell formula={formula} tone={tone ?? "default"}>
        <span className={titleCls}>{title}</span>
        <span className={`font-serif font-semibold tabular-nums ${codeCls}`}> ({code})</span>
      </LineItemCell>
      {scenarios.map((s) => {
        const o = outputs[s.id];
        const v = o ? Number(o[field]) : null;
        const t = themeFor(s.id);
        const isSelected = s.id === selectedScenarioId;
        return (
          <div
            key={s.id}
            className={`px-3 py-2.5 text-right tabular-nums border-l border-border/35 text-[13px] font-sans tracking-tight ${t.cell} ${
              isSelected ? selectedCellClass : ""
            } ${
              tone === "success"
                ? "font-bold text-success"
                : tone === "primary"
                  ? "font-bold text-primary"
                  : `font-semibold ${t.value}`
            }`}
          >
            {v != null ? fmtFull(v) : "—"}
          </div>
        );
      })}
    </div>
  );
}
