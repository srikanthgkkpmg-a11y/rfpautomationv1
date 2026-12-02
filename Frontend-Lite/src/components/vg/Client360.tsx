import { useState } from "react";
import { Accordion, Button, CircularProgress, Tabs, Tag, TextArea } from "@/components/ui";
import { CLIENTS, PLAN_HEALTH, formatAum, type SignalSource } from "@/lib/vanguard-data";
import { useHub } from "./store";
import { NbaList } from "./NbaList";
import { RfpPanel } from "./RfpPanel";
import { InfoTip, ValueNote } from "./Explain";

export function Client360() {
  const { clientId, setClientId, completeness, cards, setCopilotOpen, fieldOverrides } = useHub();
  const [tab, setTab] = useState("intel");
  const c = CLIENTS.find((x) => x.id === clientId)!;
  const pending = cards.filter((k) => k.clientId === c.id && k.status === "pending").length;
  return (
    <>
      <section className="ctx-header" aria-label="Plan sponsor context">
        <div className="row between">
          <div className="stack" style={{ gap: "var(--spacing-size-1)" }}>
            <span className="tiny" style={{ color: "var(--color-semantic-text-disabled)" }}>{c.type} · {c.tier}</span>
            <h1 className="h-display">{c.name}</h1>
          </div>
          <div className="client-pills" role="tablist" aria-label="Switch client">
            {CLIENTS.map((x) => (
              <button key={x.id} role="tab" aria-selected={x.id === c.id} className={`client-pill ${x.id === c.id ? "active" : ""}`} onClick={() => setClientId(x.id)}>{x.name.split(" ")[0]}</button>
            ))}
          </div>
        </div>
        <div className="ctx-stats">
          <Stat label="Plan AUM" value={formatAum(c.aum)} what="Assets Vanguard manages for this plan." calc="Current market value of all participant accounts in the plan." />
          <Stat label="Participants" value={c.participants.toLocaleString()} what="Employees with an account in the plan." calc="Count of active and former employees holding a balance, from the latest recordkeeping file." />
          <Stat label="Consultant" value={c.consultant} what="The advisory firm guiding this sponsor's plan decisions." calc="Taken from the plan's Form 5500 filing and Dynamics 365 record." />
          <Stat label="Health / Risk Score" value={`${c.risk}/100`} tone={c.risk > 60 ? "red" : "emerald"} what="How likely this plan is to review or leave Vanguard. Higher means more risk." calc="AI score from 0 to 100 combining fee review timing, consultant RFP activity, leadership changes and service issues. Above 60 is flagged." />
          <Stat label="Expansion Propensity" value={`${c.propensity}/100`} tone={c.propensity > 70 ? "emerald" : "amber"} what="How likely this sponsor is to add more Vanguard services." calc="AI score from 0 to 100 based on plan growth, products not yet adopted and engagement with Vanguard marketing. Above 70 is strong." />
        </div>
      </section>
      <ValueNote title="Client context header">Everything you need before a call, in one strip: size, consultant, risk and growth potential, without digging through CRM screens.</ValueNote>

      <div className={`ui-inline-notification ${pending ? "ui-notification-info" : "ui-notification-success"}`} role="status">
        <div><strong>Dynamics 365 record {completeness[c.id]}% complete</strong><p className="small">{pending ? `${pending} AI-detected update${pending > 1 ? "s" : ""} awaiting your 1-click confirmation.` : "All AI-detected updates for this client are resolved."}</p></div>
        {pending > 0 && <Button variant="text" size="xsmall" label="Review in Co-Pilot" onClick={() => setCopilotOpen(true)} />}
      </div>

      <HealthMetrics id={c.id} />

      <ValueNote title="AI CRM assistant">AI listens to your calls and drafts the CRM updates for you. One click keeps Dynamics 365 accurate and saves hours of data entry each week.</ValueNote>
      <ValueNote title="Three views of the client">Live market signals, meeting notes with next steps, and proposal status sit side by side, so nothing about the relationship falls through the cracks.</ValueNote>
      <Tabs activeKey={tab} onChange={setTab} tabs={[
        { key: "intel", label: "Real-Time Intelligence & Signals" },
        { key: "notes", label: "Meeting Notes, Transcripts & NBAs" },
        { key: "rfp", label: "RFP & Proposal Status" },
      ]} />

      {tab === "intel" && <Intel key={c.id} fields={fieldOverrides} />}
      {tab === "notes" && <Notes key={c.id} />}
      {tab === "rfp" && <RfpPanel clientName={c.name} />}
    </>
  );
}

