export type ClientId = "apex" | "meridian" | "horizon" | "cascade";
export type SignalSource = "external" | "crm" | "marketing";

export interface Signal { id: string; source: SignalSource; title: string; detail: string; when: string; tone: "positive" | "risk" | "neutral"; }
export interface Nba { id: string; clientId: ClientId; action: string; outcome: string; priority: "High" | "Medium" | "Low"; due: string; done: boolean; }
export interface CrmCard { id: string; clientId: ClientId; insight: string; target: string; field: string; value: string; status: "pending" | "synced" | "dismissed"; }
export interface Meeting { id: string; date: string; title: string; summary: string; themes: string[]; sentiment: number; }

export interface Client {
  id: ClientId; name: string; type: string; aum: number; participants: number; consultant: string; tier: string;
  propensity: number; risk: number; crmCompleteness: number; storyline: string; riskDrivers: string[];
  signals: Signal[]; transcript: string; notes: string;
  analysis: { summary: string[]; themes: string[]; risks: { label: string; severity: "High" | "Medium" | "Low" }[] };
  history: Meeting[]; closeDate: string;
}

export const REP = { name: "Sarah Jenkins", initials: "SJ", title: "Senior Institutional Sales Director — Mega & Large Market DC Plans", segment: "Mega/Large Corporate DC & Healthcare 403(b)", consultantFocus: "Mercer & Callan" };

export const formatAum = (v: number) => (v >= 1000 ? `$${(v / 1000).toFixed(2)}B` : `$${v}M`);

