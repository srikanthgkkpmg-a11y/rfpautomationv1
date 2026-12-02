import { DollarSign, TableProperties, TrendingUp } from "lucide-react";
import type { DraftPricingTable } from "@/studio/lib/workflow-types";

const INTERNAL_ONLY_LABELS = new Set(["approved pricing scenario"]);

function clientFacingRows(rows: string[][]): string[][] {
  return rows.filter((row) => !INTERNAL_ONLY_LABELS.has(String(row[0] ?? "").trim().toLowerCase()));
}

const HIGHLIGHT_KEYS = [
  "total to vanguard",
  "net plan cost",
  "price for the plan",
  "total discounts",
];

function isHighlightRow(label: string): boolean {
  const lower = label.toLowerCase();
  return HIGHLIGHT_KEYS.some((k) => lower.includes(k));
}

function isCurrencyRow(label: string): boolean {
  const lower = label.toLowerCase();
  return (
    lower.includes("fee") ||
    lower.includes("price") ||
    lower.includes("cost") ||
    lower.includes("aum") ||
    lower.includes("balance")
  );
}

export function DraftPricingTablePanel({
  data,
  embedded = false,
}: {
  data: DraftPricingTable | null | undefined;
  /** When true, renders inline inside RFP Draft (no outer card chrome). */
  embedded?: boolean;
}) {
  if (!data?.rows?.length) {
    return (
      <div className="rounded-xl border border-dashed border-border/70 bg-muted/10 px-5 py-8 text-center text-sm text-muted-foreground">
        Pricing table not available — approve a pricing scenario first.
      </div>
    );
  }

  const headers = data.headers ?? ["Line item", "Value"];
  const rows = clientFacingRows(data.rows);

  const table = (
    <div className="overflow-x-auto rounded-xl border border-border/50 shadow-sm">
      <table className="w-full min-w-[480px] text-left border-collapse">
        <thead>
          <tr className="bg-gradient-to-r from-[#96151D] to-[#7a1118] text-white">
            {headers.map((h, i) => (
              <th
                key={i}
                className={`px-5 py-3.5 text-[10px] uppercase tracking-[0.14em] font-semibold ${
                  i === 0 ? "min-w-[240px]" : "text-right w-[180px]"
                }`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => {
            const label = row[0] ?? "";
            const value = row[1] ?? "";
            const highlight = isHighlightRow(label);
            const currency = isCurrencyRow(label);

            return (
              <tr
                key={ri}
                className={`border-b border-border/30 transition-colors ${
                  highlight
                    ? "bg-primary/[0.08] ring-1 ring-inset ring-primary/15"
                    : ri % 2 === 0
                      ? "bg-background"
                      : "bg-muted/20"
                }`}
              >
                <td className="px-5 py-3 text-[13px] font-medium text-foreground/90 leading-snug">
                  <span className="flex items-center gap-2">
                    {highlight ? (
                      <TrendingUp className="h-3.5 w-3.5 text-primary flex-shrink-0" />
                    ) : currency ? (
                      <DollarSign className="h-3.5 w-3.5 text-muted-foreground/60 flex-shrink-0" />
                    ) : null}
                    {label}
                  </span>
                </td>
                <td
                  className={`px-5 py-3 text-right tabular-nums ${
                    highlight
                      ? "text-[15px] font-bold text-primary"
                      : "text-[13px] font-semibold text-foreground"
                  }`}
                >
                  {value}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  if (embedded) {
    return (
      <div className="space-y-3">
        {table}
      </div>
    );
  }

  return (
    <article className="rounded-2xl border border-border/60 bg-gradient-to-b from-background to-muted/15 shadow-[var(--shadow-card)] overflow-hidden">
      <header className="px-5 py-4 border-b border-border/40 bg-gradient-to-r from-primary/[0.07] via-background to-background flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <TableProperties className="h-4 w-4" />
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-[0.14em] font-semibold text-primary">
            Fee Structure & Pricing
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">Approved commercial terms</p>
        </div>
      </header>
      <div className="p-4">{table}</div>
    </article>
  );
}
