import { useState } from "react";
import {
  Check,
  ChevronDown,
  Layers,
  PenLine,
  Percent,
  PlusCircle,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Textarea } from "@/studio/components/ui/textarea";
import { Button } from "@/studio/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/studio/components/ui/popover";

type ExamplePrompt = {
  id: string;
  category: string;
  text: string;
  icon: React.ComponentType<{ className?: string }>;
};

const EXAMPLE_PROMPTS: ExamplePrompt[] = [
  {
    id: "fees",
    category: "Fee rates",
    text: "Set fund fee to 15 bps",
    icon: Percent,
  },
  {
    id: "discounts",
    category: "Discounts",
    text: "Change fund discount to 8%",
    icon: Percent,
  },
  {
    id: "scenario-edit",
    category: "Scenario edit",
    text: "Update High Case: fixed fee $70,000",
    icon: Layers,
  },
  {
    id: "new-case",
    category: "New case",
    text: "Add a new case with $50K fixed fee",
    icon: PlusCircle,
  },
  {
    id: "relationship",
    category: "Scenario edit",
    text: "Increase Medium Case relationship discount to 15%",
    icon: Layers,
  },
];

function ExampleCard({
  example,
  selected,
  onToggle,
}: {
  example: ExamplePrompt;
  selected: boolean;
  onToggle: () => void;
}) {
  const Icon = example.icon;

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`group relative flex w-full flex-col gap-2 rounded-lg border p-3 text-left transition-all duration-150 ${
        selected
          ? "border-primary/50 bg-primary/[0.08] shadow-sm ring-1 ring-primary/25"
          : "border-border/60 bg-card hover:border-primary/30 hover:bg-primary/[0.04]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted/60 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          <Icon className="h-3 w-3 text-primary/80" />
          {example.category}
        </span>
        <span
          className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border transition-colors ${
            selected
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border/80 bg-background text-transparent group-hover:border-primary/40"
          }`}
        >
          <Check className="h-3 w-3" />
        </span>
      </div>
      <p className="text-xs text-foreground/90 leading-relaxed">{example.text}</p>
      <span className="text-[10px] text-muted-foreground">
        {selected ? "Click to deselect" : "Click to apply"}
      </span>
    </button>
  );
}

function trapNestedScrollWheel(e: React.WheelEvent<HTMLDivElement>) {
  const el = e.currentTarget;
  if (el.scrollHeight <= el.clientHeight) return;

  const { scrollTop, scrollHeight, clientHeight } = el;
  const scrollingUp = e.deltaY < 0;
  const scrollingDown = e.deltaY > 0;
  const atTop = scrollTop <= 0;
  const atBottom = scrollTop + clientHeight >= scrollHeight - 1;

  if ((scrollingUp && !atTop) || (scrollingDown && !atBottom)) {
    e.stopPropagation();
  }
}

export function PricingScenarioUpdations({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const [popoverOpen, setPopoverOpen] = useState(false);

  const trimmed = value.trim();
  const selectedExample = EXAMPLE_PROMPTS.find((e) => e.text === trimmed);

  const toggleTemplate = (example: ExamplePrompt) => {
    if (selectedExample?.id === example.id) {
      onChange("");
    } else {
      onChange(example.text);
    }
  };

  const clearSelection = () => onChange("");

  return (
    <div className="rounded-xl border border-primary/25 bg-card shadow-[var(--shadow-card)] overflow-hidden">
      <div className="flex items-start gap-3 px-4 py-3.5 border-b border-border/60 bg-muted/20">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <PenLine className="h-3.5 w-3.5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-serif text-sm font-semibold text-foreground tracking-tight">
            Scenario Updations
          </div>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            Document fee, discount, or scenario revisions below, then select{" "}
            <span className="inline-flex items-center gap-0.5 font-medium text-primary">
              <Send className="h-3 w-3" />
              Request Updation
            </span>{" "}
            to recalculate the model.
          </p>
        </div>
      </div>

      <div className="p-4 space-y-3">
        <div className="relative">
          <Textarea
            placeholder="Describe the pricing revision you would like applied. You can also get started with sample templates below."
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="min-h-[96px] text-[13px] leading-relaxed resize-none bg-background border-border/70 focus-visible:ring-primary/30 placeholder:text-muted-foreground/60 pr-2"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Popover open={popoverOpen} onOpenChange={setPopoverOpen} modal>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={`h-8 gap-1.5 text-xs font-medium border-border/70 ${
                  popoverOpen ? "bg-primary/[0.06] border-primary/30 text-primary" : ""
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Quick-start templates
                <ChevronDown
                  className={`h-3.5 w-3.5 opacity-60 transition-transform ${popoverOpen ? "rotate-180" : ""}`}
                />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              side="top"
              sideOffset={8}
              className="w-[min(440px,calc(100vw-2.5rem))] p-0 border-border/70 shadow-lg"
              onWheel={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-border/50 bg-muted/20">
                <p className="font-serif text-sm font-semibold text-foreground tracking-tight">
                  Quick-start templates
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                  Choose a sample instruction. Click the same template again to deselect.
                </p>
              </div>
              <div
                className="p-3 grid grid-cols-1 gap-2 max-h-[min(280px,40vh)] overflow-y-auto overscroll-y-contain scroll-smooth [scrollbar-width:thin]"
                onWheel={trapNestedScrollWheel}
              >
                {EXAMPLE_PROMPTS.map((example) => (
                  <ExampleCard
                    key={example.id}
                    example={example}
                    selected={selectedExample?.id === example.id}
                    onToggle={() => toggleTemplate(example)}
                  />
                ))}
              </div>
            </PopoverContent>
          </Popover>

          {selectedExample && (
            <div className="inline-flex items-center gap-1.5 max-w-full rounded-full border border-primary/25 bg-primary/[0.06] pl-2.5 pr-1 py-1">
              <span className="text-[11px] font-medium text-primary truncate">
                {selectedExample.category}
              </span>
              <button
                type="button"
                onClick={clearSelection}
                className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full hover:bg-primary/15 text-primary transition-colors"
                aria-label="Clear template selection"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