export const CLIENTS: Client[] = [
  {
    id: "apex", name: "Apex Global Manufacturing", type: "Current Client", aum: 1850, participants: 24500, consultant: "Mercer", tier: "Vanguard Mega DC",
    propensity: 92, risk: 18, crmCompleteness: 84, closeDate: "Jan 31, 2027",
    storyline: "Acquired a 3,200-employee robotics subsidiary. Strong web engagement on Financial Wellness and Managed Account Advice pages. Poised for plan consolidation plus Managed Advice upsell (+$240M AUM potential).",
    riskDrivers: ["Subsidiary plan on a competing recordkeeper", "Integration timeline not yet confirmed"],
    signals: [
      { id: "a1", source: "external", title: "SEC 8-K: Robotics subsidiary acquisition closed", detail: "Adds ~3,200 employees on a separate 401(k) with an incumbent recordkeeper.", when: "2 days ago", tone: "positive" },
      { id: "a2", source: "marketing", title: "Managed Account Advice page — 14 visits", detail: "HR Benefits VP and Treasury team viewed advice pricing and outcomes research.", when: "3 days ago", tone: "positive" },
      { id: "a3", source: "crm", title: "Mercer TDF review meeting logged", detail: "Mercer lead consultant reviewed Target Retirement lineup with the committee.", when: "5 days ago", tone: "neutral" },
      { id: "a4", source: "marketing", title: "Financial Wellness whitepaper downloaded", detail: "\"Participant wellness in M&A transitions\" — 3 downloads from apexglobal.com.", when: "1 week ago", tone: "positive" },
      { id: "a5", source: "external", title: "Form 5500: Subsidiary plan fees 18 bps above benchmark", detail: "Consolidation case strengthens on admin fee savings.", when: "2 weeks ago", tone: "positive" },
    ],
    transcript: "[00:02] Sarah: Thanks for making time. How is the robotics integration going?\n[00:15] Dana (VP Benefits): Busy. We want one plan by mid-2027, and the board is asking about advice for the new population.\n[01:04] Dana: Mercer approved the TDF lineup last week, so the committee is comfortable there.\n[02:20] Sarah: That timing works for a consolidation plus Managed Advice rollout.",
    notes: "Dana confirmed single-plan goal by mid-2027. Mercer approved TDF lineup. Interest in Managed Advice for robotics population. Next: pricing for consolidated plan.",
    analysis: {
      summary: ["Client targets single-plan consolidation by mid-2027 after robotics acquisition.", "Mercer has approved the Target Retirement lineup — no investment objections.", "Board interest in Managed Account Advice for 3,200 new participants (+$240M potential)."],
      themes: ["#M&AConsolidation", "#ManagedAdvice", "#TargetDateFunds"],
      risks: [{ label: "Incumbent recordkeeper may offer retention pricing on subsidiary plan", severity: "Medium" }, { label: "Integration timeline slippage", severity: "Low" }],
    },
    history: [
      { id: "h1", date: "Q4 2026", title: "Consolidation discovery", summary: "Single-plan goal confirmed; advice interest high.", themes: ["#M&AConsolidation"], sentiment: 88 },
      { id: "h2", date: "Q3 2026", title: "Annual plan review", summary: "Participation up 3 pts; auto-escalation adopted.", themes: ["#PlanDesign"], sentiment: 82 },
      { id: "h3", date: "Q2 2026", title: "Mercer TDF diligence", summary: "TDF glide path benchmarked favorably.", themes: ["#TargetDateFunds"], sentiment: 78 },
      { id: "h4", date: "Q1 2026", title: "Fee renewal", summary: "Renewed at existing tier; minor fee questions.", themes: ["#FeeCompression"], sentiment: 71 },
    ],
  },
  {
    id: "meridian", name: "Meridian Health System", type: "Current Client", aum: 940, participants: 14200, consultant: "Callan", tier: "403(b) & 401(k) Dual Plan",
    propensity: 41, risk: 78, crmCompleteness: 72, closeDate: "Mar 31, 2027",
    storyline: "New CFO appointed 45 days ago. CRM signal and a recent call transcript indicate Fidelity pitched a bundled fee credit. CFO Sentiment and Fee Benchmark Date are missing in Dynamics 365.",
    riskDrivers: ["New CFO with no Vanguard relationship", "Fidelity bundled fee credit pitch", "Callan-led Q1 fee benchmark review"],
    signals: [
      { id: "m1", source: "crm", title: "Competitive mention: Fidelity bundled fee credit", detail: "Logged by service team after a plan committee call.", when: "1 day ago", tone: "risk" },
      { id: "m2", source: "external", title: "Press release: New CFO, Robert Hale", detail: "Former CFO of a regional system that consolidated with Fidelity in 2024.", when: "45 days ago", tone: "risk" },
      { id: "m3", source: "crm", title: "Callan RFI request for fee benchmarking", detail: "Callan requested an updated fee schedule and service model.", when: "6 days ago", tone: "risk" },
      { id: "m4", source: "marketing", title: "Low engagement on Q3 plan sponsor webinar", detail: "No attendees from Meridian, down from 4 last quarter.", when: "3 weeks ago", tone: "neutral" },
    ],
    transcript: "[00:05] Sarah: Congratulations to Robert on joining. How is the committee thinking about 2027?\n[00:40] Linda (Benefits Dir.): Robert wants everything benchmarked. Callan is leading a Q1 fee review.\n[01:30] Linda: Honestly, Fidelity came in with a bundled fee credit and it got his attention.\n[02:45] Sarah: Let's get you our CIT fee tiers and a Callan pre-brief before then.",
    notes: "New CFO wants full benchmark. Callan leading Q1 fee review. Fidelity pitched bundled fee credit. Need CIT fee comparison + CFO intro meeting.",
    analysis: {
      summary: ["New CFO Robert Hale is driving a full benchmark of plan costs.", "Callan will lead a Q1 2027 fee benchmark review.", "Fidelity pitched a bundled fee credit that has the CFO's attention."],
      themes: ["#FeeCompression", "#CompetitiveThreat", "#TargetDateFunds"],
      risks: [{ label: "Fidelity bundled fee credit — direct competitive threat", severity: "High" }, { label: "No relationship with new CFO", severity: "High" }, { label: "Webinar engagement declining", severity: "Medium" }],
    },
    history: [
      { id: "h1", date: "Q4 2026", title: "Committee check-in", summary: "Fidelity pitch disclosed; fee review in Q1.", themes: ["#FeeCompression"], sentiment: 46 },
      { id: "h2", date: "Q3 2026", title: "CFO transition", summary: "Prior CFO departed; interim lead cautious.", themes: ["#Leadership"], sentiment: 61 },
      { id: "h3", date: "Q2 2026", title: "403(b) service review", summary: "Service scores strong; call center praised.", themes: ["#Service"], sentiment: 79 },
      { id: "h4", date: "Q1 2026", title: "Annual review", summary: "Healthy relationship; stable value discussed.", themes: ["#StableValue"], sentiment: 83 },
    ],
  },
  {
    id: "horizon", name: "Horizon Aerospace Corp", type: "Active RFP Prospect", aum: 1300, participants: 11800, consultant: "Aon", tier: "Prospect — Mega DC",
    propensity: 74, risk: 35, crmCompleteness: 88, closeDate: "Feb 15, 2027",
    storyline: "RFP Stage 3 in flight. Risk review and pricing complete; draft proposal 90% ready for Aon submission.",
    riskDrivers: ["Two other finalists in the search", "Aon emphasizes cybersecurity scoring"],
    signals: [
      { id: "z1", source: "crm", title: "RFP pricing model approved (4.2 bps all-in)", detail: "Institutional pricing desk approved custom model.", when: "2 days ago", tone: "positive" },
      { id: "z2", source: "external", title: "Aon search update: 3 finalists", detail: "Finalist presentations scheduled for January.", when: "1 week ago", tone: "neutral" },
      { id: "z3", source: "marketing", title: "Cybersecurity whitepaper viewed 9 times", detail: "Horizon IT security team engaged with participant data protection content.", when: "1 week ago", tone: "positive" },
    ],
    transcript: "[00:10] Sarah: Where is Aon in scoring?\n[00:30] Aon (J. Park): Pricing is competitive. Cyber and advice methodology are the tiebreakers.",
    notes: "Aon: pricing competitive; cyber + advice methodology are tiebreakers. Finalist presentations January.",
    analysis: {
      summary: ["Pricing is competitive among the three finalists.", "Cybersecurity and advice methodology are tiebreakers.", "Finalist presentations scheduled for January."],
      themes: ["#RFP", "#Cybersecurity", "#ManagedAdvice"],
      risks: [{ label: "Two competing finalists", severity: "Medium" }],
    },
    history: [
      { id: "h1", date: "Q4 2026", title: "Aon finalist notice", summary: "Advanced to final 3.", themes: ["#RFP"], sentiment: 76 },
      { id: "h2", date: "Q3 2026", title: "RFP received", summary: "142 questions; 6-week window.", themes: ["#RFP"], sentiment: 70 },
      { id: "h3", date: "Q2 2026", title: "Aon intro", summary: "Capabilities overview with Aon.", themes: ["#Consultant"], sentiment: 65 },
      { id: "h4", date: "Q1 2026", title: "Market intel", summary: "Incumbent contract expiry flagged.", themes: ["#Prospecting"], sentiment: 60 },
    ],
  },
  {
    id: "cascade", name: "Cascade Renewable Energy", type: "Predictive Lead", aum: 620, participants: 5400, consultant: "CAPTRUST", tier: "Prospect — Large Market",
    propensity: 81, risk: 20, crmCompleteness: 54, closeDate: "Jun 30, 2027",
    storyline: "DOL Form 5500 filing flagged above-benchmark recordkeeping admin fees and TDF underperformance with the incumbent provider.",
    riskDrivers: ["No existing relationship", "CAPTRUST favors open-architecture"],
    signals: [
      { id: "c1", source: "external", title: "Form 5500: Admin fees 22 bps above benchmark", detail: "Recordkeeping costs well above peer median for plan size.", when: "4 days ago", tone: "positive" },
      { id: "c2", source: "external", title: "Incumbent TDF series trails benchmark 3 yrs", detail: "Underperformance of 1.1% annualized vs. category.", when: "4 days ago", tone: "positive" },
      { id: "c3", source: "marketing", title: "\"How America Saves 2026\" downloaded", detail: "Two downloads from cascade-renew.com HR domain.", when: "2 weeks ago", tone: "positive" },
    ],
    transcript: "No calls logged yet. Paste a transcript or use typed notes.",
    notes: "No meetings yet. Target CAPTRUST intro.",
    analysis: {
      summary: ["Form 5500 shows admin fees 22 bps above benchmark.", "Incumbent TDF has trailed its benchmark for 3 years.", "HR team is researching Vanguard participant outcomes."],
      themes: ["#FeeCompression", "#TargetDateFunds", "#Prospecting"],
      risks: [{ label: "No warm relationship yet", severity: "Medium" }],
    },
    history: [
      { id: "h1", date: "Q4 2026", title: "Lead flagged", summary: "Form 5500 anomaly detected.", themes: ["#Prospecting"], sentiment: 60 },
      { id: "h2", date: "Q3 2026", title: "Web engagement", summary: "Research downloads.", themes: ["#Marketing"], sentiment: 55 },
      { id: "h3", date: "Q2 2026", title: "—", summary: "No activity.", themes: [], sentiment: 50 },
      { id: "h4", date: "Q1 2026", title: "—", summary: "No activity.", themes: [], sentiment: 50 },
    ],
  },
];