function Stat({ label, value, tone, what, calc }: { label: string; value: string; tone?: string; what: string; calc: string }) {
  return <div className="stack" style={{ gap: "var(--spacing-size-1)" }}><span className="label">{label}<InfoTip what={what} calc={calc} /></span><span className="metric">{tone ? <span className={`chip ${tone}`} style={{ fontSize: "var(--title-medium-size)" }}>{value}</span> : value}</span></div>;
}

const FILTERS: { key: "all" | SignalSource; label: string }[] = [
  { key: "all", label: "All" }, { key: "external", label: "External Web & SEC/5500" }, { key: "crm", label: "Dynamics 365 CRM" }, { key: "marketing", label: "Vanguard Marketing" },
];

function Intel({ fields }: { fields: Record<string, string> }) {
  const { clientId } = useHub();
  const c = CLIENTS.find((x) => x.id === clientId)!;
  const [f, setF] = useState<"all" | SignalSource>("all");
  const list = c.signals.filter((s) => f === "all" || s.source === f);
  const synced = Object.entries(fields).filter(([k]) => k.startsWith(`${c.id}:`));
  return (
    <div className="grid-3">
      <div className="card span-2">
        <div className="row between"><h2 className="h-section">Multi-Source Signal Feed</h2><span className="tiny muted">{list.length} signals</span></div>
        <div className="row">{FILTERS.map((x) => <Tag key={x.key} label={x.label} onClick={() => setF(x.key)} selected={f === x.key} />)}</div>
        <div>
          {list.map((s) => (
            <div key={s.id} className="signal">
              <span className={`dot fill-${s.tone === "risk" ? "red" : s.tone === "positive" ? "emerald" : "d365"}`} />
              <div className="stack" style={{ gap: "var(--spacing-size-1)", flex: 1 }}>
                <div className="row between"><span className="body strong">{s.title}</span><span className="tiny muted">{s.when}</span></div>
                <span className="small muted">{s.detail}</span>
                <span className={`chip ${s.source === "crm" ? "d365" : s.source === "marketing" ? "crimson" : "neutral"}`} style={{ alignSelf: "flex-start" }}>{s.source === "crm" ? "Dynamics 365" : s.source === "marketing" ? "Vanguard Marketing" : "External / Filings"}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="stack" style={{ gap: "var(--spacing-size-6)" }}>
        <div className="card">
          <h3 className="h-card">Expansion Propensity</h3>
          <div className="row"><CircularProgress value={c.propensity} label={`${c.propensity}%`} /><p className="small muted" style={{ flex: 1 }}>{c.propensity > 70 ? "Poised for Managed Advice upsell & consolidation." : "Limited near-term expansion signals."}</p></div>
        </div>
        <div className="card">
          <div className="row between"><h3 className="h-card">Attrition Risk</h3><span className={`chip ${c.risk > 60 ? "red" : "emerald"}`}>{c.risk > 60 ? "High" : "Low"} · {c.risk}</span></div>
          <div className="meter"><span className={c.risk > 60 ? "fill-red" : "fill-emerald"} style={{ width: `${c.risk}%` }} /></div>
          <ul className="small stack" style={{ paddingLeft: "var(--spacing-size-5)", margin: 0 }}>{c.riskDrivers.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
        <div className="card">
          <h3 className="h-card">Storyline</h3>
          <p className="small">{c.storyline}</p>
          {synced.length > 0 && <div className="stack"><span className="tiny strong">Recently synced fields</span>{synced.map(([k, v]) => <span key={k} className="chip d365" style={{ alignSelf: "flex-start" }}>{k.split(":")[1]}: {v}</span>)}</div>}
        </div>
      </div>
    </div>
  );
}

function Notes() {
  const { clientId, toast } = useHub();
  const c = CLIENTS.find((x) => x.id === clientId)!;
  const [mode, setMode] = useState("transcript");
  const [transcript, setTranscript] = useState(c.transcript);
  const [notes, setNotes] = useState(c.notes);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzedAt, setAnalyzedAt] = useState("Oct 24, 2026 (pre-loaded)");
  const run = () => { setAnalyzing(true); setTimeout(() => { setAnalyzing(false); setAnalyzedAt(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + " today"); toast({ variant: "primary", title: "AI analysis complete", subtitle: `${c.name} summary refreshed` }); }, 1400); };
  return (
    <div className="stack" style={{ gap: "var(--spacing-size-6)" }}>
      <div className="grid-2">
        <div className="card">
          <div className="row between"><h2 className="h-section">Capture Studio</h2><span className="chip red">● Live</span></div>
          <Tabs activeKey={mode} onChange={setMode} tabs={[{ key: "transcript", label: "Live Transcript / Paste" }, { key: "notes", label: "Typed Meeting Notes" }]} />
          {mode === "transcript"
            ? <TextArea label="Call transcript" rows={9} value={transcript} onChange={setTranscript} />
            : <TextArea label="Meeting notes" rows={9} value={notes} onChange={setNotes} />}
          <div className="row between">
            <span className="tiny muted">Last analyzed: {analyzedAt}</span>
            <Button variant="primary" size="small" label={analyzing ? "Analyzing…" : "Simulate AI Analysis"} disabled={analyzing} onClick={run} />
          </div>
        </div>
        <div className="card" aria-busy={analyzing}>
          <h2 className="h-section">AI Meeting Brief</h2>
          {analyzing ? <CircularProgress indeterminate label="Summarizing" /> : <>
            <div className="stack"><span className="tiny strong muted">EXECUTIVE SUMMARY</span><ul className="small stack" style={{ paddingLeft: "var(--spacing-size-5)", margin: 0 }}>{c.analysis.summary.map((s) => <li key={s}>{s}</li>)}</ul></div>
            <div className="stack"><span className="tiny strong muted">KEY THEMES</span><div className="row">{c.analysis.themes.map((t) => <span key={t} className="chip crimson">{t}</span>)}</div></div>
            <div className="stack"><span className="tiny strong muted">IDENTIFIED RISKS</span>{c.analysis.risks.map((r) => (
              <div key={r.label} className={r.severity === "High" ? "risk-high" : r.severity === "Medium" ? "risk-med" : "risk-low"}><div className="row between"><span className="small">{r.label}</span><span className={`chip ${r.severity === "High" ? "red" : r.severity === "Medium" ? "amber" : "neutral"}`}>{r.severity}</span></div></div>
            ))}</div>
          </>}
        </div>
      </div>
      <div className="card">
        <div className="row between"><h2 className="h-section">Next Best Actions</h2><span className="tiny muted">Generated from notes + client signals</span></div>
        <NbaList clientId={c.id} />
      </div>
      <div className="card">
        <h2 className="h-section">Historical Timeline · Sentiment trend</h2>
        <div className="row">{[...c.history].reverse().map((h) => <span key={h.id} className={`chip ${h.sentiment >= 75 ? "emerald" : h.sentiment >= 60 ? "amber" : "red"}`}>{h.date}: {h.sentiment}</span>)}</div>
        <Accordion mode="multiple" items={c.history.map((h) => ({ key: h.id, label: `${h.date} — ${h.title}`, supportParagraph: `Sentiment ${h.sentiment}/100`, content: <div className="stack"><p className="small">{h.summary}</p><div className="row">{h.themes.map((t) => <span key={t} className="chip neutral">{t}</span>)}</div></div> }))} />
      </div>
    </div>
  );
}

function HealthMetrics({ id }: { id: keyof typeof PLAN_HEALTH }) {
  const h = PLAN_HEALTH[id];
  const feeGap = h.recordFee - h.peerFee;
  return (
    <div className="grid-3">
      <div className="card">
        <HHead title="Plan Health" ok={h.participation >= 85 && h.loanUsage <= 15} /><div className="health-grid">
        <HRow label="Participation rate" value={`${h.participation}%`} tone={h.participation >= 85 ? "emerald" : "amber"} what="Share of eligible employees contributing to the plan." calc="Employees with a contribution in the last pay cycle divided by all eligible employees." />
        <HRow label="Avg. deferral rate" value={`${h.deferral}%`} tone={h.deferral >= 7 ? "emerald" : "amber"} what="Average share of pay participants save." calc="Average of each contributing participant's elected salary deferral percentage." />
        <HRow label="Loan usage" value={`${h.loanUsage}%`} tone={h.loanUsage <= 15 ? "emerald" : "red"} what="Share of participants with an outstanding plan loan. High usage can signal financial stress." calc="Participants with an active loan divided by participants with a balance." />
        <HRow label="Employer match" value={h.match} what="How the employer matches employee savings." calc="Taken from the plan document and Form 5500 filing." />
      </div>
      </div>
      <div className="card">
        <HHead title="Service" ok={h.satisfaction >= 80 && h.openCases <= 3} /><div className="health-grid">
        <HRow label="Sponsor satisfaction" value={`${h.satisfaction}/100`} tone={h.satisfaction >= 80 ? "emerald" : "red"} what="How happy the plan sponsor's HR and benefits team is with Vanguard." calc="Latest quarterly sponsor survey score, scaled to 100." />
        <HRow label="Service on-time (SLA)" value={`${h.slaOnTime}%`} tone={h.slaOnTime >= 95 ? "emerald" : "amber"} what="How often Vanguard met its promised service turnaround times." calc="Requests completed within the agreed time divided by all requests, last 90 days." />
        <HRow label="Open service cases" value={String(h.openCases)} tone={h.openCases <= 3 ? "emerald" : "red"} what="Unresolved sponsor or participant issues right now." calc="Count of open cases in Dynamics 365 for this plan." />
      </div>
      </div>
      <div className="card">
        <HHead title="Fees" ok={feeGap <= 0} /><div className="health-grid">
        <HRow label="Fee per participant" value={`$${h.recordFee}`} what="What the plan pays Vanguard per participant each year for administration." calc="Annual recordkeeping revenue divided by participants with a balance." />
        <HRow label="vs. peer benchmark" value={`${feeGap > 0 ? "+" : feeGap < 0 ? "-" : ""}$${Math.abs(feeGap)}`} tone={feeGap > 0 ? "red" : "emerald"} what="How this plan's fee compares with similar-size plans." calc="This plan's per-participant fee minus the median for peer plans of similar AUM and participant count." />
        <HRow label="Avg. fund expense ratio" value={`${h.expenseRatio.toFixed(2)}%`} what="Average yearly cost of the investments in the plan's lineup." calc="Expense ratio of each fund weighted by plan assets held in it." />
        <HRow label="Last fee review" value={h.lastFeeReview} tone={h.lastFeeReview.endsWith("2023") ? "red" : undefined} what="When the sponsor last benchmarked plan fees. Reviews older than 3 years often trigger an RFP." calc="Date of last documented fee benchmarking, from consultant reports and CRM." />
      </div>
      </div>
    </div>
  );
}

function HHead({ title, ok }: { title: string; ok: boolean }) {
  return <div className="row between"><h3 className="h-card">{title}</h3><span className={`chip ${ok ? "emerald" : "red"}`}>{ok ? "Healthy" : "Needs attention"}</span></div>;
}

function HRow({ label, value, tone, what, calc }: { label: string; value: string; tone?: string; what: string; calc: string }) {
  return <div className="health-stat"><span className="tiny muted">{label}<InfoTip what={what} calc={calc} /></span><span style={{ textAlign: "right" }} className={`health-value ${tone ? `tone-${tone}` : ""} ${value.length > 10 ? "wrap" : ""}`}>{value}</span></div>;
}
