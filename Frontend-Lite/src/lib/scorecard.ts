import { createServerFn } from "@tanstack/react-start";

export interface ScorecardData {
  rep: { id: string; name: string; title: string; region: string; segment: string; scope: "team" | "individual"; repCount: number };
  asOf: string;
  kpis: {
    bookAumM: number; currentPlans: number; prospects: number;
    newAumUsdM: number; quotaUsdM: number; quotaPct: number;
    safePct: number; flaggedPlans: string[];
    participationPct: number; hygienePct: number;
  };
  nba: {
    total: number; completed: number; openTotal: number;
    open: { id: string; clientName: string; action: string; outcome: string; priority: "High" | "Medium" | "Low"; due: string }[];
  };
  touchpoints: { thisMonth: number; weekly: { week: string; executive: number; consultant: number }[] };
  bookByIndustry: { name: string; aum: number }[];
  bookByConsultant: { name: string; aum: number }[];
  clients: { id: string; name: string; status: "Current" | "Prospect"; aum: number; participants: number; consultant: string; detail: string }[];
  team: {
    repCount: number; label: string;
    reps: { name: string; region: string; attainment: number; winRate: number; pipeline: number; cycle: number }[];
    forecast: { q: string; commit: number; actual: number }[];
    atRisk: { client: string; rep: string; aum: number; risk: number; reason: string }[];
    atRiskAumM: number;
  };
}

export type ScorecardResult = { ok: true; data: ScorecardData } | { ok: false; error: string };

/** Territory Scorecard data for the signed-in rep, read from the FastAPI backend (workbook data). */
export const getScorecard = createServerFn({ method: "GET" }).handler(async (): Promise<ScorecardResult> => {
  const { readSessionUser } = await import("./auth.server");
  const { BackendUnavailableError, backendFetch } = await import("./backend.server");
  const user = await readSessionUser();
  if (!user) return { ok: false, error: "Your session has expired. Please sign in again." };
  try {
    const res = await backendFetch(`/api/vanguard/scorecard?rep=${encodeURIComponent(user.name)}`);
    if (!res.ok) return { ok: false, error: `The sales data service could not load the scorecard for ${user.name} (HTTP ${res.status}).` };
    return { ok: true, data: (await res.json()) as ScorecardData };
  } catch (e) {
    return { ok: false, error: e instanceof BackendUnavailableError ? e.message : "Could not load the scorecard." };
  }
});