export const INITIAL_NBAS: Nba[] = [
  { id: "n1", clientId: "meridian", action: "Send Vanguard Target Retirement Trust CIT fee comparison & schedule Callan consultant pre-brief", outcome: "Counter the Fidelity fee credit narrative and cut attrition risk by ~35%", priority: "High", due: "Nov 14", done: false },
  { id: "n2", clientId: "meridian", action: "Request executive intro meeting with new CFO Robert Hale", outcome: "Build a CFO-level relationship before the Q1 fee review", priority: "High", due: "Nov 18", done: false },
  { id: "n3", clientId: "apex", action: "Deliver consolidated plan pricing incl. robotics subsidiary", outcome: "Secure +$240M AUM from plan consolidation", priority: "High", due: "Nov 20", done: false },
  { id: "n4", clientId: "apex", action: "Share Managed Account Advice outcomes study with Mercer", outcome: "Lift Advice attach rate to 45% for the new population", priority: "Medium", due: "Nov 25", done: false },
  { id: "n5", clientId: "horizon", action: "Finalize cybersecurity section with SME sign-off", outcome: "Win Aon tiebreaker scoring on cyber", priority: "High", due: "Nov 16", done: false },
  { id: "n6", clientId: "cascade", action: "Request CAPTRUST intro with fee benchmark one-pager", outcome: "Open a $620M recordkeeping opportunity", priority: "Medium", due: "Dec 2", done: false },
];

