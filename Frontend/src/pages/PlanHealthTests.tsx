import { useEffect, useMemo, useState } from "react";
import React from "react";
import { API_BASE } from "../lib/dataApi";
import { DetailDrawer, DrawerSection, KVList } from "../components/DetailDrawer";
import { useFilters } from "../features/filters/FilterContext";

type TestStatus = "pass" | "warn" | "fail";

interface PlanHealthTest {
  id: string;
  name: string;
  category: string;
  status: TestStatus;
  currentValue: string | null;
  benchmark: string | null;
  description: string | null;
  recommendation: string | null;
  impact: string | null;
  effort: string | null;
}

interface PlanRecommendation {
  id: string;
  testId: string;
  description: string;
  status?: string;
}

interface PlanHealthResponse {
  diagnostic_tests: PlanHealthTest[];
  recommendations: PlanRecommendation[];
}

interface CardViewModel {
  planId: string;
  testId: string;
  name: string;
  status: TestStatus;
  benchmark: string;
  recommendationDescription: string;
  recommendationTitle: string;
  impact: string;
  effort: string;
}

const STATUS_STYLES: Record<TestStatus, { accent: string; badgeBg: string; badgeColor: string; badgeBorder: string }> = {
  fail: { accent: "#ef4444", badgeBg: "#fee2e2", badgeColor: "#dc2626", badgeBorder: "#fecaca" },
  warn: { accent: "#f59e0b", badgeBg: "#fff7ed", badgeColor: "#d97706", badgeBorder: "#fed7aa" },
  pass: { accent: "#22c55e", badgeBg: "#ecfdf5", badgeColor: "#16a34a", badgeBorder: "#bbf7d0" },
};

function recommendationPriority(status: string | undefined): number {
  const normalized = (status || "").toLowerCase();
  if (normalized === "in-progress") return 3;
  if (normalized === "open") return 2;
  if (normalized === "pending") return 1;
  if (normalized === "dismissed") return 0;
  return 1;
}

const CARD_LIMIT = 6;

