import { useLoaderData } from "@tanstack/react-router";
import { AnimatedCount, Button, CircularProgress, Icon, Table, Tag, Tabs } from "@/components/ui";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatAum } from "@/lib/vanguard-data";
import type { ScorecardData } from "@/lib/scorecard";
import { useHub } from "./store";
import { InfoTip, ValueNote } from "./Explain";
import { useState } from "react";
import { LeaderView } from "./LeaderView";

const AX = { fontSize: 12, fill: "var(--color-semantic-text-secondary)" };
const BASE_HYGIENE = 91;

export function Scorecard() {
  const [view, setView] = useState("rep");
  const result = useLoaderData({ from: "/_hub/scorecard" });
  if (!result.ok) return <div className="card"><h1 className="h-display">Territory Scorecard</h1><span className="small" role="alert">{result.error}</span></div>;
  const { rep, team } = result.data;
  return (
    <>
      <div className="stack"><span className="tiny muted">Good morning, {rep.name.split(" ")[0]}</span><h1 className="h-display">{view === "rep" ? `${rep.name}'s Territory Scorecard` : "Team Leader View"}</h1><span className="small muted">{view === "rep" ? `${rep.title} · ${rep.region} · ${rep.segment}${rep.scope === "team" ? ` · ${rep.repCount} reps` : ""}` : `Institutional Sales · ${team.label}`}</span></div>
      <div><Tabs tabs={[{ key: "rep", label: "My Scorecard" }, { key: "team", label: "Team Leader View" }]} activeKey={view} onChange={setView} /></div>
      {view === "rep" ? <RepScorecard data={result.data} /> : <LeaderView team={team} userName={rep.name} />}
    </>
  );
}

