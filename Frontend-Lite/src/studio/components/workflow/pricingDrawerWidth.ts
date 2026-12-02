/** Label column width in the pricing calculator grid (px). */
export const PRICING_LABEL_COL_PX = 220;

/** Minimum width per scenario column so currency values stay readable (px). */
export const PRICING_SCENARIO_COL_MIN_PX = 132;

export function pricingGridMinWidth(scenarioCount: number): number {
  if (scenarioCount <= 0) return PRICING_LABEL_COL_PX;
  return PRICING_LABEL_COL_PX + scenarioCount * PRICING_SCENARIO_COL_MIN_PX;
}

/** Drawer width that fits the pricing calculator for the given scenario count. */
export function computePricingDrawerWidth(scenarioCount: number): number {
  const viewport = typeof window !== "undefined" ? window.innerWidth : 1280;
  const min = 480;
  const max = Math.round(viewport * 0.92);
  const fallback = Math.round(viewport * 0.5);

  if (scenarioCount <= 0) {
    return Math.min(max, Math.max(min, fallback));
  }

  // p-5 padding (40px) + resize handle + small buffer for borders/scrollbar
  const chrome = 56;
  const content = pricingGridMinWidth(scenarioCount) + chrome;
  return Math.min(max, Math.max(min, content));
}

export function defaultDrawerWidth(): number {
  const viewport = typeof window !== "undefined" ? window.innerWidth : 1280;
  return Math.round(viewport * 0.5);
}

export function pricingGridColumns(scenarioCount: number): string {
  if (scenarioCount <= 0) return `minmax(${PRICING_LABEL_COL_PX}px, ${PRICING_LABEL_COL_PX}px)`;
  return `minmax(${PRICING_LABEL_COL_PX}px, ${PRICING_LABEL_COL_PX}px) repeat(${scenarioCount}, minmax(${PRICING_SCENARIO_COL_MIN_PX}px, 1fr))`;
}
