import { Table } from "@/components/ui";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatAum } from "@/lib/vanguard-data";
import type { ScorecardData } from "@/lib/scorecard";
import { selectRepLeaderboard } from "@/lib/rep-leaderboard";
import { InfoTip, ValueNote } from "./Explain";

const AX = { fontSize: 12, fill: "var(--color-semantic-text-secondary)" };
type Team = ScorecardData["team"];
type Rep = Team["reps"][number];
type Risk = Team["atRisk"][number];

export function LeaderView({ team, userName }: { team: Team; userName: string }) {
  const n = Math.max(1, team.reps.length);
  const avg = Math.round(team.reps.reduce((s, r) => s + r.attainment, 0) / n);
  const pipe = team.reps.reduce((s, r) => s + r.pipeline, 0);
  const win = Math.round(team.reps.reduce((s, r) => s + r.winRate, 0) / n);
  const roster = selectRepLeaderboard(team.reps, userName);
  const repCols = [
    { key: "rank", header: "Rank", render: (v: unknown) => <span className="strong">#{v as number}</span> },
    { key: "name", header: "Rep", render: (v: unknown) => <span className={v === userName ? "strong" : ""}>{v as string}{v === userName ? " (you)" : ""}</span> },
    { key: "region", header: "Region" },
    { key: "attainment", header: "Quota attainment", render: (_: unknown, r: Rep) => <div className="stack"><span className="small">{r.attainment}%</span><div className="meter"><span className={r.attainment >= 85 ? "fill-emerald" : "fill-red"} style={{ width: `${Math.min(100, r.attainment)}%` }} /></div></div> },
    { key: "winRate", header: "Win rate", render: (v: unknown) => `${v}%` },
    { key: "pipeline", header: "Pipeline", render: (v: unknown) => `$${v}B` },
    { key: "cycle", header: "Avg cycle (days)" },
  ];
  const riskCols = [
    { key: "client", header: "Plan sponsor" },
    { key: "aum", header: "AUM", render: (v: unknown) => formatAum(v as number) },
    { key: "risk", header: "Risk score", render: (v: unknown) => <span className={`chip ${(v as number) >= 60 ? "red" : "amber"}`}>{v as number}</span> },
    { key: "reason", header: "Main driver" },
  ];
  return (
    <>
      <ValueNote title="Whole team in one view">Leaders see quota pacing, pipeline and risk across every rep without waiting for a weekly spreadsheet.</ValueNote>
      <div className="grid-4">
        <Kpi label="Avg quota attainment" value={`${avg}%`} what="How far the team is toward its annual sales goal." calc="Each rep's closed AUM this fiscal year divided by their annual quota, averaged across the team's reps." />
        <Kpi label="Team pipeline" value={`$${pipe.toFixed(1)}B`} what="Total value of open deals across the team." calc="Sum of every rep's open pipeline for the latest quarter." />
        <Kpi label="Avg win rate" value={`${win}%`} what="Share of finished deals the team wins." calc="Deals won divided by deals won plus lost over the last four quarters, averaged across reps." />
        <Kpi label="AUM at risk" value={formatAum(team.atRiskAumM)} what="Assets in plans that may leave Vanguard." calc="Sum of AUM for plans with a retention risk score of 50 or higher." />
      </div>
      <div className="card"><h2 className="h-section">Rep leaderboard<InfoTip what="Reps ranked by progress to quota across all regions." calc="Top 5 by quota attainment. If you are outside the top 5, shows the top 4 plus you. Ties are ordered by name. Summary metrics include all reps." /></h2><Table columns={repCols} rows={roster} rowKey={(r: Rep) => r.name} striped /></div>
      <ValueNote title="Coach where it counts">The leaderboard and forecast show which reps and quarters need help, so coaching time goes where it moves the number.</ValueNote>
      <div className="grid-2">
        <div className="card"><h3 className="h-card">Quarterly forecast vs. actual ($B)<InfoTip what="Committed sales compared with what closed." calc="Commit is the team's forecast at the start of each quarter; actual is AUM closed. Q4 is in progress." /></h3>
          <div style={{ height: "calc(var(--spacing-size-14) * 2.5)" }}><ResponsiveContainer><BarChart data={team.forecast}><CartesianGrid stroke="var(--vg-border)" vertical={false} /><XAxis dataKey="q" tick={AX} /><YAxis tick={AX} /><Tooltip /><Legend /><Bar isAnimationActive={false} dataKey="commit" name="Commit" fill="var(--vg-navy)" radius={[4, 4, 0, 0]} /><Bar isAnimationActive={false} dataKey="actual" name="Actual" fill="var(--vg-crimson)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </div>
        <div className="card"><h3 className="h-card">Plans at risk across the team<InfoTip what="Client plans most likely to leave or go to RFP." calc="Risk score 0–100 blends fee reviews, consultant RFP activity and service issues." /></h3><Table columns={riskCols} rows={team.atRisk} rowKey={(r: Risk) => r.client} /></div>
      </div>
      <ValueNote title="Protect revenue early">At-risk plans surface team-wide with their main cause, so leaders can step in before a consultant launches an RFP.</ValueNote>
    </>
  );
}

function Kpi({ label, value, what, calc }: { label: string; value: string; what: string; calc: string }) {
  return <div className="card tight"><span className="tiny muted">{label}<InfoTip what={what} calc={calc} /></span><span className="metric">{value}</span></div>;
}