function RepScorecard({ data }: { data: ScorecardData }) {
  const { hygiene, toast } = useHub();
  const { kpis, nba, touchpoints, rep } = data;
  const [doneIds, setDoneIds] = useState<string[]>([]);
  const completeNba = (id: string) => {
    setDoneIds((d) => [...d, id]);
    toast({ variant: "success", title: "Next Best Action completed", subtitle: "Scorecard NBA completion rate updated" });
  };
  const rate = nba.total ? Math.round(((nba.completed + doneIds.length) / nba.total) * 100) : 0;
  const hygieneValue = Math.min(100, Math.max(0, kpis.hygienePct + hygiene - BASE_HYGIENE));
  const flagged = kpis.flaggedPlans;
  const attainTone = kpis.quotaPct >= 85 ? "emerald" : kpis.quotaPct >= 60 ? "amber" : "red";
  const scopeWord = rep.scope === "team" ? "territory" : "book";
  return (
    <>
      <ValueNote title="Territory at a glance">{`${rep.scope === "team" ? "Your whole region in one view" : "Your whole book in one view"}: growth, new AUM, retention risk and participation, so you know where to spend today before opening any report.`}</ValueNote>
      <div className="grid-4">
        <Kpi label="Total Book AUM" value={formatAum(kpis.bookAumM)} delta={`${kpis.currentPlans} current plans · ${kpis.prospects} prospects`} tone="emerald" what={`Total assets Vanguard manages across all plans in your ${scopeWord}.`} calc="Sum of every current plan's AUM assigned to you in Dynamics 365." />
        <Kpi label="New AUM Won (FY2026)" value={formatAum(kpis.newAumUsdM)} delta={`${kpis.quotaPct}% of ${formatAum(kpis.quotaUsdM)} annual quota`} tone={attainTone} what="New AUM you have closed this fiscal year." calc="Sum of closed AUM across this year's quarters (Q4 in progress), compared with your annual quota." />
        <Kpi label="Plan Retention Risk Health" value={`${kpis.safePct}% Safe`} delta={flagged.length ? `${flagged.length} plan${flagged.length > 1 ? "s" : ""} flagged: ${flagged[0]}${flagged.length > 1 ? ` +${flagged.length - 1}` : ""}` : "No plans flagged"} tone={flagged.length ? "red" : "emerald"} what={`Share of your ${scopeWord} at low risk of leaving Vanguard.`} calc="AUM in plans with a latest attrition-risk score under 60, divided by total AUM. Risk blends fee reviews, consultant RFP activity and service issues." />
        <Kpi label="Avg Plan Participation" value={`${kpis.participationPct}%`} delta={`Across ${kpis.currentPlans} current plans`} tone="emerald" what="How many eligible employees are contributing to your plans." calc="Average of each current plan's latest participation rate from its plan-health snapshot." />
      </div>
      <div className="grid-3">
        <Gauge label="NBA Completion Rate" value={rate} note="Updates live as you complete actions" what="How many of your suggested Next Best Actions you have finished." calc={`Completed actions divided by all ${nba.total} actions assigned to you.`} />
        <div className="card"><h3 className="h-card">Touchpoint Velocity<InfoTip what="How often you are meeting key decision makers." calc="Count of logged executive and consultant meetings so far this calendar month." /></h3><span className="metric">{touchpoints.thisMonth}</span><span className="small muted">Executive / consultant touchpoints this month</span></div>
        <Gauge label="Dynamics 365 Data Hygiene" value={hygieneValue} note="Rises with each confirmed AI CRM card" what="How complete and current your Dynamics 365 records are." calc="Average CRM completeness across your current plans. Each confirmed AI update adds to it, up to 100%." />
      </div>
      <ValueNote title="Live performance gauges">These scores move as you work. Completing actions and confirming AI CRM updates lift them instantly, turning admin into visible progress.</ValueNote>
      <div className="grid-2">
        <Chart title="Book of Business by Industry ($B)" data={data.bookByIndustry} what="Where your AUM sits by client industry." calc="Plan AUM summed and grouped by each sponsor's industry." />
        <Chart title="Book of Business by Consultant Partner ($B)" data={data.bookByConsultant} what="How much of your AUM each consultant firm influences." calc="Plan AUM summed and grouped by the plan's advising consultant." />
      </div>
      <div className="card">
        <h3 className="h-card">Weekly touchpoints<InfoTip what="Your meeting rhythm week by week." calc="Logged executive and consultant touchpoints, counted per week (week starting Monday)." /></h3>
        <div style={{ height: "calc(var(--spacing-size-14) * 2.5)" }}>
          <ResponsiveContainer><BarChart data={touchpoints.weekly}><CartesianGrid stroke="var(--vg-border)" vertical={false} /><XAxis dataKey="week" tick={AX} /><YAxis tick={AX} allowDecimals={false} /><Tooltip /><Legend /><Bar isAnimationActive={false} dataKey="executive" name="Executive" fill="var(--vg-navy)" radius={[4, 4, 0, 0]} /><Bar isAnimationActive={false} dataKey="consultant" name="Consultant" fill="var(--vg-crimson)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
        </div>
      </div>
      <ValueNote title="Next Best Actions">AI ranks the moves most likely to grow or protect AUM, so every day starts with a clear, prioritized to-do list.</ValueNote>
      <div className="card"><h2 className="h-section">Open Next Best Actions{nba.openTotal > nba.open.length && <span className="tiny muted"> · top {nba.open.length} of {nba.openTotal}</span>}</h2><OpenNbas items={nba.open} doneIds={doneIds} onComplete={completeNba} onLaunch={() => toast({ variant: "primary", title: "Action launched", subtitle: "Draft opened in Outlook & logged to Dynamics 365" })} /></div>
      <ClientList rows={data.clients} />
    </>
  );
}

