import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouteContext } from "@tanstack/react-router";
import { CLIENTS, INITIAL_CRM_CARDS, INITIAL_NBAS, type ClientId, type CrmCard, type Nba } from "@/lib/vanguard-data";
import { nextHygiene } from "@/lib/crm-parse";
import { fetchRfps } from "@/studio/lib/api";
import type { Rfp } from "@/studio/lib/workflow-types";

const SELECTED_RUN_KEY = "vg.rfpHub.selectedRunId";

const isRunComplete = (r: Rfp) => r.progress >= 100 && !r.hitlPending;

/**
 * Same order as the RFP Studio queue's "All" view: active runs first, then by due date.
 * Ties fall back to newest submitted, then id, because the backend's row order varies between polls.
 */
export function sortLikeStudioQueue(rfps: Rfp[]): Rfp[] {
  return rfps.slice().sort((a, b) => {
    const ac = isRunComplete(a), bc = isRunComplete(b);
    if (ac !== bc) return ac ? 1 : -1;
    return (
      new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime() ||
      new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime() ||
      a.id.localeCompare(b.id)
    );
  });
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Most recently submitted run whose backend client name matches the plan sponsor. */
export function findSponsorRfp(rfps: Rfp[], sponsor: string): Rfp | undefined {
  const s = norm(sponsor);
  return rfps
    .filter((r) => {
      const c = norm(r.client ?? "");
      return c.length > 0 && (c.includes(s) || s.includes(c));
    })
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())[0];
}

export interface Toast { id: number; title: string; subtitle?: string; variant: "primary" | "success" | "error"; }
export interface ChatMsg { id: string; role: "user" | "bot"; text?: string; cardId?: string; }
export interface Objective { id: string; label: string; progress: number; }

interface Store {
  clientId: ClientId; setClientId: (id: ClientId) => void;
  copilotOpen: boolean; setCopilotOpen: (v: boolean) => void;
  hygiene: number; nbas: Nba[]; completeNba: (id: string) => void; addNba: (n: Nba) => void;
  cards: CrmCard[]; syncCard: (id: string, value?: string) => void; dismissCard: (id: string) => void; addCard: (c: CrmCard) => void;
  completeness: Record<ClientId, number>; fieldOverrides: Record<string, string>;
  messages: ChatMsg[]; pushMessage: (m: ChatMsg) => void;
  objectives: Objective[]; addObjective: (label: string) => void;
  convertedLeads: string[]; convertLead: (id: string) => void;
  tourOn: boolean; setTourOn: (v: boolean) => void;
  toasts: Toast[]; toast: (t: Omit<Toast, "id">) => void; dismissToast: (id: number) => void;
  /** RFP Orchestrator runs in RFP Studio queue order; null until the first load finishes. */
  rfps: Rfp[] | null; rfpsFailed: boolean;
  rfpId: string | null; setRfpId: (id: string) => void;
  /** Run picked in the RFP Studio Hub dropdown, defaulting to the plan sponsor's run, then the top of the queue. */
  selectedRfp: Rfp | null;
}

const Ctx = createContext<Store | null>(null);
export const useHub = () => { const c = useContext(Ctx); if (!c) throw new Error("HubProvider missing"); return c; };