export function PlanHealthTests() {
  const [cards, setCards] = useState<CardViewModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAllCards, setShowAllCards] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    fail: true,
    warn: true,
    pass: false,
  });
  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  // Detail drawer state
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);

  const { activePlanIds } = useFilters();
  const visibleCards = useMemo(
    () => (activePlanIds.size > 0 ? cards.filter((c) => activePlanIds.has(c.planId)) : cards),
    [cards, activePlanIds]
  );
  const [detailData, setDetailData] = useState<PlanHealthResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(`${API_BASE}/plan-health`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = (await response.json()) as PlanHealthResponse;
        if (cancelled) return;

        const recommendationByPlanTest = new Map<string, { description: string; status?: string; title?: string;}>();
        for (const rec of payload.recommendations) {
          const key = `${(rec as PlanRecommendation & { planId?: string }).planId ?? ""}-${rec.testId}`;
          const existing = recommendationByPlanTest.get(key);
          if (!existing || recommendationPriority(rec.status) > recommendationPriority(existing.status)) {
            recommendationByPlanTest.set(key, { description: rec.description, status: rec.status, title: (rec as any).title, });
          }
        }

        const nextCards: CardViewModel[] = [];
        const seen = new Set<string>();
        for (const test of payload.diagnostic_tests) {
          const planId = (test as PlanHealthTest & { planId?: string }).planId ?? "";
          const dedup = `${planId}-${test.id}`;
          if (seen.has(dedup)) continue;
          seen.add(dedup);
          const recKey = `${planId}-${test.id}`;
          nextCards.push({
            planId,
            testId: test.id,
            name: test.name,
            status: test.status,
            benchmark: test.benchmark ?? "-",
            recommendationDescription:
              recommendationByPlanTest.get(recKey)?.description || test.recommendation || "No recommendation description available.",
            recommendationTitle:
            recommendationByPlanTest.get(recKey)?.title || test.name,
            impact: test.impact ?? "-",
            effort: test.effort ?? "-",
          });
        }

        setCards(nextCards);
      } catch {
        if (!cancelled) {
          setError("Failed to load plan-health cards from backend API.");
          setCards([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch per-plan detail when a plan is selected
  useEffect(() => {
    if (!selectedPlanId) return;
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    setDetailData(null);

    fetch(`${API_BASE}/plans/${encodeURIComponent(selectedPlanId)}/plan-health`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<PlanHealthResponse>;
      })
      .then((data) => { if (!cancelled) setDetailData(data); })
      .catch((e) => { if (!cancelled) setDetailError(e instanceof Error ? e.message : "Failed to load."); })
      .finally(() => { if (!cancelled) setDetailLoading(false); });

    return () => { cancelled = true; };
  }, [selectedPlanId]);

  const cardCountLabel = `${visibleCards.length} card${visibleCards.length !== 1 ? "s" : ""}`;

  return (
    <>
    <div style={styles.pageWrapper}>
      <header style={styles.topHeader}>
        <div style={styles.header}>
          <div>
            <h1 style={styles.title}>Plan Health Cards</h1>
            <p style={styles.subtitle}>All plan IDs from backend with plan-health diagnostic cards.</p>
          </div>
          <span style={styles.countChip}>{cardCountLabel}</span>
        </div>
      </header>

      <div style={styles.layout}>
        <div style={styles.mainArea}>
          <div style={styles.scrollArea}>
            <div style={styles.contentContainer}>
              {loading && <div style={styles.stateBox}>Loading plan-health cards...</div>}

              {!loading && error && (
                <div style={{...styles.stateBox, backgroundColor: '#fef2f2', color: '#991b1b', borderColor: '#fecaca'}}>
                  <strong>Could not load plan-health cards.</strong>
                  <p>{error}</p>
                </div>
              )}

              {!loading && !error && visibleCards.length === 0 && (
                <div style={styles.stateBox}>No plan-health cards available.</div>
              )}

      {!loading && !error && visibleCards.length > 0 && (() => {
        const pass = visibleCards.filter(c => c.status === "pass").length;
        const warn = visibleCards.filter(c => c.status === "warn").length;
        const fail = visibleCards.filter(c => c.status === "fail").length;
        const total = pass + warn + fail;
        const score = total ? Math.round((pass / total) * 100) : 0;
        const passAngle = total ? (pass / total) * 360 : 0;
        const warnAngle = total ? (warn / total) * 360 : 0;
        const conic = `conic-gradient(#22c55e 0deg ${passAngle}deg, #f59e0b ${passAngle}deg ${passAngle + warnAngle}deg, #ef4444 ${passAngle + warnAngle}deg 360deg)`;
        return (
          <React.Fragment>
            <div style={styles.summaryContainer}>
              <div style={{...styles.scoreCircleContainer, background: conic}}>
                <div style={styles.scoreCircleInner} />
              </div>

              <div style={styles.scoreTextContainer}>
                <h1 style={styles.scoreValue}>{score}%</h1>
                <p style={styles.scoreLabel}>Overall Score</p>
                <div style={styles.scoreStats}>
                  <span>✅ {pass} Pass</span>
                  <span>⚠️ {warn} Warn</span>
                  <span>❌ {fail} Fail</span>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {([
                { key: "fail", label: "Action Required", bgTint: "#fef2f2", badgeBg: "#fee2e2", borderAccent: "#fca5a5", dotColor: "#dc2626" },
                { key: "warn", label: "Needs Attention",  bgTint: "#fffbeb", badgeBg: "#fef3c7", borderAccent: "#fcd34d", dotColor: "#f59e0b" },
                { key: "pass", label: "Passing",          bgTint: "#f0fdf4", badgeBg: "#dcfce7", borderAccent: "#86efac", dotColor: "#16a34a" },
                { key: "fail", label: "Action Required", bgTint: "#ACEAFF", badgeBg: "#E5E5E5", borderAccent: "#AB0D82", dotColor: "#AB0D82" },
                { key: "warn", label: "Needs Attention",  bgTint: "#B457FF", badgeBg: "#E5E5E5", borderAccent: "#7213EA", dotColor: "#7213EA" },
                { key: "pass", label: "Passing",          bgTint: "#63EBDA", badgeBg: "#E5E5E5", borderAccent: "#098E7E", dotColor: "#098E7E" },
              ] as { key: TestStatus; label: string; bgTint: string; badgeBg: string; borderAccent: string; dotColor: string }[]).map(
                ({ key, label, bgTint, badgeBg, borderAccent, dotColor }) => {
                  const sectionCards = visibleCards.filter((c) => c.status === key);
                  const isOpen = openSections[key];
                  return (
                    <div key={key} style={styles.section}>
                      {/* SECTION HEADER */}
                      <button
                        onClick={() => toggleSection(key)}
                        style={{
                          ...styles.sectionHeader,
                          background: isOpen ? bgTint : "#fff",
                          borderBottom: isOpen && sectionCards.length > 0 ? `1px solid ${borderAccent}` : "none",
                        }}
                      >
                        <div style={styles.sectionTitleContainer}>
                          <span style={{...styles.sectionDot, background: dotColor, boxShadow: `0 0 0 3px ${badgeBg}`}} />
                          <span style={styles.sectionLabel}>{label}</span>
                          <span style={{...styles.sectionBadge, background: badgeBg, color: dotColor}}>{sectionCards.length}</span>
                        </div>
                        <span style={styles.sectionToggle}>{isOpen ? "▲ HIDE" : "▼ SHOW"}</span>
                      </button>

                      {/* EMPTY STATE */}
                      {isOpen && sectionCards.length === 0 && (
                        <div style={{ padding: "16px 20px", color: "#9ca3af", fontSize: 13 }}>No items in this category.</div>
                      )}

                      {/* CARDS GRID */}
                      {isOpen && sectionCards.length > 0 && (
                        <div style={{ padding: "16px 20px", background: "#fff" }}>
                          <div style={styles.grid}>
                            {sectionCards.map((card) => {
                              const statusStyle = STATUS_STYLES[card.status];
                              const percentile = card.status === "fail" ? 18 : card.status === "warn" ? 45 : 75;
                              const pctlLabel = card.status === "fail" ? "18th pctl" : card.status === "warn" ? "45th pctl" : "75th pctl";
                              return (
                                <article
                                  key={`${card.planId}-${card.testId}`}
                                  style={styles.card}
                                  onClick={() => setSelectedPlanId(card.planId)}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.transform = 'translateY(-3px)';
                                    e.currentTarget.style.boxShadow = '0 12px 24px rgba(0, 0, 0, 0.1)';
                                    e.currentTarget.style.boxShadow = '0 12px 24px rgba(0, 184, 245, 0.2)';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.transform = 'translateY(0)';
                                    e.currentTarget.style.boxShadow = styles.card.boxShadow as string;
                                  }}
                                >
                                  <div style={{...styles.cardAccent, background: statusStyle.accent}} />
                                  <div style={styles.cardContent}>
                                    <div style={styles.cardHeader}>
                                      <h3 style={styles.cardTitle}>{card.recommendationTitle}</h3>
                                      <span style={{...styles.badge, background: statusStyle.badgeBg, color: statusStyle.badgeColor, borderColor: statusStyle.badgeBorder}}>
                                        {card.status === "fail" ? "Action Required" : card.status.toUpperCase()}
                                      </span>
                                    </div>
                                    <div style={styles.metric}>
                                      <span style={styles.valueText}>{card.benchmark !== "-" ? card.benchmark : "-"}</span>
                                      <span style={styles.benchmarkInline}>Benchmark: {card.benchmark}</span>
                                    </div>
                                    <div style={styles.progress}>
                                      <span style={{ float: "left" }}>vs peers</span>
                                      <span style={{ float: "right" }}>{pctlLabel}</span>
                                      <div style={styles.bar}>
                                        <div style={{...styles.barFill, width: `${percentile}%`}} />
                                      </div>
                                    </div>
                                    <p style={styles.description}>{card.recommendationDescription}</p>
                                    <div style={styles.cardFooter}>
                                      <span style={{...styles.pill, background: "#fff7ed", color: "#d97706"}}>
                                        {card.impact} impact
                                      </span>
                                      <span style={{...styles.pill, background: "#f1f5f9", color: "#334155"}}>
                                        {card.effort} effort
                                      </span>
                                      <span style={styles.arrow}>›</span>
                                    </div>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                },
              )}
            </div>
          </React.Fragment>
        ) as JSX.Element;
      })()}
              </div>
            </div>
          </div>
        </div>
      </div>

    <DetailDrawer
      isOpen={selectedPlanId !== null}
      onClose={() => setSelectedPlanId(null)}
      title={`Plan Health · Plan ${selectedPlanId ?? ""}`}
      loading={detailLoading}
      error={detailError}
    >
      {detailData && (
        <div style={styles.drawerContent}>
          {detailData.diagnostic_tests.map((test, i) => (
            <div key={test.id} style={{ ...styles.drawerSection, borderTop: i > 0 ? '1px solid #f1f5f9' : 'none' }}>
              <p style={{ fontSize: "13px", color: "#475569", marginBottom: '14px' }}>
                {test.recommendation || "No description available."}
              </p>

              <div style={{ display: "flex", gap: "40px", marginBottom: '14px' }}>
                <div>
                  <small style={{ color: "#64748b" }}>Current</small>
                  <h2 style={{ margin: "4px 0" }}>{test.currentValue || "-"}</h2>
                </div>
                <div>
                  <small style={{ color: "#64748b" }}>Benchmark</small>
                  <h2 style={{ margin: "4px 0" }}>{test.benchmark || "-"}</h2>
                </div>
              </div>

              <div style={{...styles.drawerMetric, marginBottom: '14px'}}>
                <strong style={{ fontSize: "12px" }}>PEER BENCHMARK</strong>
                <div style={{ marginTop: "8px" }}>
                  <div style={styles.bar}>
                    <div style={{...styles.barFill, width: "30%"}} />
                  </div>
                </div>
              </div>

              <div style={{...styles.drawerMetric, marginBottom: '14px'}}>
                <strong style={{ fontSize: "12px" }}>DETAILS</strong>
                <div style={{ marginTop: "6px", fontSize: "13px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Category</span>
                    <span>{test.category}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Status</span>
                    <span>{test.status.toUpperCase()}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Impact</span>
                    <span>{test.impact}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Effort</span>
                    <span>{test.effort}</span>
                  </div>
                </div>
              </div>

              <div style={{ background: "#e2f4fe", padding: "12px", borderRadius: "10px" }}>
                <strong style={{ fontSize: "12px" }}>RECOMMENDATION</strong>
                <p style={{ fontSize: "13px", marginTop: "4px" }}>
                  {test.recommendation || "No recommendation available"}
                </p>
                <div style={{ display: "flex", gap: "8px", marginTop: "6px" }}>
                  <span style={{ background: "#4dbffc", padding: "2px 8px", borderRadius: "999px", fontSize: "11px" }}>
                    {test.impact} impact
                  </span>
                  <span style={{ background: "#e5e7eb", padding: "2px 8px", borderRadius: "999px", fontSize: "11px" }}>
                    {test.effort} effort
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </DetailDrawer>
    </>
  );
}

const styles: Record<string, React.CSSProperties> = {
  pageWrapper: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    width: '100%',
    background: '#ffffff',
    color: '#111827',
    fontFamily: 'Inter, system-ui, sans-serif',
    overflow: 'hidden',
  },
  topHeader: {
    flexShrink: 0,
    background: '#ffffff',
  },
  header: {
    padding: '16px 40px',
    borderBottom: '1px solid #e2e8f0',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: '24px',
    fontWeight: 700,
    margin: 0,
    color: '#0f172a',
    },
  subtitle: {
    margin: '4px 0 0',
    fontSize: '14px',
    color: '#64748b',
    // color: '#ACEAFF',
  },
  countChip: {
    background: '#f1f5f9',
    color: '#475569',
    // background: '#00B8F5',
    // color: '#002338',
    padding: '4px 12px',
    borderRadius: '999px',
    fontSize: '12px',
    fontWeight: 600,
  },
  layout: {
    display: 'flex',
    width: '100%',
    flex: 1,
    overflow: 'hidden',
  },
  mainArea: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
  },
  scrollArea: {
    flex: 1,
    overflowY: 'auto',
    padding: '24px 40px',
  },
  contentContainer: {
    maxWidth: '1200px',
    margin: '0 auto',
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: '1.5rem',
  },
  summaryContainer: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "24px",
    padding: "20px",
    background: "#f8fafc",
    borderRadius: "16px",
    border: '1px solid #e5e7eb',
  },
  scoreCircleContainer: {
    width: "140px",
    height: "140px",
    borderRadius: "50%",
    position: "relative",
    flexShrink: 0,
  },
  scoreCircleInner: {
    position: "absolute",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: "80px",
    height: "80px",
    borderRadius: "50%",
    background: "#ffffff",
  },
  scoreTextContainer: {
    textAlign: "right",
  },
  scoreValue: {
    margin: 0,
    fontSize: '32px',
    fontWeight: 800,
    color: '#0f172a',
  },
  scoreLabel: {
    margin: 0,
    color: "#64748b",
    fontSize: '14px',
    fontWeight: 500,
  },
  scoreStats: {
    marginTop: "12px",
    display: "flex",
    gap: "16px",
    justifyContent: "flex-end",
    fontSize: '13px',
    fontWeight: 500,
  },
  section: {
    border: "1px solid #e5e7eb",
    borderRadius: 14,
    overflow: "hidden",
    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
  },
  sectionHeader: {
    width: "100%",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "14px 20px",
    border: "none",
    cursor: "pointer",
    transition: "background 0.15s",
  },
  sectionTitleContainer: {
    display: "flex",
    alignItems: "center",
    gap: 10,
  },
  sectionDot: {
    width: 10,
    height: 10,
    borderRadius: "50%",
    display: "inline-block",
  },
  sectionLabel: {
    fontWeight: 700,
    fontSize: 14,
    color: "#111827",
  },
  sectionBadge: {
    borderRadius: 999,
    padding: "2px 10px",
    fontSize: 12,
    fontWeight: 700,
  },
  sectionToggle: {
    fontSize: 11,
    fontWeight: 600,
    color: "#6b7280",
    letterSpacing: "0.05em",
    background: "#f3f4f6",
    borderRadius: 6,
    padding: "3px 10px",
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
    gap: '16px',
  },
  card: {
    display: 'flex',
    background: '#ffffff',
    borderRadius: '16px',
    overflow: 'hidden',
    boxShadow: '0 8px 20px rgba(0, 0, 0, 0.06)',
    cursor: 'pointer',
    transition: 'transform 0.15s ease, box-shadow 0.15s ease',
    border: '1px solid #e5e7eb',
  },
  cardAccent: {
    width: '6px',
    flexShrink: 0,
  },
  cardContent: {
    padding: '16px 18px',
    flex: 1,
    minWidth: 0,
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '8px',
  },
  cardTitle: {
    margin: 0,
    fontSize: '15px',
    fontWeight: 600,
    color: '#0f172a',
  },
  badge: {
    fontSize: '12px',
    padding: '4px 10px',
    borderRadius: '999px',
    border: '1px solid transparent',
    whiteSpace: 'nowrap',
    flexShrink: 0,
    fontWeight: 700,
  },
  metric: {
    marginTop: '10px',
    display: 'flex',
    alignItems: 'baseline',
    gap: '12px',
  },
  valueText: {
    fontSize: '26px',
    fontWeight: 700,
    lineHeight: 1,
    color: '#0f172a',
  },
  benchmarkInline: {
    fontSize: '13px',
    color: '#64748b',
  },
  progress: {
    marginTop: '10px',
    fontSize: '12px',
    color: '#64748b',
    overflow: 'hidden',
  },
  bar: {
    height: '6px',
    background: '#e5e7eb',
    borderRadius: '4px',
    marginTop: '6px',
    clear: 'both',
  },
  barFill: {
    height: '100%',
    borderRadius: '4px',
    background: 'linear-gradient(to right, #ef4444, #f59e0b, #22c55e)',
    // background: 'linear-gradient(to right, #AB0D82, #7213EA, #098E7E)',
    transition: 'width 0.4s ease',
  },
  description: {
    marginTop: '12px',
    fontSize: '13px',
    color: '#334155',
    lineHeight: '1.5',
    display: '-webkit-box',
    WebkitLineClamp: 3,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
  },
  cardFooter: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginTop: '12px',
  },
  pill: {
    fontSize: '12px',
    padding: '4px 10px',
    borderRadius: '999px',
    fontWeight: 500,
  },
  arrow: {
    marginLeft: 'auto',
    fontSize: '18px',
    color: '#64748b',
  },
  stateBox: {
    padding: '24px',
    textAlign: 'center',
    color: '#64748b',
    background: '#f8fafc',
    borderRadius: '12px',
    border: '1px solid #e2e8f0',
  },
  drawerContent: {
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
    padding: '20px 0',
  },
  drawerSection: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    paddingTop: '24px',
  },
  drawerMetric: {
    background: "#f1f5f9",
    padding: "12px",
    borderRadius: "10px",
  }
};