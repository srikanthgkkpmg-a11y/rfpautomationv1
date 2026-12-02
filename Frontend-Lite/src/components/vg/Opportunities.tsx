import { useState } from "react";
import { Button, Drawer } from "@/components/ui";
import { LEADS, formatAum } from "@/lib/vanguard-data";
import { useHub } from "./store";
import { InfoTip, ValueNote } from "./Explain";

export function Opportunities() {
  const { convertedLeads, convertLead, addNba } = useHub();
  const [openId, setOpenId] = useState<string | null>(null);
  const lead = LEADS.find((l) => l.id === openId);
  return (
    <>
      <div className="stack"><h1 className="h-display">Predictive Opportunity Engine</h1><span className="small muted">AI-scored prospects from Form 5500 filings, M&A activity, leadership changes and Vanguard marketing signals. Select a prospect for the “Why Now” pitch.</span></div>
      <ValueNote title="Prospects found for you">AI scans public filings and market news daily, surfacing plans ready to switch before competitors notice.</ValueNote>
      <ValueNote title="AI score & Why Now">Leads are ranked by likelihood to win, and each opens a ready-made pitch, so outreach starts in minutes, not days.</ValueNote>
      <div className="stack" style={{ gap: "var(--spacing-size-4)" }}>
        {LEADS.map((l) => (
          <div key={l.id} className="card tight lead-row" role="button" tabIndex={0} onClick={() => setOpenId(l.id)} onKeyDown={(e) => e.key === "Enter" && setOpenId(l.id)}>
            <div className="row between">
              <div className="stack" style={{ gap: "var(--spacing-size-1)" }}><span className="h-card">{l.name}</span><span className="small muted">{formatAum(l.aum)} · {l.participants.toLocaleString()} participants · {l.consultant} · Incumbent: {l.incumbent}</span></div>
              <div className="row">{convertedLeads.includes(l.id) && <span className="chip d365">In Dynamics 365</span>}<span className={`chip ${l.score >= 85 ? "emerald" : "amber"}`}>AI score {l.score}</span><span onClick={(e) => e.stopPropagation()}><InfoTip what="How likely this prospect is to move its plan to Vanguard soon." calc="AI score from 0 to 100 weighing trigger events (M&A, leadership change), incumbent weaknesses and consultant relationship. 85+ is a hot lead." /></span></div>
            </div>
            <div className="row">{l.signals.map((s) => <span key={s} className="chip crimson">{s}</span>)}</div>
          </div>
        ))}
      </div>
      <Drawer open={!!lead} onClose={() => setOpenId(null)} title={lead ? `Why Now: ${lead.name}` : ""} position="right">
        {lead && (
          <div className="stack" style={{ gap: "var(--spacing-size-5)", padding: "var(--spacing-size-5)" }}>
            <Section label="Trigger event" text={lead.trigger} />
            <Section label={`Incumbent vulnerability (${lead.incumbent})`} text={lead.vulnerability} />
            <Section label={`Consultant alignment (${lead.consultant})`} text={lead.alignment} />
            <Section label="AI pitch angle" text={`Lead with a fee benchmark showing Vanguard's CIT tiers and Target Retirement track record, then position Managed Account Advice for ${lead.participants.toLocaleString()} participants.`} />
            {convertedLeads.includes(lead.id) ? <span className="chip emerald">Opportunity created · outreach drafted</span> : (
              <Button variant="primary" size="small" label="Convert to Dynamics 365 Opportunity & Generate Outreach" onClick={() => {
                convertLead(lead.id);
                addNba({ id: `n${Date.now()}`, clientId: "cascade", action: `Send outreach to ${lead.consultant} on ${lead.name}`, outcome: `Open ${formatAum(lead.aum)} recordkeeping opportunity`, priority: "Medium", due: "This week", done: false });
              }} />
            )}
          </div>
        )}
      </Drawer>
    </>
  );
}
function Section({ label, text }: { label: string; text: string }) {
  return <div className="stack" style={{ gap: "var(--spacing-size-1)" }}><span className="tiny strong muted">{label.toUpperCase()}</span><p className="small">{text}</p></div>;
}