export function HubProvider({ children }: { children: ReactNode }) {
  const { user } = useRouteContext({ from: "/_hub" });
  const [clientId, setClientId] = useState<ClientId>("meridian");
  const [copilotOpen, setCopilotOpen] = useState(true);
  const [hygiene, setHygiene] = useState(91);
  const [nbas, setNbas] = useState(INITIAL_NBAS);
  const [cards, setCards] = useState(INITIAL_CRM_CARDS);
  const [completeness, setCompleteness] = useState(() => Object.fromEntries(CLIENTS.map((c) => [c.id, c.crmCompleteness])) as Record<ClientId, number>);
  const [fieldOverrides, setFieldOverrides] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<ChatMsg[]>([
    { id: "b0", role: "bot", text: `Good morning, ${user.firstName}. I reviewed your Oct 24 Meridian Health call and found 3 Dynamics 365 updates. Confirm, edit, or dismiss each below.` },
    ...INITIAL_CRM_CARDS.map((c) => ({ id: `m-${c.id}`, role: "bot" as const, cardId: c.id })),
  ]);
  const [objectives, setObjectives] = useState<Objective[]>([
    { id: "o1", label: "Deepen relationships with 5 Mercer lead consultants in the Midwest", progress: 60 },
    { id: "o2", label: "Pitch Vanguard Cash Plus / Stable Value to 4 healthcare clients", progress: 25 },
  ]);
  const [convertedLeads, setConverted] = useState<string[]>([]);
  const [tourOn, setTourOn] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [rfps, setRfps] = useState<Rfp[] | null>(null);
  const [rfpsFailed, setRfpsFailed] = useState(false);
  const [rfpId, setRfpIdState] = useState<string | null>(null);

  useEffect(() => {
    setRfpIdState(sessionStorage.getItem(SELECTED_RUN_KEY));
    let cancelled = false;
    const load = () =>
      fetchRfps()
        .then((r) => { if (!cancelled) { setRfps(sortLikeStudioQueue(r)); setRfpsFailed(false); } })
        .catch(() => { if (!cancelled) { setRfps((prev) => prev ?? []); setRfpsFailed(true); } });
    load();
    const t = setInterval(load, 15_000);
    return () => { cancelled = true; clearInterval(t); };
  }, []);

  const setRfpId = useCallback((id: string) => { setRfpIdState(id); sessionStorage.setItem(SELECTED_RUN_KEY, id); }, []);
  const selectedRfp = useMemo(() => {
    if (!rfps?.length) return null;
    const sponsor = CLIENTS.find((c) => c.id === clientId)?.name ?? "";
    return rfps.find((r) => r.id === rfpId) ?? findSponsorRfp(rfps, sponsor) ?? rfps[0];
  }, [rfps, rfpId, clientId]);

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all.slice(-2), { ...t, id }]);
    setTimeout(() => dismissToast(id), 4000);
  }, [dismissToast]);

  const syncCard = useCallback((id: string, value?: string) => {
    const card = cards.find((c) => c.id === id);
    if (!card || card.status !== "pending") return;
    const v = value ?? card.value;
    setCards((all) => all.map((c) => (c.id === id ? { ...c, value: v, status: "synced" } : c)));
    setHygiene(nextHygiene);
    setCompleteness((m) => ({ ...m, [card.clientId]: Math.min(100, m[card.clientId] + 4) }));
    setFieldOverrides((f) => ({ ...f, [`${card.clientId}:${card.field}`]: v }));
    toast({ variant: "success", title: "Synced to Dynamics 365", subtitle: `${card.field} = ${v}` });
  }, [cards, toast]);

  const value = useMemo<Store>(() => ({
    clientId, setClientId, copilotOpen, setCopilotOpen, hygiene, nbas, cards, completeness, fieldOverrides, messages, objectives, convertedLeads, toasts, toast, dismissToast, syncCard, tourOn, setTourOn,
    rfps, rfpsFailed, rfpId, setRfpId, selectedRfp,
    completeNba: (id) => { setNbas((all) => all.map((n) => (n.id === id ? { ...n, done: true } : n))); toast({ variant: "success", title: "Next Best Action completed", subtitle: "Scorecard NBA completion rate updated" }); },
    addNba: (n) => setNbas((all) => [n, ...all]),
    dismissCard: (id) => setCards((all) => all.map((c) => (c.id === id ? { ...c, status: "dismissed" } : c))),
    addCard: (c) => setCards((all) => [...all, c]),
    pushMessage: (m) => setMessages((all) => [...all, m]),
    addObjective: (label) => { setObjectives((o) => [...o, { id: `o${Date.now()}`, label, progress: 0 }]); toast({ variant: "primary", title: "Custom objective added", subtitle: label }); },
    convertLead: (id) => { setConverted((c) => [...c, id]); toast({ variant: "success", title: "Dynamics 365 opportunity created", subtitle: "Outreach email drafted in Outlook" }); },
  }), [clientId, copilotOpen, hygiene, nbas, cards, completeness, fieldOverrides, messages, objectives, convertedLeads, toasts, toast, dismissToast, syncCard, tourOn, rfps, rfpsFailed, rfpId, setRfpId, selectedRfp]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Book-wide NBA completion: 44 of 50 tracked actions done (88%); the 6 open ones live in this demo. */
export const nbaRate = (nbas: Nba[]) => Math.round(((44 + nbas.filter((n) => n.done).length) / 50) * 100);
