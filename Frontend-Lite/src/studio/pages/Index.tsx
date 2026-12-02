import { Link, useNavigate } from "@tanstack/react-router";
import { Badge } from "@/studio/components/ui/badge";
import { Button } from "@/studio/components/ui/button";
import { Input } from "@/studio/components/ui/input";
import { Plus, Search, AlertCircle, ArrowRight, Trash2, RefreshCw } from "lucide-react";
import { useMemo, useState, useEffect, useCallback } from "react";
import type { Rfp } from "@/studio/lib/workflow-types";
import { fetchRfps } from "@/studio/lib/api";
import { NewRfpDialog } from "@/studio/components/workflow/NewRfpDialog";
import { DeleteRfpDialog } from "@/studio/components/workflow/DeleteRfpDialog";
import { cn } from "@/studio/lib/utils";
type QueueFilter = "all" | "prospect" | "rebid" | "hitl" | "completed";

export default function Index() {
  const navigate = useNavigate();
  const [rfps, setRfps] = useState<Rfp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [newRfpOpen, setNewRfpOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const isPipelineComplete = useCallback((rfp: Rfp) => rfp.progress >= 100 && !rfp.hitlPending, []);

  const loadRfps = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(false);
    try {
      const data = await fetchRfps();
      setRfps(data);
      setLastUpdated(new Date());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => { loadRfps(); }, [loadRfps]);

  // Auto-refresh every 15 s (silent — keeps existing rows visible)
  useEffect(() => {
    const id = setInterval(() => loadRfps(true), 15_000);
    return () => clearInterval(id);
  }, [loadRfps]);

  const filtered = useMemo(() => {
    return rfps.filter((r) => {
      const complete = isPipelineComplete(r);
      if (filter === "prospect" && r.type !== "prospect") return false;
      if (filter === "rebid" && r.type !== "rebid") return false;
      if (filter === "hitl" && !r.hitlPending) return false;
      if (filter === "completed" && !complete) return false;
      if (query && !`${r.name} ${r.client}`.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
  }, [rfps, filter, query, isPipelineComplete]);

  const sortedFiltered = useMemo(() => {
    return filtered
      .slice()
      .sort((a, b) => {
        const aComplete = isPipelineComplete(a);
        const bComplete = isPipelineComplete(b);
        // Active work first; completed responses sink to the bottom in All view
        if (filter === "all" && aComplete !== bComplete) {
          return aComplete ? 1 : -1;
        }
        if (filter === "completed") {
          return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
        }
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      });
  }, [filtered, filter, isPipelineComplete]);

  const kpis = useMemo(() => {    const completed = rfps.filter(isPipelineComplete).length;
    const inPipeline = rfps.length - completed;
    const awaiting = rfps.filter((r) => r.hitlPending).length;
    const dueWeek = rfps.filter(
      (r) => !isPipelineComplete(r) && new Date(r.dueAt).getTime() - Date.now() < 7 * 86400000,
    ).length;
    return { inPipeline, completed, awaiting, dueWeek };
  }, [rfps, isPipelineComplete]);

  return (
    <div className="min-h-screen bg-background">
      {/* Top bar */}
      <header className="border-b border-border bg-card">
        <div className="max-w-[1480px] mx-auto px-6 h-14 flex items-center gap-6">
          <Link to="/studio" className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-sm bg-primary flex items-center justify-center text-primary-foreground font-serif font-bold text-sm">R</div>
            <span className="font-serif text-base font-semibold tracking-tight">RFP Orchestrator</span>
            <span className="text-xs text-muted-foreground ml-1">Response Operations</span>
          </Link>
          <div className="ml-auto flex items-center gap-3">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search RFPs…"
                className="pl-8 h-9 w-64 bg-background"
              />
            </div>
            <Button size="sm" className="h-9 bg-primary hover:bg-primary-hover" onClick={() => setNewRfpOpen(true)}>
              <Plus className="h-4 w-4 mr-1.5" /> New RFP
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-[1480px] mx-auto px-6 py-8">
        {/* Title row */}
        <div className="flex items-end justify-between mb-6">
          <div>
            <h1 className="text-3xl font-serif font-semibold tracking-tight">RFP Response Queue</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {sortedFiltered.length} shown · {kpis.completed} completed · {kpis.inPipeline} in pipeline · {kpis.awaiting} awaiting review
            </p>
          </div>
          <div className="text-xs text-muted-foreground tabular flex items-center gap-2">
            <button
              onClick={() => loadRfps()}
              disabled={loading}
              className="flex items-center gap-1 hover:text-foreground transition-colors disabled:opacity-40"
              title="Refresh"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
            {lastUpdated && (
              <span className="text-muted-foreground/60">
                · Updated {lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </span>
            )}
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <KpiCard label="In Pipeline" value={kpis.inPipeline} hint="Still running agents" />
          <KpiCard label="Completed" value={kpis.completed} hint="Draft approved & ready" />
          <KpiCard label="Awaiting Human Review" value={kpis.awaiting} hint="Across all checkpoints" accent />
          <KpiCard label="Due This Week" value={kpis.dueWeek} hint="Active · next 7 days" />
        </div>

        {/* Filter chips */}
        <div className="flex items-center gap-1.5 mb-3 flex-wrap">
          {(
            [
              ["all", "All"],
              ["prospect", "Prospects"],
              ["rebid", "Rebids"],
              ["hitl", "Awaiting Review"],
              ["completed", "Completed"],
            ] as const
          ).map(([f, label]) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                "text-xs px-3 h-7 rounded-sm border transition-colors tabular",
                filter === f
                  ? "bg-foreground text-background border-foreground"
                  : "bg-card text-muted-foreground border-border hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
          <div className="ml-auto text-xs text-muted-foreground">
            {filter === "completed"
              ? "Newest uploads first"
              : filter === "all"
                ? "Active first · completed at bottom"
                : "Sorted by due date (soonest first)"}
          </div>
        </div>

        {/* Table */}
        <div className="card-surface rounded-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-secondary/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left font-medium py-2.5 px-4">RFP / Client</th>
                <th className="text-left font-medium py-2.5 px-3">Type</th>
                <th className="text-left font-medium py-2.5 px-3">Uploaded</th>
                <th className="text-left font-medium py-2.5 px-3">Due</th>
                <th className="text-left font-medium py-2.5 px-3">Current Stage</th>
                <th className="text-left font-medium py-2.5 px-3">HITL</th>
                <th className="text-left font-medium py-2.5 px-3 w-40">Progress</th>
                <th className="w-20"></th>
              </tr>
            </thead>
            <tbody>
              {loading && rfps.length === 0
                ? Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="border-t border-border">
                    <td className="py-3 px-4">
                      <div className="h-3.5 w-48 bg-secondary rounded-sm animate-pulse" />
                      <div className="h-2.5 w-32 bg-secondary/70 rounded-sm animate-pulse mt-1.5" />
                    </td>
                    <td className="px-3"><div className="h-5 w-16 bg-secondary rounded-sm animate-pulse" /></td>
                    <td className="px-3"><div className="h-3.5 w-14 bg-secondary rounded-sm animate-pulse" /></td>
                    <td className="px-3"><div className="h-3.5 w-12 bg-secondary rounded-sm animate-pulse" /></td>                    <td className="px-3"><div className="h-3.5 w-28 bg-secondary rounded-sm animate-pulse" /></td>
                    <td className="px-3"><div className="h-3.5 w-8 bg-secondary rounded-sm animate-pulse" /></td>
                    <td className="px-3"><div className="h-1.5 w-full bg-secondary rounded-sm animate-pulse" /></td>
                    <td />
                  </tr>
                ))
              : error ? (
                <tr><td colSpan={8} className="py-10 text-center text-sm text-muted-foreground">
                  <AlertCircle className="h-4 w-4 mx-auto mb-2 text-destructive" />
                  Could not reach the server. <button onClick={() => loadRfps()} className="underline hover:text-foreground">Retry</button>
                </td></tr>
              ) : sortedFiltered.length === 0 ? (
                <tr><td colSpan={8} className="py-10 text-center text-xs text-muted-foreground">
                  {rfps.length === 0 ? "No RFPs found. Create one to get started." : "No matches for current filters."}
                </td></tr>
              ) : (
              sortedFiltered.map((r) => {
                  const complete = isPipelineComplete(r);
                  const daysOut = Math.ceil((new Date(r.dueAt).getTime() - Date.now()) / 86400000);
                  const urgent = !complete && daysOut <= 7;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => navigate({ to: "/studio/rfp/$id", params: { id: r.id } })}
                      className="border-t border-border cursor-pointer transition-colors group hover:bg-secondary/40"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-foreground">{r.name}</span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {formatClientName(r.client)}
                        </div>
                      </td>
                      <td className="px-3">
                        <Badge
                          variant="outline"
                          className={
                            r.type === "prospect"
                              ? "border-primary/30 text-primary bg-primary/5 rounded-sm font-normal"
                              : "border-muted-foreground/30 text-muted-foreground bg-muted/40 rounded-sm font-normal"
                          }
                        >
                          {r.type === "prospect" ? "Prospect" : "Rebid"}
                        </Badge>
                      </td>
                      <td className="px-3 tabular">
                        <div className="text-foreground text-xs">
                          {formatShortDate(r.submittedAt)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatRelativePast(r.submittedAt)}
                        </div>
                      </td>
                      <td className="px-3 tabular">
                        <div className={urgent ? "text-primary font-medium" : "text-foreground"}>
                          {formatShortDate(r.dueAt)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {complete
                            ? "Closed"
                            : daysOut > 0
                              ? `in ${daysOut}d`
                              : `${-daysOut}d overdue`}
                        </div>
                      </td>
                      <td className="px-3">
                        {complete ? (
                          <Badge
                            variant="outline"
                            className="rounded-full border-destructive/30 bg-destructive/10 text-destructive font-semibold text-[9px] tracking-[0.16em] gap-0 px-2 py-0 h-[18px] shadow-none"
                          >
                            COMPLETED
                          </Badge>
                        ) : (
                          <span className="text-foreground">{r.stage}</span>
                        )}
                      </td>
                      <td className="px-3">
                        {complete ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : r.hitlPending ? (
                          <div className="flex items-center gap-1.5 text-xs text-accent-foreground">
                            <AlertCircle className="h-3.5 w-3.5 text-accent" />
                            <span className="capitalize">{r.hitlPending}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 bg-secondary rounded-sm overflow-hidden">
                            <div
                              className={cn(
                                "h-full transition-all duration-700",
                                complete ? "w-full bg-muted-foreground/45" : "bg-foreground/80",
                              )}
                              style={complete ? undefined : { width: `${r.progress}%` }}
                            />
                          </div>
                          <span className="text-xs tabular text-muted-foreground w-10 text-right">
                            {complete ? "Done" : `${r.progress}%`}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget({ id: r.id, name: r.name });
                            }}
                            className="p-1.5 rounded-sm text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10 transition-colors opacity-0 group-hover:opacity-100"
                            title="Delete RFP"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                        </div>
                      </td>
                    </tr>                  );  // end map
                })
              )
            }
            </tbody>
          </table>
        </div>

      </main>

      <NewRfpDialog
        open={newRfpOpen}
        onClose={() => setNewRfpOpen(false)}
        onCreated={loadRfps}
        existingNames={rfps.map((r) => r.name)}
      />
      <DeleteRfpDialog
        rfp={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={loadRfps}
      />
    </div>
  );
}

function formatClientName(client: string): string {
  return client
    .replace(/,\s*(Inc\.?|LLC|L\.L\.C\.|Corp\.?|Corporation|Ltd\.?)\.?\s*$/i, "")
    .trim();
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

function formatRelativePast(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return `${Math.floor(days / 30)}mo ago`;
}
function KpiCard({
  label,
  value,
  hint,
  accent,
  success,
}: {
  label: string;
  value: string | number;
  hint: string;
  accent?: boolean;
  success?: boolean;
}) {
  return (
    <div className="card-surface rounded-sm p-4">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div
        className={`mt-2 font-serif text-3xl font-semibold tabular ${
          accent ? "text-accent" : success ? "text-success" : "text-foreground"
        }`}
      >
        {value}
      </div>
      <div className="text-xs text-muted-foreground mt-1">{hint}</div>
    </div>
  );
}
