import { Tooltip } from "@/components/ui";
import { useHub } from "./store";

/** Hover info bubble explaining a metric: what it is + how it's calculated. */
export function InfoTip({ what, calc }: { what: string; calc: string }) {
  return <span className="info-tip"><Tooltip variant="with-label" label={what} description={`How it's calculated: ${calc}`} placement="bottom" /></span>;
}

/** Pinned value callout, shown only when the Value Tour toggle is on (max 4 per page). */
export function ValueNote({ title, children }: { title: string; children: string }) {
  const { tourOn } = useHub();
  if (!tourOn) return null;
  return <aside className="value-note" aria-label={`Value: ${title}`}><span className="tiny strong">WHY THIS MATTERS · {title.toUpperCase()}</span><span className="small">{children}</span></aside>;
}