export const INITIAL_CRM_CARDS: CrmCard[] = [
  { id: "k1", clientId: "meridian", insight: "From your Oct 24 call with Meridian Health, you mentioned Callan is leading a Q1 fee benchmark review and Fidelity pitched a bundled fee credit.", target: "Opportunity Risk", field: "Competitive Threat", value: "High (Fidelity)", status: "pending" },
  { id: "k2", clientId: "meridian", insight: "Callan's Q1 review sets the next fee benchmark date.", target: "Account", field: "Next Fee Review Date", value: "Q1 2027", status: "pending" },
  { id: "k3", clientId: "meridian", insight: "Linda said the new CFO \"wants everything benchmarked\" and the Fidelity offer \"got his attention.\"", target: "Contact: Robert Hale (CFO)", field: "CFO Sentiment", value: "Cautious — price-sensitive", status: "pending" },
];

export const BOOK_BY_INDUSTRY = [
  { name: "Manufacturing", aum: 4.8 }, { name: "Healthcare", aum: 3.6 }, { name: "Aerospace", aum: 2.1 }, { name: "Energy", aum: 1.9 }, { name: "Tech", aum: 1.8 },
];
export const BOOK_BY_CONSULTANT = [
  { name: "Mercer", aum: 5.2 }, { name: "Callan", aum: 3.4 }, { name: "Aon", aum: 2.6 }, { name: "CAPTRUST", aum: 1.7 }, { name: "Direct", aum: 1.3 },
];
export const TOUCHPOINTS = [
  { week: "W1", executive: 3, consultant: 2 }, { week: "W2", executive: 4, consultant: 3 }, { week: "W3", executive: 3, consultant: 4 }, { week: "W4", executive: 2, consultant: 3 },
];

export interface Lead { id: string; name: string; aum: number; participants: number; consultant: string; incumbent: string; score: number; signals: string[]; trigger: string; vulnerability: string; alignment: string; }
export const LEADS: Lead[] = [
  { id: "l1", name: "Cascade Renewable Energy", aum: 620, participants: 5400, consultant: "CAPTRUST", incumbent: "Empower", score: 91, signals: ["Public Form 5500 Filing Anomaly", "Vanguard Institutional Web Whitepaper Downloads"], trigger: "2026 Form 5500 shows recordkeeping admin fees 22 bps above benchmark and a TDF series trailing benchmark by 1.1% annualized over 3 years.", vulnerability: "Incumbent has not repriced since 2021; participant complaints on advice access.", alignment: "CAPTRUST runs a formal fee benchmark every 3 years — next due Q2 2027." },
  { id: "l2", name: "St. Brendan Regional Hospitals", aum: 480, participants: 7100, consultant: "Callan", incumbent: "TIAA", score: 84, signals: ["Executive C-Suite Change", "Public Form 5500 Filing Anomaly"], trigger: "New CHRO from a Vanguard client system appointed 30 days ago.", vulnerability: "Multiple 403(b) vendors; consolidation pressure.", alignment: "Callan is your strongest healthcare relationship." },
  { id: "l3", name: "Northline Industrial Group", aum: 1100, participants: 9800, consultant: "Mercer", incumbent: "Fidelity", score: 79, signals: ["M&A Activity"], trigger: "Announced merger with Kessler Tools — two plans to consolidate.", vulnerability: "Merger creates a natural RFP event.", alignment: "Mercer lead consultant also advises Apex Global." },
  { id: "l4", name: "Bluewater Logistics", aum: 350, participants: 4200, consultant: "Aon", incumbent: "Principal", score: 72, signals: ["Vanguard Institutional Web Whitepaper Downloads"], trigger: "Benefits team downloaded 4 Managed Advice papers in 10 days.", vulnerability: "No personalized advice offering today.", alignment: "Aon is evaluating advice providers for its client base." },
];