function OpenNbas({ items, doneIds, onComplete, onLaunch }: { items: ScorecardData["nba"]["open"]; doneIds: string[]; onComplete: (id: string) => void; onLaunch: () => void }) {
  if (!items.length) return <p className="small muted">No open actions.</p>;
  return (
    <div className="grid-2">
      {items.map((n) => {
        const done = doneIds.includes(n.id);
        return (
          <div key={n.id} className={`card tight ${done ? "done" : ""}`}>
            <div className="row between">
              <span className={`chip ${n.priority === "High" ? "red" : n.priority === "Medium" ? "amber" : "neutral"}`}>{n.priority} priority</span>
              <span className="chip neutral">Due {n.due}</span>
            </div>
            <span className="tiny muted">{n.clientName}</span>
            <div className="stack" style={{ gap: "var(--spacing-size-1)" }}><span className="tiny strong muted">RECOMMENDED ACTION</span><span className="body strong">{n.action}</span></div>
            <div className="stack" style={{ gap: "var(--spacing-size-1)" }}><span className="tiny strong muted">TARGET OUTCOME</span><span className="small">{n.outcome}</span></div>
            {done ? <span className="chip emerald" style={{ alignSelf: "flex-start" }}><Icon name="check" /> Completed</span> : (
              <div className="row">
                <Button variant="secondary" size="xsmall" label="Mark Complete" onClick={() => onComplete(n.id)} />
                <Button variant="text" size="xsmall" label="Launch Action" onClick={onLaunch} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Kpi({ label, value, delta, tone, what, calc }: { label: string; value: string; delta: string; tone: string; what: string; calc: string }) {
  return <div className="card tight"><span className="tiny muted">{label}<InfoTip what={what} calc={calc} /></span><span className="metric">{value}</span><span className={`chip ${tone}`} style={{ alignSelf: "flex-start" }}>{delta}</span></div>;
}
function Gauge({ label, value, note, what, calc }: { label: string; value: number; note: string; what: string; calc: string }) {
  return <div className="card"><h3 className="h-card">{label}<InfoTip what={what} calc={calc} /></h3><div className="row"><CircularProgress value={value} /><div className="stack"><span className="metric"><AnimatedCount value={value} />%</span><span className="small muted">{note}</span></div></div></div>;
}
function Chart({ title, data, what, calc }: { title: string; data: { name: string; aum: number }[]; what: string; calc: string }) {
  return (
    <div className="card"><h3 className="h-card">{title}<InfoTip what={what} calc={calc} /></h3>
      <div style={{ height: "calc(var(--spacing-size-14) * 2.5)" }}>
        <ResponsiveContainer><BarChart data={data} layout="vertical"><CartesianGrid stroke="var(--vg-border)" horizontal={false} /><XAxis type="number" tick={AX} /><YAxis type="category" dataKey="name" tick={AX} width={90} /><Tooltip /><Bar isAnimationActive={false} dataKey="aum" name="AUM ($B)" fill="var(--vg-crimson)" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer>
      </div>
    </div>
  );
}

type Row = ScorecardData["clients"][number];
function ClientList({ rows }: { rows: Row[] }) {
  const currentCount = rows.filter((r) => r.status === "Current").length;
  const cols = [
    { key: "name", header: "Plan sponsor", render: (v: unknown) => <span className="strong">{v as string}</span> },
    { key: "status", header: "Status", render: (v: unknown) => <Tag label={v as string} status={v === "Current" ? "success" : "warning"} /> },
    { key: "aum", header: "Plan AUM", render: (v: unknown) => formatAum(v as number) },
    { key: "participants", header: "Participants", render: (v: unknown) => (v as number).toLocaleString() },
    { key: "consultant", header: "Consultant" },
    { key: "detail", header: "Signals" },
  ];
  return (
    <div className="card">
      <div className="row between"><h2 className="h-section">All Clients & Prospects<InfoTip what="Every plan sponsor in your territory, both Vanguard clients and target prospects." calc="Current clients come from Dynamics 365 accounts; prospects come from the AI Opportunity Engine. AUM is the plan's latest reported assets." /></h2><span className="tiny muted">{currentCount} current · {rows.length - currentCount} prospective</span></div>
      <Table columns={cols} rows={rows} rowKey={(r: Row) => r.id} striped />
    </div>
  );
}
