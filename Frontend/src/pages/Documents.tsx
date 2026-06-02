import React, { useEffect, useMemo, useState } from "react";
import { API_BASE } from "../lib/dataApi";
import { useFilters } from "../features/filters/FilterContext";

interface DocumentRow {
  id: string | number;
  planId: string;
  name: string | null;
  type: string | null;
  fileUrl: string | null;
  uploadedAt: string | null;
  planYear: string | number | null;
}

interface DocumentsResponse {
  documents: DocumentRow[];
}

const COLUMNS: { key: keyof DocumentRow; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "type", label: "Type" },
  { key: "planYear", label: "Plan Year" },
  { key: "uploadedAt", label: "Uploaded At" },
  { key: "fileUrl", label: "File URL" },
];

export function Documents() {
  const [planCount, setPlanCount] = useState(0);
  const [rows, setRows] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [showAll, setShowAll] = useState(false);

  const { activePlanIds } = useFilters();

  const typeOptions = useMemo(() => {
    const types = rows
      .map((row) => row.type)
      .filter((t): t is string => typeof t === "string" && t.trim().length > 0);
    return Array.from(new Set(types)).sort();
  }, [rows]);

  const filteredRows = useMemo(() => {
    const baseRows = activePlanIds.size > 0 ? rows.filter((r) => activePlanIds.has(r.planId)) : rows;
    const q = query.trim().toLowerCase();
    return baseRows.filter((row) => {
      const name = (row.name ?? "").trim().toLowerCase();
      const type = (row.type ?? "").toLowerCase();
      const matchesQuery = !q || name.startsWith(q);
      const matchesType = !typeFilter || type === typeFilter.toLowerCase();
      return matchesQuery && matchesType;
    });
  }, [query, typeFilter, rows, activePlanIds]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch(`${API_BASE}/documents`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = (await response.json()) as DocumentsResponse;

        if (cancelled) return;

        const docs = payload.documents ?? [];
        const uniquePlans = new Set(docs.map((d) => d.planId).filter(Boolean));
        setPlanCount(uniquePlans.size);
        setRows(docs);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load documents.");
          setRows([]);
          setPlanCount(0);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void run();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return <div style={{ padding: "2rem", color: "#6b7280" }}>Loading documents...</div>;
  }

  if (error) {
    return <div style={{ padding: "2rem", color: "#ef4444" }}>Error: {error}</div>;
  }

  return (
    <div style={styles.pageWrapper}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.title}>Documents</h1>
          <p style={styles.subtitle}>
            Plans scanned: <strong>{planCount}</strong> — {filteredRows.length} of {rows.length} record{rows.length !== 1 ? "s" : ""}
          </p>
        </div>
      </header>

      <div style={styles.layout}>
        <div style={styles.mainArea}>
          <div style={styles.scrollArea}>
            <div style={styles.contentContainer}>
              {/* Search bar + type filter */}
              <div style={styles.controlsRow}>
                <input
                  type="text"
                  placeholder="Search documents by name..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  style={styles.searchInput}
                />
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  style={{
                    ...styles.filterSelect,
                    color: typeFilter ? "#1e293b" : "#64748b",
                  }}
                >
                  <option value="">All types</option>
                  {typeOptions.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setTypeFilter("");
                  }}
                  style={styles.clearBtn}
                >
                  Clear
                </button>
              </div>

              {rows.length === 0 ? (
                <p style={{ color: "#64748b" }}>No documents found.</p>
              ) : filteredRows.length === 0 ? (
                <p style={{ color: "#64748b" }}>No documents match "{query}".</p>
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
                      {(showAll ? filteredRows : filteredRows.slice(0, 10)).map((row, i) => (
                        <tr
                          key={`${row.planId}-${row.id ?? i}`}
                          style={{
                            ...styles.tableRow,
                            background: i % 2 === 0 ? "#ffffff" : "#f9fafb",
                          }}
                        >
                          {COLUMNS.map((col) => (
                            <td key={col.key} style={styles.tableCell}>
                              {col.key === "fileUrl" && row.fileUrl ? (
                                <a href={row.fileUrl} target="_blank" rel="noreferrer" style={styles.viewLink}>
                                  View
                                </a>
                              ) : (
                                row[col.key] ?? "—"
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {filteredRows.length > 10 && (
                <button
                  onClick={() => setShowAll((v) => !v)}
                  style={styles.showMoreBtn}
                >
                  {showAll ? "Show less" : `Show ${filteredRows.length - 10} more`}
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
  controlsRow: {
    display: 'flex',
    gap: '12px',
    flexWrap: 'wrap',
    marginBottom: '20px',
  },
  searchInput: {
    flex: '1 1 280px',
    maxWidth: '480px',
    padding: '10px 14px',
    fontSize: '14px',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    outline: 'none',
    background: '#ffffff',
    color: '#1e293b',
  },
  filterSelect: {
    padding: '10px 14px',
    fontSize: '14px',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    outline: 'none',
    background: '#ffffff',
    cursor: 'pointer',
  },
  clearBtn: {
    padding: '10px 18px',
    fontSize: '14px',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    background: '#ffffff',
    color: '#1e293b',
    cursor: 'pointer',
    fontWeight: 500,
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
  viewLink: {
    color: '#2563eb',
    textDecoration: 'none',
    fontWeight: 500,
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
