import React, { useState } from 'react';

const samples = [
  'Raise the auto-enroll default from 3% to 6%',
  'Add auto-escalation of 1% per year up to 10%',
  'Increase the employer match from 50% to 100% on first 6%',
  'Lower the eligibility waiting period from 12 months to 30 days',
  'Switch from opt-in enrollment to auto-enrollment at 4%',
  'Raise the auto-escalation cap from 10% to 15%',
  'Add a Roth 401(k) contribution option',
  'Introduce a true-up match at year-end',
];

export function WhatIfSimulator() {
  const [query, setQuery] = useState('');
  const [response, setResponse] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const [error, setError] = useState('');

  const sendQuery = async (text: string) => {
    if (!text?.trim()) {
      return;
    }

    setHasRun(true);
    setLoading(true);
    setError('');
    setResponse('');

    try {
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/what-if-simulator`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: text }),
      });

      if (!res.ok) {
        throw new Error(`Request failed with status ${res.status}`);
      }

      const data = await res.json();
      const answer = data.final_response || (typeof data === 'string' ? data : JSON.stringify(data));
      setResponse(answer);
    } catch (err) {
      setError('Unable to reach the backend. Please check your connection or API route.');
    } finally {
      setLoading(false);
    }
  };

  const handleRun = () => {
    sendQuery(query);
  };

  const handleSampleClick = (sample: string) => {
    setQuery(sample);
    sendQuery(sample);
  };

  return (
    <div style={styles.page}>
      <div style={styles.panel}>
        <div style={styles.header}>
          <div>
            <h1 style={styles.title}>What-If Simulator</h1>
            <p style={styles.subtitle}>Describe a plan design change in plain English. AI projects the impact on participation, deferral, ADP test, and total cost.</p>
          </div>
        </div>

        <div style={styles.inputCard}>
            <textarea
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="e.g. What happens if we raise the auto-enroll default from 3% to 6%?"
              style={styles.textarea}
              rows={4}
            />
            {error ? <div style={styles.errorInline}>{error}</div> : null}
            {loading || response ? (
              <div style={styles.responseCard}>
                {loading ? 'Waiting for the LLM response...' : response}
              </div>
            ) : null}
            <button
              type="button"
              onClick={handleRun}
              disabled={loading}
              style={{
                ...styles.button,
                backgroundColor: '#111827',
                opacity: loading ? 0.7 : 1,
                cursor: loading ? 'not-allowed' : 'pointer',
              }}
            >
              {loading ? 'Simulating...' : hasRun ? 'Re-run simulation' : 'Run simulation'}
            </button>
          </div>

          <div style={styles.samplesSection}>
            <p style={styles.samplesLabel}>Try one of these</p>
            <div style={styles.samplesGrid}>
              {samples.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => handleSampleClick(sample)}
                  style={styles.sampleButton}
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    width: '100%',
    maxWidth: '940px',
    margin: '20px auto 0',
    display: 'flex',
    flexDirection: 'column',
    gap: '18px',
  },
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: '18px',
  },
  inputCard: {
    backgroundColor: '#ffffff',
    borderRadius: '24px',
    boxShadow: '0 12px 40px rgba(15, 23, 42, 0.08)',
    padding: '22px',
    display: 'grid',
    gap: '14px',
  },
  textarea: {
    width: '100%',
    borderRadius: '18px',
    border: '1px solid #d1d5db',
    padding: '16px',
    fontSize: '15px',
    lineHeight: 1.6,
    resize: 'vertical',
    minHeight: '140px',
    color: '#ffffff',
    outline: 'none',
  },
  button: {
    alignSelf: 'flex-start',
    border: 'none',
    borderRadius: '12px',
    padding: '14px 24px',
    color: '#ffffff',
    fontSize: '16px',
    fontWeight: 600,
    transition: 'background-color 0.2s ease',
  },
  samplesSection: {
    backgroundColor: '#ffffff',
    borderRadius: '24px',
    boxShadow: '0 12px 40px rgba(15, 23, 42, 0.08)',
    padding: '20px',
  },
  samplesLabel: {
    margin: 0,
    marginBottom: '16px',
    fontSize: '14px',
    fontWeight: 600,
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
  },
  samplesGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '12px',
  },
  sampleButton: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '12px 16px',
    borderRadius: '999px',
    border: '1px solid #e2e8f0',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    cursor: 'pointer',
    fontSize: '14px',
    textAlign: 'center',
    lineHeight: 1.4,
    transition: 'background-color 0.2s ease, border-color 0.2s ease',
  },
  errorInline: {
    borderRadius: '16px',
    padding: '12px 14px',
    backgroundColor: '#fef2f2',
    color: '#991b1b',
    border: '1px solid #fecaca',
    fontSize: '14px',
  },
  responseCard: {
    borderRadius: '18px',
    padding: '16px',
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    color: '#0f172a',
    fontSize: '15px',
    lineHeight: 1.7,
    whiteSpace: 'pre-wrap',
  },
  outputSection: {
    backgroundColor: '#ffffff',
    borderRadius: '24px',
    boxShadow: '0 12px 40px rgba(15, 23, 42, 0.08)',
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
  },
  outputHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  outputTitle: {
    margin: 0,
    fontSize: '20px',
    fontWeight: 700,
    color: '#111827',
  },
  errorBox: {
    padding: '16px',
    borderRadius: '16px',
    backgroundColor: '#fef2f2',
    color: '#991b1b',
    border: '1px solid #fecaca',
  },
  responseBox: {
    borderRadius: '20px',
    border: '1px solid #e2e8f0',
    backgroundColor: '#f8fafc',
    padding: '20px',
    fontSize: '16px',
    lineHeight: 1.75,
    color: '#0f172a',
    whiteSpace: 'pre-wrap',
  },
  placeholderBox: {
    borderRadius: '20px',
    border: '1px dashed #cbd5e1',
    padding: '22px',
    color: '#64748b',
    backgroundColor: '#f8fafc',
    fontSize: '15px',
  },
  historySection: {
    marginTop: '8px',
  },
  historyTitle: {
    margin: 0,
    fontSize: '16px',
    fontWeight: 700,
    color: '#111827',
  },
  historyList: {
    display: 'grid',
    gap: '14px',
    marginTop: '14px',
  },
  historyItem: {
    borderRadius: '18px',
    border: '1px solid #e2e8f0',
    padding: '16px',
    backgroundColor: '#ffffff',
  },
  historyQuestion: {
    fontWeight: 600,
    color: '#111827',
    marginBottom: '8px',
  },
  historyAnswer: {
    color: '#475569',
    whiteSpace: 'pre-wrap',
    lineHeight: 1.65,
  },
};