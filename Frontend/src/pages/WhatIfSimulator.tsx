import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { 
  Plus, 
  MessageSquare, 
  Terminal, 
  ChevronDown, 
  ChevronUp, 
  Send, 
  Activity,
  Loader2,
  X
} from 'lucide-react';

const HistorySection = ({ history }: { history: any[] }) => {
  if (!history || history.length === 0) return null;

  return (
    <div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {history.map((step, idx) => (
          <div key={idx} style={{ 
            backgroundColor: '#fff', 
            borderRadius: '16px', 
            border: '1px solid #e2e8f0', 
            padding: '18px',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
              <div style={{ backgroundColor: '#eff6ff', color: '#2563eb', width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 800 }}>
                {idx + 1}
              </div>
              <span style={{ fontWeight: 700, color: '#1e293b', textTransform: 'uppercase', fontSize: '12px', letterSpacing: '0.025em' }}>
                {step.agent || step.role || 'System'}
              </span>
              {step.agent === 'router' && <span style={{ fontSize: '10px', backgroundColor: '#fef3c7', color: '#92400e', padding: '2px 8px', borderRadius: '999px', fontWeight: 600 }}>Decision Node</span>}
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
              {step.input && (
                <div>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#94a3b8', marginBottom: '6px', textTransform: 'uppercase' }}>Received Input</div>
                  <pre style={{ margin: 0, fontSize: '11px', whiteSpace: 'pre-wrap', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '10px', border: '1px solid #f1f5f9', color: '#334155', fontFamily: 'monospace', maxHeight: '200px', overflowY: 'auto' }}>
                    {typeof step.input === 'string' ? step.input : JSON.stringify(step.input, null, 2)}
                  </pre>
                </div>
              )}
              {(step.output || step.content || step.error) && (
                <div>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: step.error ? '#ef4444' : '#10b981', marginBottom: '6px', textTransform: 'uppercase' }}>
                    {step.error ? 'Error Encountered' : 'Produced Output'}
                  </div>
                  <pre style={{ 
                    margin: 0, fontSize: '11px', whiteSpace: 'pre-wrap', 
                    backgroundColor: step.error ? '#fef2f2' : '#f0fdf4', 
                    padding: '12px', borderRadius: '10px', 
                    border: `1px solid ${step.error ? '#fecaca' : '#dcfce7'}`, 
                    color: step.error ? '#991b1b' : '#166534', fontFamily: 'monospace',
                    maxHeight: '200px', overflowY: 'auto'
                  }}>
                    {step.error ? step.error : typeof (step.output || step.content) === 'string' ? (step.output || step.content) : JSON.stringify(step.output, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const TrajectoryChart = ({ data }: { data: any[] }) => {
  if (!data || data.length === 0) return null;

  const width = 500;
  const height = 180;
  const padding = 40;

  const values = data.map(d => Number(d.value));
  const maxVal = Math.max(...values) * 1.1;
  const minVal = Math.min(...values) * 0.9;
  const range = maxVal - minVal || 1;

  const getX = (i: number) => padding + (i * (width - 2 * padding)) / (data.length - 1);
  const getY = (v: number) => height - padding - ((v - minVal) * (height - 2 * padding)) / range;

  const pointsString = data.map((d, i) => `${getX(i)},${getY(Number(d.value))}`).join(' ');

  return (
    <div style={{ marginTop: '20px', backgroundColor: '#fff', padding: '20px', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
      <h4 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '15px', color: '#334155', textTransform: 'uppercase' }}>
        Projected Impact
      </h4>
      <div style={{ overflowX: 'auto' }}>
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} style={{ minWidth: '460px' }}>
          <polyline
            fill="none"
            stroke="#3b82f6"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={pointsString}
          />
          {data.map((d, i) => (
            <g key={i}>
              <circle cx={getX(i)} cy={getY(Number(d.value))} r="5" fill="#3b82f6" />
              <text x={getX(i)} y={getY(Number(d.value)) - 12} fontSize="11" fontWeight="600" textAnchor="middle" fill="#1e293b">
                {d.value}
              </text>
              <text x={getX(i)} y={height - 10} fontSize="10" textAnchor="middle" fill="#64748b">
                {d.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
};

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
  const [messages, setMessages] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('Understanding the scenario...');
  const [streamingContent, setStreamingContent] = useState('');

  // UI State
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAgentCycleOpen, setIsAgentCycleOpen] = useState(false);
  const [isSimulateHovered, setIsSimulateHovered] = useState(false);
  const [sessions, setSessions] = useState<any[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>(crypto.randomUUID());

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const drawerEndRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    fetchSessions();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, statusMessage]);

  useEffect(() => {
    drawerEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history]);

  const fetchSessions = async () => {
    try {
      // const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/chat/sessions?user_id=${localStorage.getItem('user_email') || 'anonymous'}`);
      const token = localStorage.getItem('auth_token');
      const userId = localStorage.getItem('user_id');
      console.log("Fetching sessions for user_id:", userId);
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/chat/sessions?user_id=${userId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSessions(data);
      }
    } catch (err) {
      console.error('Failed to fetch sessions');
    }
  };

  const loadSession = async (sessionId: string) => {
    setLoading(true);
    setCurrentSessionId(sessionId);
    setMessages([]);
    setHistory([]);
    try {
      // const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/chat/history/${sessionId}?user_id=${localStorage.getItem('user_email') || 'anonymous'}`);
      const token = localStorage.getItem('token');
      const userId = localStorage.getItem('user_id');
      console.log("Loading history for user_id:", userId);
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/chat/history/${sessionId}?user_id=${userId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const historyData = await res.json();
        // Transform history into messages format if needed
        setMessages(historyData);
        
        // If the last message has a trace, load it into the global history state for the drawer
        const lastAssistant = [...historyData].reverse().find(m => m.role === 'assistant' && m.history);
        if (lastAssistant) {
          setHistory(lastAssistant.history);
        }
      }
    } catch (err) {
      setError('Failed to load session history.');
    } finally {
      setLoading(false);
    }
  };

  const startNewChat = () => {
    setCurrentSessionId(crypto.randomUUID());
    setMessages([]);
    setHistory([]);
    setQuery('');
  };

  const sendQuery = async (text: string) => {
    if (!text?.trim()) {
      return;
    }

    setLoading(true);
    setError('');
    setHistory([]); // Reset history for the current run
    setStreamingContent('');
    setStatusMessage('Initiating simulation...');

    const newUserMessage = { role: 'user', content: text };
    setMessages(prev => [...prev, newUserMessage]);
    setQuery('');

    // Robust WebSocket URL construction (handles CloudShell port mapping)
    const getWsUrl = () => {
      let apiBase = import.meta.env.VITE_API_BASE_URL || window.location.origin;
      if (!apiBase.startsWith('http')) {
        let origin = window.location.origin.replace(/\/$/, "");
        if (origin.includes('5173-cs-')) { // CloudShell Hack: If we are on port 5173 (frontend), swap to 8080 (backend)
          origin = origin.replace('5173-cs-', '8080-cs-');
        }
        apiBase = `${origin}${apiBase.startsWith('/') ? '' : '/'}${apiBase}`;
      }
      apiBase = apiBase.replace(/\/$/, "");
      let wsUrl = apiBase.replace(/^http/, "ws");
      const path = wsUrl.endsWith('/api') ? '/ws/plan-design-what-if' : '/api/ws/plan-design-what-if';
      return wsUrl + path;
    };

    const wsUrl = getWsUrl();
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;
    const userId = localStorage.getItem('user_id');
    socket.onopen = () => {
      socket.send(JSON.stringify({
        query: text,
        thread_id: currentSessionId,
        // user_id: localStorage.getItem('user_email') || 'anonymous',
        user_id: userId,
        plan_context: {} 
      }));
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        if (data.type === 'status') {
          setStatusMessage(data.message);
        } 
        else if (data.type === 'history_step') {
          setHistory(prev => [...prev, data.step]);
        } 
        else if (data.type === 'chunk') {
          setStreamingContent(prev => prev + data.data);
        } 
        else if (data.type === 'final_result') {
          const result = data.data;
          const assistantMessage = {
            role: 'assistant',
            content: result.final_response,
            simulation: result.simulation_results,
            history: result.agent_interaction_history
          };
          setMessages(prev => [...prev, assistantMessage]);
          setHistory(result.agent_interaction_history);
          setStreamingContent('');
          setLoading(false);
        } 
        else if (data.type === 'done') {
          setLoading(false);
          socket.close();
          fetchSessions();
        } 
        else if (data.type === 'error') {
          setError(data.message);
          setLoading(false);
          socket.close();
        }
      } catch (e) {
        console.error("Error parsing WS message", e);
      }
    };

    socket.onerror = (err) => {
      console.error("WebSocket error:", err);
      setError('Connection failed. Ensure the backend is running and the WebSocket URL is reachable.');
      setLoading(false);
    };

    socket.onclose = (e) => {
      if (!e.wasClean) {
        console.log("WS closed unexpectedly", e.code, e.reason);
      }
      setLoading(false);
    };
  };

  const handleRun = () => {
    sendQuery(query);
  };

  const handleSampleClick = (sample: string) => {
    setQuery(sample);
    sendQuery(sample);
  };

  return (
    <div style={styles.pageWrapper}>
      {/* Header at the top-most part of the page */}
      <header style={styles.topHeader}>
        <div style={styles.header}>
          <div>
            <h1 style={styles.title}>What-If Simulator</h1>
            <p style={styles.subtitle}>Describe a plan design change in plain English. AI projects the impact on participation, deferral, ADP test, and total cost.</p>
          </div>
        </div>
      </header>

      <div style={styles.layout}>
        {/* Left Panel with hover functionality similar to Retirement AI */}
        <aside 
          style={{...styles.sidebar, width: isSidebarOpen ? '260px' : '72px'}}
          onMouseEnter={() => setIsSidebarOpen(true)}
          onMouseLeave={() => setIsSidebarOpen(false)}
        >
          <button style={styles.newChatBtn} onClick={startNewChat}>
            <Plus size={20} />
            {isSidebarOpen && <span style={{ marginLeft: '8px' }}>New Simulation</span>}
          </button>
          
          {isSidebarOpen && (
            <div style={styles.sessionList}>
              {sessions.map(s => (
                <button 
                  key={s.session_id} 
                  style={{...styles.sessionItem, backgroundColor: currentSessionId === s.session_id ? '#eff6ff' : 'transparent'}}
                  onClick={() => loadSession(s.session_id)}
                >
                  <MessageSquare size={14} style={{flexShrink: 0}} />
                  <span style={styles.sessionTitle}>{s.title}</span>
                </button>
              ))}
            </div>
          )}
          
          <div style={styles.sidebarFooter}>
            <button 
              style={{...styles.agentCycleBtn, color: isAgentCycleOpen ? '#2563eb' : '#475569'}} 
              onClick={() => setIsAgentCycleOpen(!isAgentCycleOpen)}
            >
              <Activity size={20} />
              {isSidebarOpen && <span style={{ marginLeft: '8px' }}>Agent Cycle</span>}
            </button>
          </div>
        </aside>

        <div style={styles.mainArea}>
          <div style={styles.chatScrollArea}>
            <div style={styles.messagesContainer}>
              {messages.length === 0 && !loading && (
                <div style={styles.emptyState}>
                  <p style={{marginBottom: '20px', color: '#64748b'}}>Describe a change to see the projected impact:</p>
                  <div style={styles.samplesGrid}>
                    {samples.map((sample) => (
                      <button key={sample} type="button" onClick={() => handleSampleClick(sample)} style={styles.sampleButton}>
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg, i) => (
                <div key={i} style={msg.role === 'user' ? styles.userRow : styles.assistantRow}>
                  <div style={msg.role === 'user' ? styles.userBubble : styles.assistantBubble}>
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                    
                    {msg.simulation?.impacts && (
                      <div style={styles.chartContainer}>
                        <h3 style={styles.chartTitle}>Metric Comparison: Before vs. After</h3>
                        <div style={styles.metricsGrid}>
                          {msg.simulation.impacts.map((imp: any, idx: number) => (
                            <div key={idx} style={styles.metricCard}>
                              <div style={styles.metricHeader}>
                                <span style={styles.metricName}>{imp.metric}</span>
                                <span style={{
                                  ...styles.metricDelta, 
                                  color: imp.direction?.toLowerCase().includes('up') ? '#10b981' : '#ef4444'
                                }}>
                                  {imp.delta}
                                </span>
                              </div>
                              <div style={styles.barTrack}>
                                <div 
                                  style={{
                                    ...styles.barCurrent, 
                                    width: (() => {
                                      const cur = parseFloat(imp.currentValue?.replace(/[^0-9.]/g, ''));
                                      const proj = parseFloat(imp.projectedValue?.replace(/[^0-9.]/g, ''));
                                      if (!isNaN(cur) && !isNaN(proj) && (cur !== 0 || proj !== 0)) {
                                        return `${(cur / Math.max(cur, proj)) * 95}%`;
                                      }
                                      return '60%';
                                    })()
                                  }} 
                                  title={`Current: ${imp.currentValue}`}>
                                  <span style={styles.barLabel}>Before: {imp.currentValue}</span>
                                </div>
                              </div>
                              <div style={styles.barTrack}>
                                <div 
                                  style={{
                                    ...styles.barProjected, 
                                    width: (() => {
                                      const cur = parseFloat(imp.currentValue?.replace(/[^0-9.]/g, ''));
                                      const proj = parseFloat(imp.projectedValue?.replace(/[^0-9.]/g, ''));
                                      if (!isNaN(cur) && !isNaN(proj) && (cur !== 0 || proj !== 0)) {
                                        return `${(proj / Math.max(cur, proj)) * 95}%`;
                                      }
                                      return imp.direction?.toLowerCase().includes('up') ? '85%' : '40%';
                                    })(), 
                                    backgroundColor: imp.direction?.toLowerCase().includes('up') ? '#10b981' : '#ef4444'
                                  }} 
                                  title={`Projected: ${imp.projectedValue}`}
                                >
                                  <span style={styles.barLabel}>After: {imp.projectedValue}</span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                        {msg.simulation.trajectory && <TrajectoryChart data={msg.simulation.trajectory} />}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {loading && (
                <div style={styles.assistantRow}>
                  <div style={styles.assistantBubble}>
                    <div style={{display: 'flex', alignItems: streamingContent ? 'flex-start' : 'center', gap: '8px'}}>
                      {!streamingContent && <Loader2 size={16} className="spinner" />}
                      {streamingContent ? (
                        <div style={{flex: 1}}>
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{streamingContent}</ReactMarkdown>
                        </div>
                      ) : (
                        <span>{statusMessage}</span>
                      )}
                    </div>
                  </div>
                </div>
              )}
              {error && <div style={styles.errorInline}>{error}</div>}
              <div ref={messagesEndRef} />
            </div>
          </div>

          <div style={styles.inputArea}>
            <div style={styles.inputWrapper}>
                <textarea
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), handleRun())}
                  placeholder="Describe a plan design change..."
                  style={styles.textarea}
                  rows={1}
                />
                <button
                  type="button"
                  onClick={handleRun}
                  onMouseEnter={() => setIsSimulateHovered(true)}
                  onMouseLeave={() => setIsSimulateHovered(false)}
                  disabled={loading || !query.trim()}
                  style={{
                    ...styles.sendBtn, 
                    opacity: loading || !query.trim() ? 0.5 : 1,
                    backgroundColor: isSimulateHovered && !loading && query.trim() ? '#c7c7c7' : 'transparent',
                    color: isSimulateHovered && !loading && query.trim() ? '#1e40af' : '#2563eb'
                  }}
                >
                  SIMULATE
                </button>
            </div>
          </div>

          {/* Bottom Drawer for Agent Cycle */}
          {isAgentCycleOpen && (
            <div style={styles.drawerOverlay}>
              <div style={styles.drawer}>
                <div style={styles.drawerHeader}>
                  <span style={styles.drawerTitle}><Activity size={16} /> Agent Cycle</span>
                  <button style={styles.closeDrawerBtn} onClick={() => setIsAgentCycleOpen(false)}><X size={18} /></button>
                </div>
                <div style={styles.drawerContent}>
                  <HistorySection history={history} />
                  <div ref={drawerEndRef} />
                </div>
              </div>
            </div>
          )}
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
    width: '100%',
    overflow: 'hidden',
  },
  topHeader: {
    backgroundColor: '#ffffff',
    borderBottom: '1px solid #e2e8f0',
    flexShrink: 0,
  },
  layout: {
    display: 'flex',
    width: '100%',
    flex: 1,
    overflow: 'hidden',
    background: '#ffffff',
  },
  sidebar: {
    backgroundColor: '#f8fafc',
    borderRight: '1px solid #e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    flexShrink: 0,
    transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
    overflow: 'hidden',
    padding: '16px',
  },
  newChatBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    padding: '12px',
    background: '#ffffff',
    color: '#1e293b',
    border: '1px solid #e2e8f0',
    borderRadius: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    fontSize: '14px',
    whiteSpace: 'nowrap',
  },
  sessionList: {
    flex: 1,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  sessionItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px',
    borderRadius: '8px',
    border: 'none',
    cursor: 'pointer',
    textAlign: 'left',
    fontSize: '13px',
    color: '#475569',
  },
  sessionTitle: {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  sidebarFooter: {
    marginTop: 'auto',
    paddingTop: '16px',
    borderTop: '1px solid #e2e8f0',
  },
  agentCycleBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: '14px',
    padding: '12px 4px',
    whiteSpace: 'nowrap',
  },
  mainArea: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    position: 'relative',
  },
  header: {
    padding: '16px 40px',
    borderBottom: '1px solid #ffffff',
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
  chatScrollArea: {
    flex: 1,
    overflowY: 'auto',
    padding: '24px',
  },
  messagesContainer: {
    maxWidth: '900px',
    margin: '0 auto',
    width: '100%',
  },
  userRow: {
    display: 'flex',
    justifyContent: 'flex-end',
    marginBottom: '20px',
  },
  userBubble: {
    backgroundColor: '#afafaf',
    color: '#ffffff',
    padding: '12px 18px',
    borderRadius: '18px 18px 2px 18px',
    maxWidth: '80%',
    fontSize: '15px',
    boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
  },
  assistantRow: {
    display: 'flex',
    justifyContent: 'flex-start',
    marginBottom: '20px',
  },
  assistantBubble: {
    backgroundColor: '#f1f5f9',
    color: '#1e293b',
    padding: '16px 20px',
    borderRadius: '18px 18px 18px 2px',
    maxWidth: '90%',
    fontSize: '15px',
    lineHeight: '1.6',
    boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
  },
  emptyState: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    textAlign: 'center',
    padding: '40px 0',
  },
  inputArea: {
    padding: '12px 40px',
    borderTop: '1px solid #e2e8f0',
    background: '#ffffff',
  },
  inputWrapper: {
    maxWidth: '900px',
    margin: '0 auto',
    display: 'flex',
    alignItems: 'center',
    border: '1px solid #d1d5db',
    borderRadius: '24px',
    backgroundColor: '#e2e2e2',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
    overflow: 'hidden',
    padding: 0,
    position: 'relative',
    zIndex: 1,
  },
  textarea: {
    flex: 1,
    border: 'none',
    padding: '12px 16px',
    fontSize: '15px',
    lineHeight: 1.4,
    resize: 'none',
    minHeight: '40px',
    maxHeight: '150px',
    color: '#1e293b',
    outline: 'none',
    background: '#e2e2e2',
  },
  sendBtn: {
    background: '#e2e2e2',
    color: '#2563eb',
    border: 'none',
    padding: '0 20px',
    alignSelf: 'stretch',
    fontWeight: 700,
    fontSize: '12px',
    letterSpacing: '0.05em',
    cursor: 'pointer',
    borderLeft: '1px solid #585858',
    transition: 'all 0.2s ease',
    position: 'relative',
    zIndex: 10,
  },
  drawerOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    top: 0,
    backgroundColor: 'rgba(0,0,0,0.2)',
    zIndex: 10,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
  },
  drawer: {
    height: '60%',
    background: '#ffffff',
    borderTop: '1px solid #e2e8f0',
    boxShadow: '0 -4px 20px rgba(0,0,0,0.1)',
    display: 'flex',
    flexDirection: 'column',
  },
  drawerHeader: {
    padding: '12px 20px',
    borderBottom: '1px solid #f1f5f9',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    background: '#f8fafc',
  },
  drawerTitle: {
    fontSize: '13px',
    fontWeight: 700,
    color: '#475569',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  closeDrawerBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: '#94a3b8',
  },
  drawerContent: {
    flex: 1,
    overflowY: 'auto',
    padding: '20px',
  },
  chartContainer: {
    padding: '16px',
    backgroundColor: '#f8fafc',
    borderRadius: '16px',
    marginTop: '16px',
    border: '1px solid #e2e8f0'
  },
  chartTitle: {
    fontSize: '14px',
    fontWeight: 700,
    color: '#334155',
    marginBottom: '12px',
    textTransform: 'uppercase'
  },
  metricsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '12px'
  },
  metricCard: {
    backgroundColor: '#fff',
    padding: '12px',
    borderRadius: '12px',
    border: '1px solid #e2e8f0'
  },
  metricHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    marginBottom: '8px'
  },
  metricName: {
    fontSize: '13px',
    fontWeight: 600,
    color: '#1e293b'
  },
  metricDelta: {
    fontSize: '12px',
    fontWeight: 700
  },
  barTrack: {
    height: '24px',
    backgroundColor: '#f8fafc',
    borderRadius: '4px',
    marginBottom: '4px',
    position: 'relative',
    overflow: 'hidden',
    border: '1px solid #f1f5f9'
  },
  barCurrent: {
    height: '100%',
    backgroundColor: '#94a3b8',
    width: '70%',
    display: 'flex',
    alignItems: 'center',
    paddingLeft: '8px'
  },
  barProjected: {
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    paddingLeft: '8px'
  },
  barLabel: {
    fontSize: '10px',
    color: '#fff',
    fontWeight: 600,
    whiteSpace: 'nowrap'
  },
  samplesGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '12px',
    width: '100%'
  },
  sampleButton: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '10px 16px',
    borderRadius: '999px',
    border: '1px solid #e2e8f0',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    cursor: 'pointer',
    fontSize: '13px',
    textAlign: 'center',
    lineHeight: 1.4,
  },
  errorInline: {
    borderRadius: '16px',
    padding: '12px 14px',
    backgroundColor: '#fef2f2',
    color: '#991b1b',
    border: '1px solid #fecaca',
    fontSize: '14px',
    marginTop: '12px'
  }
};
