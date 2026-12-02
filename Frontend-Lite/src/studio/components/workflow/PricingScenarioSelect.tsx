import { X } from "lucide-react";
import type { VGPricingOutput } from "@/studio/lib/workflow-types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/studio/components/ui/select";
import { Button } from "@/studio/components/ui/button";
import type { PricingOverrides } from "@/studio/components/workflow/PricingReviewPanel";

const fmt = (v: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(v);

export function PricingScenarioSelect({
  data,
  overrides,
  onOverridesChange,
}: {
  data: VGPricingOutput;
  overrides: PricingOverrides;
  onOverridesChange: (o: PricingOverrides) => void;
}) {
  const planCtx = data.plan_context ?? {};
  const scenarios = data.scenarios ?? [];
  const scnOutputs = data.scenario_outputs ?? {};
  const participants = planCtx.participants;
  const aum = planCtx.expected_aum;
  const contextOk = Boolean(participants && aum && participants > 0 && aum > 0);

  const selectedId = overrides.selected_scenario_id ?? "";
  const aiRecId = data.ai_recommendation?.recommended_scenario_id;

  if (!contextOk || scenarios.length === 0) return null;

  const clearSelection = () => onOverridesChange({});

  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">
          Scenario for draft <span className="text-destructive/80">*</span>
        </span>
        {selectedId ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
            onClick={clearSelection}
          >
            <X className="h-3 w-3 mr-1" />
            Clear
          </Button>
        ) : null}
      </div>

      <Select
        value={selectedId || undefined}
        onValueChange={(id) => onOverridesChange({ selected_scenario_id: id })}
      >
        <SelectTrigger className="h-9 text-sm border-border/80 bg-background">
          <SelectValue placeholder="Choose a scenario…" />
        </SelectTrigger>
        <SelectContent>
          {scenarios.map((s) => {
            const g = scnOutputs[s.id]?.total_vanguard_g;
            const isRec = s.id === aiRecId;
            return (
              <SelectItem key={s.id} value={s.id}>
                <span className={isRec ? "text-violet-700" : undefined}>
                  {s.label}
                  {g != null ? ` · ${fmt(g)}` : ""}
                </span>
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>

      <p className="text-[10px] text-muted-foreground/80 leading-relaxed">
        Required to approve. Not needed for Request Updation.
      </p>
    </div>
  );
}
