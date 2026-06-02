import React, { useEffect, useMemo, useState } from "react";
import { API_BASE } from "../lib/dataApi";
import { useFilters } from "../features/filters/FilterContext";

interface CampaignRow {
  id: string | number;
  plan_id: string;
  name: string | null;
  type: string | null;
  topic: string | null;
  target_audience: string | null;
  date_launched: string | null;
  date_ended: string | null;
  participants_reached: number | null;
  engagement_rate: number | null;
  status: string | null;
}

interface CampaignResponse {
  campaigns: CampaignRow[];
}

const COLUMNS: { key: keyof CampaignRow; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "type", label: "Type" },
  { key: "topic", label: "Topic" },
  { key: "target_audience", label: "Target Audience" },
  { key: "date_launched", label: "Date Launched" },
  { key: "participants_reached", label: "Participants Reached" },
  { key: "engagement_rate", label: "Engagement Rate" },
  { key: "status", label: "Status" },
];

export function ParticipantEducation() {
  const [planCount, setPlanCount] = useState(0);
  const [rows, setRows] = useState<CampaignRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch(`${API_BASE}/campaigns`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = (await response.json()) as CampaignResponse;

        if (cancelled) return;

        const campaigns = payload.campaigns ?? [];
        const uniquePlans = new Set(campaigns.map((c) => c.plan_id).filter(Boolean));
        setPlanCount(uniquePlans.size);
        setRows(campaigns);
      } catch (e) {
        if (!cancelled) {
          const message = e instanceof Error ? e.message : "Failed to load campaigns.";
          setError(message);
          setRows([]);
          setPlanCount(0);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, []);

  const { activePlanIds } = useFilters();
  const visibleRows = useMemo(
    () => (activePlanIds.size > 0 ? rows.filter((r) => activePlanIds.has(r.plan_id)) : rows),
    [rows, activePlanIds]
  );

  if (loading) {
    return (
      <div style={{ padding: "2rem", color: "#6b7280" }}>Loading participant education campaigns...</div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: "2rem", color: "#ef4444" }}>Error: {error}</div>
    );
  }

  return (
    <div style={styles.pageWrapper}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.title}>Participant Education Campaigns</h1>
          <p style={styles.subtitle}>
            Plans scanned: <strong>{planCount}</strong> — {visibleRows.length} record{visibleRows.length !== 1 ? "s" : ""}
          </p>
        </div>
      </header>

      <div style={styles.layout}>
        <div style={styles.mainArea}>
          <div style={styles.scrollArea}>
            <div style={styles.contentContainer}>
              {visibleRows.length === 0 ? (
                <p style={{ color: "#64748b" }}>No campaigns found.</p>
              ) : (
                <div style={styles.tableWrapper}>
                  <table style={styles.table}>
                    <thead>
                      <tr style={styles.tableHeader}>
                        {COLUMNS.map((col) => (
                          <th key={col.key} style={styles.headerCell}>
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(showAll ? visibleRows : visibleRows.slice(0, 8)).map((row, i) => (
                        <tr
                          key={`${row.plan_id}-${row.id ?? i}`}
                          style={{
                            ...styles.tableRow,
                            background: i % 2 === 0 ? "#ffffff" : "#f9fafb",
                          }}
                        >
                          {COLUMNS.map((col) => (
                            <td key={col.key} style={styles.tableCell}>
                              {row[col.key] ?? "—"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {rows.length > 8 && (
                <button
                  onClick={() => setShowAll((v) => !v)}
                  style={styles.showMoreBtn}
                >
                  {showAll ? "Show less" : `Show ${rows.length - 8} more`}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  pageWrapper: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    background: '#ffffff',
    color: '#111827',
    fontFamily: 'Inter, system-ui, sans-serif',
    overflow: 'hidden',
  },
  topHeader: {
    padding: '16px 40px',
    borderBottom: '1px solid #e2e8f0',
    flexShrink: 0,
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
  },
  layout: {
    display: 'flex',
    flexDirection: 'row',
    flex: 1,
    minHeight: 0,
  },
  mainArea: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minHeight: 0,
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
  },
  tableWrapper: {
    overflowX: 'auto',
    background: '#ffffff',
    border: '1px solid #e5e7eb',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '14px',
  },
  tableHeader: {
    background: '#f8fafc',
    borderBottom: '2px solid #e5e7eb',
  },
  headerCell: {
    textAlign: 'left',
    padding: '12px 16px',
    fontWeight: 600,
    color: '#475569',
    whiteSpace: 'nowrap',
  },
  tableRow: {
    borderBottom: '1px solid #f1f5f9',
  },
  tableCell: {
    padding: '12px 16px',
    color: '#1e293b',
    whiteSpace: 'nowrap',
  },
  showMoreBtn: {
    marginTop: '16px',
    display: 'block',
    background: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    padding: '10px 20px',
    fontSize: '14px',
    color: '#475569',
    cursor: 'pointer',
    width: '100%',
    fontWeight: 500,
  }
};
