import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Lightbulb,
  Sparkles,
  TrendingUp,
  Wand2,
} from "lucide-react";
import { Button } from "@/studio/components/ui/button";
import type { VGPricingOutput } from "@/studio/lib/workflow-types";
import type { PricingOverrides } from "@/studio/components/workflow/PricingReviewPanel";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/studio/components/ui/collapsible";

export function PricingAiRecommendation({
  data,
  overrides,
  onOverridesChange,
  resetKey,
}: {
  data: VGPricingOutput;
  overrides: PricingOverrides;
  onOverridesChange: (o: PricingOverrides) => void;
  resetKey?: string;
}) {
  const rec = data.ai_recommendation;
  const scenarios = data.scenarios ?? [];
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [resetKey]);

  if (!rec || scenarios.length === 0) return null;

  const recommended = scenarios.find((s) => s.id === rec.recommended_scenario_id);
  const isSelected = overrides.selected_scenario_id === rec.recommended_scenario_id;

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="rounded-lg border border-violet-200/60 bg-violet-50/30 overflow-hidden">
        <CollapsibleTrigger className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left hover:bg-violet-50/50 transition-colors">
          <Sparkles className="h-3.5 w-3.5 text-violet-600 flex-shrink-0" />
          {open ? (
            <ChevronDown className="h-3 w-3 text-violet-500 flex-shrink-0" />
          ) : (
            <ChevronRight className="h-3 w-3 text-violet-500 flex-shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <span className="text-[11px] font-semibold text-violet-900">AI Recommendation</span>
            {!open && (
              <p className="text-[11px] text-violet-800/75 mt-0.5 truncate">{rec.headline}</p>
            )}
          </div>
        </CollapsibleTrigger>

        <CollapsibleContent>
          <div className="px-3.5 pb-3.5 pt-0 space-y-3 border-t border-violet-100/60">
            <div className="pt-3">
              <p className="text-xs font-medium text-foreground leading-snug">{rec.headline}</p>
              {recommended && (
                <p className="text-[11px] text-violet-700/85 mt-1">
                  Suggested: {recommended.label}
                </p>
              )}
            </div>

            <p className="text-[11px] text-muted-foreground leading-relaxed">{rec.rationale}</p>

            {(rec.scenario_highlights ?? []).length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                  <TrendingUp className="h-3 w-3" />
                  Comparison
                </div>
                <ul className="space-y-0.5">
                  {(rec.scenario_highlights ?? []).map((h, i) => (
                    <li key={i} className="text-[11px] text-foreground/80 leading-relaxed">
                      {h}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(rec.improvement_suggestions ?? []).length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                  <Lightbulb className="h-3 w-3" />
                  Suggestions
                </div>
                <ul className="space-y-0.5">
                  {(rec.improvement_suggestions ?? []).map((s, i) => (
                    <li key={i} className="text-[11px] text-foreground/75 leading-relaxed">
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {rec.competitive_note && (
              <p className="text-[10px] text-muted-foreground italic">{rec.competitive_note}</p>
            )}

            {!isSelected && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs border-violet-200 text-violet-800 hover:bg-violet-50"
                onClick={() => onOverridesChange({ selected_scenario_id: rec.recommended_scenario_id })}
              >
                <Wand2 className="h-3 w-3 mr-1.5" />
                Apply suggestion
              </Button>
            )}
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}