export const RFP_STAGES = [
  { label: "RFP Ingestion & Parsing", description: "142 questions extracted" },
  { label: "Pricing & Fee Modeling", description: "Custom bps model approved" },
  { label: "Legal & Risk Review", description: "Fiduciary & cyber clauses cleared" },
  { label: "Proposal Draft & Citations", description: "AI draft 90% — SME sign-off" },
];

export const ORG_OBJECTIVES = [
  { label: "Net New Institutional Flows", current: 1.18, goal: 1.5, unit: "B" },
  { label: "Plan Retention", current: 94, goal: 96, unit: "%" },
  { label: "NBA Execution Rate", current: 88, goal: 85, unit: "%" },
  { label: "Advice Attach Rate", current: 38.4, goal: 40, unit: "%" },
];

/* ---------- Market intelligence (synthetic) ---------- */
export const COMPETITORS = [
  { name: "Fidelity", share: 31, aum: "$3.1T DC", pricing: "Aggressive on mega plans", move: "Bundled advice at 25 bps for plans over $1B", threat: "High" },
  { name: "Empower", share: 21, aum: "$1.6T DC", pricing: "Low admin fees", move: "Consultant-led takeaways in healthcare 403(b)", threat: "High" },
  { name: "Principal", share: 8, aum: "$0.6T DC", pricing: "Discounting mid-market", move: "Stable value repricing to 14 bps", threat: "Medium" },
  { name: "Schwab", share: 5, aum: "$0.4T DC", pricing: "Brokerage window bundling", move: "Expanded personal-advice tier", threat: "Low" },
] as const;
export const INDUSTRY_NEWS = [
  { headline: "SECURE 2.0 Roth catch-up rules take effect for high earners", source: "IRS / DOL", date: "Nov 10, 2026", impact: "Payroll changes for Apex and Cascade — a reason to schedule plan-design reviews." },
  { headline: "Callan launches annual DC fee benchmarking cycle", source: "Callan", date: "Nov 4, 2026", impact: "Meridian Health is in scope; prepare a fee-transparency story before the review." },
  { headline: "Form 5500 filings show 9% rise in plan consolidations after M&A", source: "Form 5500 data", date: "Oct 28, 2026", impact: "Supports the Apex robotics consolidation case." },
] as const;
export const ECON_TRENDS = [
  { trend: "Rates holding higher for longer", direction: "Up", relevance: "Stable value and Cash Plus crediting rates stay attractive to healthcare clients." },
  { trend: "Healthcare hiring slowing", direction: "Down", relevance: "Fewer new participants; focus on advice adoption over headcount growth." },
  { trend: "Market volatility elevated", direction: "Flat", relevance: "Participants seek guidance — a strong moment to pitch Managed Account Advice." },
] as const;

