import React from 'react';
import { PagePlaceholder } from "./PagePlaceholder";

export function Usage() {
  return (
    <div style={styles.pageWrapper}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.title}>Usage</h1>
          <p style={styles.subtitle}>Track analytics, consumption trends, and system performance.</p>
        </div>
      </header>
      <div style={styles.layout}>
        <div style={styles.mainArea}>
          <PagePlaceholder
            title="Charts & Stats"
            description="Analytical components and usage trends will be rendered here."
          />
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
    padding: '40px',
  },
};
