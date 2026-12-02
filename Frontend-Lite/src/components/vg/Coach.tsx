import { useState } from "react";
import { useRouteContext } from "@tanstack/react-router";
import { Avatar, Button, Icon, ProgressBar, TextField } from "@/components/ui";
import { ORG_OBJECTIVES, REP } from "@/lib/vanguard-data";
import { useHub } from "./store";
import { InfoTip, ValueNote } from "./Explain";

const TIPS = [
  { title: "SECURE 2.0 Roth catch-up talking points", body: "Your 3 manufacturing clients (incl. Apex Global) have high earners affected by the 2026 Roth catch-up mandate. Lead with Vanguard's payroll-ready implementation guide and participant communication kit." },
  { title: "2 Callan-advised plans are up for fee review", body: "Top Vanguard reps position CIT fee tiers before Callan's benchmark lands: share the all-in bps comparison and stress Target Retirement Trust's 10-yr track record. Meridian Health is your priority." },
  { title: "Healthcare 403(b) stable value window", body: "Rate environment favors Vanguard Cash Plus / Stable Value conversations with healthcare systems this quarter." },
];

export function Coach() {
  const { objectives, addObjective } = useHub();
  const { user } = useRouteContext({ from: "/_hub" });
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  return (
    <>
      <div className="card"><div className="row"><Avatar size={56} label={user.initials} /><div className="stack" style={{ gap: "var(--spacing-size-1)" }}><h1 className="h-display">AI Sales Coach</h1><span className="small">{user.name} · Segment: {REP.segment}</span><span className="small muted">Consultant focus: {REP.consultantFocus}</span></div></div></div>
      <ValueNote title="Goals in one place">Firm targets and your personal goals tracked together, so you always see how daily work ladders up to Vanguard priorities.</ValueNote>
      <div className="grid-2">
        <div className="card">
          <h2 className="h-section">Vanguard Organizational Objectives<InfoTip what="Firm-wide goals your territory contributes to." calc="Your current result divided by the goal, shown as a percentage (capped at 100%)." /></h2>
          {ORG_OBJECTIVES.map((o) => {
            const pct = Math.min(100, Math.round((o.current / o.goal) * 100));
            return <ProgressBar key={o.label} value={pct} label={`${o.label} — ${o.unit === "B" ? `$${o.current}B of $${o.goal}B` : `${o.current}% vs. ${o.goal}% goal`}`} showValue />;
          })}
        </div>
        <div className="card">
          <div className="row between"><h2 className="h-section">Custom Rep Objectives<InfoTip what="Personal goals you set for yourself." calc="Progress is the share of planned steps completed; new goals start at 0%." /></h2>{!adding && <Button variant="secondary" size="small" label="Add Custom Objective" icon={<Icon name="add" />} onClick={() => setAdding(true)} />}</div>
          {adding && <div className="stack"><TextField label="New objective" value={draft} onChange={setDraft} placeholder="e.g. Meet 3 Aon consultants in Q1" /><div className="row"><Button variant="primary" size="xsmall" label="Save objective" disabled={!draft.trim()} onClick={() => { addObjective(draft.trim()); setDraft(""); setAdding(false); }} /><Button variant="text" size="xsmall" label="Cancel" onClick={() => { setDraft(""); setAdding(false); }} /></div></div>}
          {objectives.map((o) => <ProgressBar key={o.id} value={o.progress} label={o.label} showValue />)}
        </div>
      </div>
      <ValueNote title="Contextual coaching">Tips are tailored to your actual clients and timing, like a top performer whispering the next play before each meeting.</ValueNote>
      <h2 className="h-section">Contextual Coaching</h2>
      <div className="grid-3">{TIPS.map((t) => <div key={t.title} className="card"><span className="chip crimson" style={{ alignSelf: "flex-start" }}>AI coaching tip</span><h3 className="h-card serif">{t.title}</h3><p className="small">{t.body}</p></div>)}</div>
    </>
  );
}