/* ---------- Meetings (synthetic) ---------- */
export interface UpcomingMeeting { id: string; clientId: ClientId; when: string; title: string; objective: string; attendees: { name: string; role: string; stance: string }[]; brief: string[]; notes: string; }
export const UPCOMING_MEETINGS: UpcomingMeeting[] = [
  { id: "mt1", clientId: "meridian", when: "Today · 2:00 PM", title: "Meridian Health — Fee transparency review", objective: "Defuse the Callan fee benchmark concern and keep Meridian out of a full RFP.",
    attendees: [{ name: "Laura Chen", role: "CFO", stance: "Skeptical on fees" }, { name: "Raj Patel", role: "Callan Lead Consultant", stance: "Neutral" }],
    brief: ["Callan benchmark shows Meridian 3 bps above median on recordkeeping.", "Participant satisfaction is 91% — lead with outcomes, not price.", "Bring the Cash Plus stable value comparison as a cost offset."],
    notes: "Laura wants a fee breakdown by Dec 1. Raj will share the benchmark draft. We need to send stable value comparison. Schedule committee follow-up in January." },
  { id: "mt2", clientId: "apex", when: "Tomorrow · 10:30 AM", title: "Apex Global — Plan consolidation kickoff", objective: "Agree a timeline to move the robotics subsidiary plan onto Vanguard by mid-2027.",
    attendees: [{ name: "Dana Ruiz", role: "VP Benefits", stance: "Champion" }, { name: "Mercer team", role: "Consultant", stance: "Supportive" }],
    brief: ["Subsidiary plan fees are 18 bps above benchmark.", "Board is interested in Managed Advice for 3,200 new participants.", "Potential +$240M AUM."],
    notes: "" },
  { id: "mt3", clientId: "horizon", when: "Thu · 1:00 PM", title: "Horizon — Quarterly service check-in", objective: "Confirm service recovery and introduce Managed Advice.",
    attendees: [{ name: "Benefits Director", role: "Plan sponsor", stance: "Positive" }],
    brief: ["Open service tickets resolved last month.", "Advice adoption trails team benchmark."], notes: "" },
];

/* ---------- Leader view (synthetic) ---------- */
export const TEAM = [
  { name: "Sarah Jenkins", region: "Midwest", attainment: 92, winRate: 38, pipeline: 2.4, cycle: 128 },
  { name: "Marcus Lee", region: "Northeast", attainment: 104, winRate: 41, pipeline: 1.9, cycle: 115 },
  { name: "Priya Shah", region: "West", attainment: 81, winRate: 33, pipeline: 2.8, cycle: 141 },
  { name: "Tom Becker", region: "South", attainment: 67, winRate: 27, pipeline: 1.2, cycle: 162 },
  { name: "Elena Ortiz", region: "Central", attainment: 88, winRate: 35, pipeline: 1.6, cycle: 133 },
];
export const TEAM_FORECAST = [ { q: "Q1", commit: 0.9, actual: 0.95 }, { q: "Q2", commit: 1.1, actual: 1.04 }, { q: "Q3", commit: 1.2, actual: 1.26 }, { q: "Q4", commit: 1.3, actual: 0.88 } ];
export const TEAM_AT_RISK = [
  { client: "Meridian Health", rep: "Sarah Jenkins", aum: 2100, risk: 72, reason: "Mercer fee benchmark" },
  { client: "Lakeside Hospitals", rep: "Tom Becker", aum: 940, risk: 64, reason: "Empower consultant pitch" },
  { client: "Summit Energy", rep: "Priya Shah", aum: 1300, risk: 51, reason: "Service ticket spike" },
];

export interface PlanHealth { participation: number; deferral: number; match: string; loanUsage: number; satisfaction: number; slaOnTime: number; openCases: number; recordFee: number; peerFee: number; expenseRatio: number; lastFeeReview: string; }
export const PLAN_HEALTH: Record<ClientId, PlanHealth> = {
  apex: { participation: 91, deferral: 8.2, match: "100% up to 6%", loanUsage: 11, satisfaction: 88, slaOnTime: 98, openCases: 2, recordFee: 32, peerFee: 35, expenseRatio: 0.06, lastFeeReview: "Mar 2026" },
  meridian: { participation: 78, deferral: 6.1, match: "50% up to 6%", loanUsage: 19, satisfaction: 71, slaOnTime: 91, openCases: 7, recordFee: 44, peerFee: 38, expenseRatio: 0.09, lastFeeReview: "Nov 2023" },
  horizon: { participation: 86, deferral: 7.4, match: "100% up to 4%", loanUsage: 14, satisfaction: 82, slaOnTime: 96, openCases: 3, recordFee: 36, peerFee: 37, expenseRatio: 0.07, lastFeeReview: "Jun 2025" },
  cascade: { participation: 83, deferral: 7.0, match: "75% up to 6%", loanUsage: 13, satisfaction: 84, slaOnTime: 97, openCases: 1, recordFee: 38, peerFee: 39, expenseRatio: 0.08, lastFeeReview: "Jan 2026" },
};
