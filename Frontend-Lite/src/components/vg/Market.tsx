import { Table, Tag } from "@/components/ui";
import { COMPETITORS, ECON_TRENDS, INDUSTRY_NEWS } from "@/lib/vanguard-data";
import { InfoTip, ValueNote } from "./Explain";

type Comp = (typeof COMPETITORS)[number];

export function Market() {
  const cols = [
    { key: "name", header: "Competitor", render: (v: unknown) => <span className="strong">{v as string}</span> },
    { key: "share", header: "DC market share", render: (_: unknown, r: Comp) => <div className="stack"><span className="small">{r.share}%</span><div className="meter"><span className="fill-red" style={{ width: `${r.share * 3}%` }} /></div></div> },
    { key: "aum", header: "DC assets" },
    { key: "move", header: "Latest move" },
    { key: "threat", header: "Threat", render: (v: unknown) => <Tag label={v as string} status={v === "High" ? "error" : v === "Medium" ? "warning" : "success"} /> },
  ];
  return (
    <>
      <div className="stack"><h1 className="h-display">Market Intelligence</h1><span className="small muted">Competitor moves, industry news and economic trends — mapped to your clients and prospects.</span></div>
      <ValueNote title="Know the competition">See every rival's latest pricing move before the consultant brings it up, so you defend AUM with facts instead of reacting.</ValueNote>
      <div className="card">
        <h2 className="h-section">Competitor peer group<InfoTip what="How Vanguard's main recordkeeping rivals are positioned." calc="Market share is each firm's share of total U.S. DC plan assets. Threat level blends recent wins in your segment and pricing moves." /></h2>
        <Table columns={cols} rows={COMPETITORS} rowKey={(r: Comp) => r.name} striped />
      </div>
      <ValueNote title="News that matters">Every headline comes with a plain-language "why it matters" for your book, turning industry noise into a reason to call a client.</ValueNote>
      <div className="grid-2">
        <div className="card">
          <h2 className="h-section">Retirement industry & regulatory news</h2>
          {INDUSTRY_NEWS.map((n) => (
            <div className="signal" key={n.headline}><span className="dot" style={{ background: "var(--vg-d365)" }} /><div className="stack" style={{ gap: "var(--spacing-size-1)" }}><span className="small strong">{n.headline}</span><span className="tiny muted">{n.source} · {n.date}</span><span className="small">Why it matters: {n.impact}</span></div></div>
          ))}
        </div>
        <div className="card">
          <h2 className="h-section">Economic trends</h2>
          {ECON_TRENDS.map((e) => (
            <div className="signal" key={e.trend}><span className={`chip ${e.direction === "Up" ? "emerald" : e.direction === "Down" ? "red" : "amber"}`}>{e.direction}</span><div className="stack" style={{ gap: "var(--spacing-size-1)" }}><span className="small strong">{e.trend}</span><span className="small">{e.relevance}</span></div></div>
          ))}
        </div>
      </div>
      <ValueNote title="Sharper pricing">Pairing competitor pricing with economic trends tells you when to hold price and when to lead with value, protecting margin in RFPs.</ValueNote>
    </>
  );
}
