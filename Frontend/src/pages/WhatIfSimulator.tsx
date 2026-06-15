import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import ReactDOM from 'react-dom'; // Import ReactDOM for createPortal
import Plot from 'react-plotly.js';
import { 
  ChevronLeft,
  ChevronRight,
  MessageSquare, 
  Terminal, 
  ChevronDown, 
  ChevronUp, 
  Send, 
  Activity, 
  Loader2, // Re-added Loader2
  X, 
  Trash2,
  Edit,
  Plus
} from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext';

interface ChatSession {
  id: string;
  title: string;
  isDeleted?: boolean;
}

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
              {step.agent === 'schema_agent' && <span style={{ fontSize: '10px', backgroundColor: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: '999px', fontWeight: 600 }}>Schema Discovery</span>}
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

interface PlotlyTrajectoryChartProps {
  trajectory: {
    [metricName: string]: Array<{ year: number; before: number; after: number }>;
  };
}

const PlotlyTrajectoryChart: React.FC<PlotlyTrajectoryChartProps> = ({ trajectory }) => {
  const [selectedMetricIndex, setSelectedMetricIndex] = useState<number | null>(null);

  if (!trajectory || Object.keys(trajectory).length === 0) {
    return null;
  }

  const metricKeys = Object.keys(trajectory);
  const isModalOpen = selectedMetricIndex !== null;

  const getMetricTitle = (metricKey: string): string => {
    switch (metricKey) {
      case 'participation': return 'Participation Rate';
      case 'deferral': return 'Average Deferral Rate';
      // case 'adp': return 'ADP Test Spread';
      case 'cost': return 'Total Annual Plan Cost';
      default: return metricKey.replace(/([A-Z])/g, ' $1').replace(/^./, (str) => str.toUpperCase());
    }
  };

  const getAxisFormat = (metricKey: string) => {
    switch (metricKey) {
      case 'participation':
      case 'deferral': return '.1%'; // Formats decimals as percentages (e.g., 0.75 to 75.0%)
      case 'cost': return '$,.0f'; // Currency format
      default: return '';
    }
  };

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedMetricIndex === null) return;
    setSelectedMetricIndex(prev => (prev! > 0 ? prev! - 1 : metricKeys.length - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedMetricIndex === null) return;
    setSelectedMetricIndex(prev => (prev! < metricKeys.length - 1 ? prev! + 1 : 0));
  };

  const renderPlot = (metricKey: string, isThumbnail: boolean) => {
    const dataPoints = trajectory[metricKey];
    const years = dataPoints.map(d => d.year.toString());
    const beforeValues = dataPoints.map(d => d.before);
    const afterValues = dataPoints.map(d => d.after);

    const plotData = [
      {
        x: years,
        y: beforeValues,
        mode: 'lines+markers',
        name: 'Before',
        line: { color: '#94a3b8', width: isThumbnail ? 2 : 3 },
        marker: { size: isThumbnail ? 4 : 8 }
      },
      {
        x: years,
        y: afterValues,
        mode: 'lines+markers',
        name: 'After',
        line: { color: '#3b82f6', width: isThumbnail ? 2 : 3 },
        marker: { size: isThumbnail ? 4 : 8 }
      }
    ];

    const plotLayout = {
      title: {
        text: isThumbnail ? getMetricTitle(metricKey) : getMetricTitle(metricKey) + ' Trajectory',
        font: { size: isThumbnail ? 12 : 18, color: '#334155', fontWeight: 'bold' }
      },
      xaxis: {
        visible: !isThumbnail,
        title: 'Year',
        tickangle: -45,
        gridcolor: '#e2e8f0'
      },
      yaxis: {
        visible: !isThumbnail,
        tickformat: getAxisFormat(metricKey),
        gridcolor: '#e2e8f0'
      },
      margin: isThumbnail ? { l: 10, r: 10, b: 10, t: 30 } : { l: 60, r: 30, b: 80, t: 60 },
      hovermode: isThumbnail ? false : 'x unified',
      showlegend: !isThumbnail,
      legend: { orientation: 'h', y: 1.1 },
      paper_bgcolor: 'transparent',
      plot_bgcolor: 'transparent',
      height: isThumbnail ? 140 : 450,
      autosize: true
    };

    return (
      <Plot
        data={plotData as any}
        layout={plotLayout as any}
        config={{ responsive: true, displayModeBar: false }}
        style={{ width: '100%', height: '100%' }}
      />
    );
  };

  return (
    <div style={{ marginTop: '24px' }}>
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', 
        gap: '16px' 
      }}>
        {metricKeys.map((metricKey, idx) => (
          <div 
            key={metricKey} 
            onClick={() => setSelectedMetricIndex(idx)}
            style={{ 
              cursor: 'pointer',
              border: '1px solid #e2e8f0', 
              borderRadius: '12px', 
              overflow: 'hidden',
              backgroundColor: '#fff',
              transition: 'transform 0.2s, box-shadow 0.2s',
              boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 4px 6px rgba(0,0,0,0.1)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
            }}
          >
            {renderPlot(metricKey, true)}
          </div>
        ))}
      </div>

      {isModalOpen && ReactDOM.createPortal(
        <div
          style={styles.modalOverlay}
          onClick={() => setSelectedMetricIndex(null)} // Close modal on overlay click
        >
          <div 
            style={styles.chartDrawer} 
            onClick={(e) => e.stopPropagation()}
          >
            <div style={styles.sideDrawerHeader}>
              <span style={styles.drawerTitle}>
                <Activity size={16} /> {getMetricTitle(metricKeys[selectedMetricIndex!])} Trajectory
              </span>
              <button style={styles.closeSideDrawerBtn} onClick={() => setSelectedMetricIndex(null)}>
                <X size={18} />
              </button>
            </div>
            
            <div style={styles.sideDrawerContent}>
              <button style={styles.navBtnLeftInside} onClick={handlePrev}><ChevronLeft size={32} /></button>
              <div style={{ width: '100%', height: '100%', padding: '20px 40px' }}>
                {renderPlot(metricKeys[selectedMetricIndex!], false)}
              </div>
              <button style={styles.navBtnRightInside} onClick={handleNext}><ChevronRight size={32} /></button>
            </div>
          </div>
        </div>,
        document.body // Render into document.body
      )}
    </div>
  );
};


interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: any[];
  simulation?: any;
  history?: any[];
}

const WELCOME_MESSAGE_CLEAN = "Welcome to What-If simulator. I will help you simulate the impact of your plan change. Describe a Plan change.";
const WELCOME_MESSAGE: Message = {
  role: "assistant",
  content: "Welcome to What-If simulator. I will help you simulate the impact of your plan change. Describe a Plan change, or choose one from below."
};

const MAIN_SESSION_KEY = "main_retirement_ai_session_id";
const MAIN_SESSION_EXPIRATION_KEY = "main_retirement_ai_session_expiration";
const SESSION_STORAGE_KEY_PREFIX = "what_if_session_";
const THREAD_LIST_KEY_PREFIX = "what_if_thread_list_";
const LAST_ACTIVE_THREAD_KEY_PREFIX = "what_if_last_active_thread_";

const generateUUID = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
};

const generateAndStoreMainSessionId = (currentUserId: string): string => {
  const storedSessionId = localStorage.getItem(MAIN_SESSION_KEY);
  const storedExpiration = localStorage.getItem(MAIN_SESSION_EXPIRATION_KEY);
  const now = Date.now();

  if (storedSessionId && storedExpiration && parseInt(storedExpiration, 10) > now) {
    return storedSessionId;
  } else {
    const newSessionId = generateUUID();
    const expirationTime = now + 30 * 24 * 60 * 60 * 1000;
    localStorage.setItem(MAIN_SESSION_KEY, newSessionId);
    localStorage.setItem(MAIN_SESSION_EXPIRATION_KEY, expirationTime.toString());
    return newSessionId;
  }
};

const loadSessionHistoryFromLocal = (threadId: string): Message[] => {
  if (!threadId) return [];
  try {
    const stored = sessionStorage.getItem(SESSION_STORAGE_KEY_PREFIX + threadId);
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    return [];
  }
};

const saveSessionHistoryToLocal = (threadId: string, msgs: Message[]) => {
  if (!threadId) return;
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY_PREFIX + threadId, JSON.stringify(msgs));
  } catch (error) {}
};

const getThreadList = (currentUserId: string | null): ChatSession[] => {
  if (!currentUserId) return [];
  try {
    const stored = localStorage.getItem(THREAD_LIST_KEY_PREFIX + currentUserId);
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    return [];
  }
};

const saveThreadList = (currentUserId: string | null, threads: ChatSession[]) => {
  if (!currentUserId) return;
  try {
    localStorage.setItem(THREAD_LIST_KEY_PREFIX + currentUserId, JSON.stringify(threads));
  } catch (error) {}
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
  const [messages, setMessages] = useState<Message[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('Understanding the scenario...');
  const [streamingContent, setStreamingContent] = useState('');

  // UI State
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const assistantContentRef = useRef<string>("");
  const typingQueue = useRef<string>("");
  const [isAgentCycleOpen, setIsAgentCycleOpen] = useState(false);
  const [isSimulateHovered, setIsSimulateHovered] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingSessionTitle, setEditingSessionTitle] = useState<string>("");
  const [currentSessionId, setCurrentSessionId] = useState<string>("");
  const [userId, setUserId] = useState<string | null>(null);
  const [mainSessionId, setMainSessionId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const drawerEndRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const { state: authState } = useAuth();
  const user = authState.user;

  useEffect(() => {
    if (authState.loading) return;
    if (user?.userId) {
      const email = user.email;
      const uuid = user.userId;
      setUserId(uuid);
      const msid = user.mainSessionId || generateAndStoreMainSessionId(email);
      setMainSessionId(msid);

      const storedThreads = getThreadList(email);
      if (storedThreads.length > 0) {
        setSessions(storedThreads);
        const lastActive = localStorage.getItem(`${LAST_ACTIVE_THREAD_KEY_PREFIX}${email}_${msid}`);
        const initialId = lastActive || storedThreads[0].id;
        setCurrentSessionId(initialId);
        const localHistory = loadSessionHistoryFromLocal(initialId);
        setMessages(localHistory.length > 0 ? localHistory : [WELCOME_MESSAGE]);
      } else {
        const newId = generateUUID();
        setCurrentSessionId(newId);
        setMessages([WELCOME_MESSAGE]);
        const newThread = { id: newId, title: "New Simulation" };
        setSessions([newThread]);
        saveThreadList(email, [newThread]);
        localStorage.setItem(`${LAST_ACTIVE_THREAD_KEY_PREFIX}${email}_${msid}`, newId);
      }
      fetchSessions();
    }
  }, [user, authState.loading]);

  useEffect(() => {
    if (currentSessionId && messages.length > 0) {
      saveSessionHistoryToLocal(currentSessionId, messages);
      if (userId && mainSessionId) {
        localStorage.setItem(`${LAST_ACTIVE_THREAD_KEY_PREFIX}${userId}_${mainSessionId}`, currentSessionId);
      }
    }
  }, [messages, currentSessionId, userId, mainSessionId]);

  useEffect(() => {
    // Automated schema discovery on load
    const syncSchema = async () => {
      try { await fetch(getHttpUrl('/api/discover-schema')); }
      catch (e) { console.error("Schema sync failed", e); }
    };
    syncSchema();
  }, []);

  const getHttpUrl = (path: string) => {
    const apiBase = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
    let origin = window.location.origin;

    if (origin.includes(':5173')) origin = origin.replace(':5173', ':8000');
    if (origin.includes('5173-cs-')) origin = origin.replace('5173-cs-', '8000-cs-');

    let fullBase = "";
    if (apiBase.startsWith('http')) {
      fullBase = apiBase;
    } else {
      fullBase = origin + (apiBase.startsWith('/') ? '' : '/') + apiBase;
    }

    fullBase = fullBase.replace(/\/$/, "");
    const cleanPath = path.startsWith('/') ? path : '/' + path;
    if (fullBase.endsWith('/api') && cleanPath.startsWith('/api/')) {
      return fullBase + cleanPath.substring(4);
    }
    return fullBase + cleanPath;
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, statusMessage]);

  useEffect(() => {
    drawerEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history]);

  const fetchSessions = async () => {
        if (!userId || !authState.token || !mainSessionId) return;
    try {
      const res = await fetch(getHttpUrl(`/api/chat/sessions?main_session_id=${mainSessionId}&feature=what_if`), {
        headers: { 'Authorization': `Bearer ${authState.token}` }
      });
      if (res.ok) {
        const backendSessions = await res.json();
        if (!Array.isArray(backendSessions)) return;

        const localThreads = getThreadList(userId);
        const mergedSessions = backendSessions.map((bs: any) => {
          const sessionId = bs.id || bs.session_id;
          const local = localThreads.find(lt => lt.id === sessionId);
          return { id: sessionId, title: bs.title || local?.title || "Untitled Simulation" };
        });
        setSessions(mergedSessions);
        saveThreadList(userId, mergedSessions);
      }
    } catch (err) {
      console.error('Failed to fetch sessions');
    }
  };

  const saveSessionHistoryToBackend = async (threadId: string, currentUserId: string, currentMainSessionId: string, msgs: Message[], isDeleted = false) => {
    if (msgs.length > 0 && authState.token) {
      const firstUserMessage = msgs.find(m => m.role === 'user');
      const firstLine = firstUserMessage ? firstUserMessage.content.split('\n')[0].trim() : "New Simulation";
      const title = firstLine.length > 50 ? firstLine.substring(0, 50) + "..." : firstLine;

      try {
        const res = await fetch(getHttpUrl('/api/chat/save-session'), {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${authState.token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            thread_id: threadId,
            user_id: currentUserId,
            main_session_id: currentMainSessionId,
            title: title,
            feature: "what_if",
            is_deleted: isDeleted,
            messages: msgs
          })
        });
        if (res.ok) {
          setSessions(prev => {
            const updated = prev.map(s => s.id === threadId ? { ...s, title: title } : s);
            saveThreadList(currentUserId, updated);
            return updated;
          });
        }
      } catch (error) {
        console.error("Failed to save session:", error);
      }
    }
  };

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (userId && mainSessionId) {
        const localThreads = getThreadList(userId);
        localThreads.forEach(thread => {
          const msgs = loadSessionHistoryFromLocal(thread.id);
          if (msgs.length > 0) {
            const firstUserMessage = msgs.find(m => m.role === 'user');
            const firstLine = firstUserMessage ? firstUserMessage.content.split('\n')[0].trim() : "New Simulation";
            const title = firstLine.length > 50 ? firstLine.substring(0, 50) + "..." : firstLine;

            const payload = JSON.stringify({
              thread_id: thread.id,
              user_id: userId,
              main_session_id: mainSessionId,
              title: title,
              feature: "what_if",
              is_deleted: !!thread.isDeleted,
              messages: msgs
            });
            navigator.sendBeacon(getHttpUrl('/api/chat/save-session'), new Blob([payload], { type: 'application/json' }));
          }
        });
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [currentSessionId, messages, userId, mainSessionId]);

  const loadSession = async (sessionId: string) => {
    if (!userId || !authState.token) return;
    setLoading(true);
    setCurrentSessionId(sessionId);

    const localHistory = loadSessionHistoryFromLocal(sessionId);
    if (localHistory.length > 0) {
      setMessages(localHistory);
      setLoading(false);
      return;
    }

    setHistory([]);
    try {
      const res = await fetch(getHttpUrl(`/api/chat/history/${sessionId}?main_session_id=${mainSessionId}&feature=what_if`), {
        headers: { 'Authorization': `Bearer ${authState.token}` }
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
        // Save to session storage after fetching to avoid redundant API calls
        saveSessionHistoryToLocal(sessionId, historyData);
      }
    } catch (err) {
      setError('Failed to load session history.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSession = async (e: React.MouseEvent, threadId: string) => {
    e.stopPropagation();
    if (!userId || !mainSessionId || !authState.token) return;
    if (loading) return;
    if (!window.confirm("Remove this chat from history?")) return;

    // Deferred delete: Hide from UI, mark in localStorage list
    setSessions(prev => {
      const updated = prev.map(s => s.id === threadId ? { ...s, isDeleted: true } : s);
      saveThreadList(userId, updated);
      return updated;
    });

    if (currentSessionId === threadId) {
      const remainingVisible = sessions.filter(s => s.id !== threadId && !s.isDeleted);
      if (remainingVisible.length > 0) {
        loadSession(remainingVisible[0].id);
      } else {
        startNewChat();
      }
    }
  };

  const handleRenameSession = async (threadId: string, newTitle: string) => {
    if (!newTitle.trim() || !userId) {
      setEditingSessionId(null);
      return;
    }
    setSessions(prev => {
      const updated = prev.map(s => s.id === threadId ? { ...s, title: newTitle } : s);
      saveThreadList(userId, updated);
      return updated;
    });
    setEditingSessionId(null);
  };

  const startNewChat = () => {
    const newId = generateUUID();
    setCurrentSessionId(newId);
    setMessages([WELCOME_MESSAGE]);
    setHistory([]);
    setQuery('');
    typingQueue.current = "";
    assistantContentRef.current = "";

    const newThread = { id: newId, title: "New Simulation" };
    setSessions(prev => {
      const updated = [newThread, ...prev];
      saveThreadList(userId, updated);
      return updated;
    });
    localStorage.setItem(`${LAST_ACTIVE_THREAD_KEY_PREFIX}${userId}_${mainSessionId}`, newId);
  };

  // Character-by-character typing effect for consistency
  useEffect(() => {
    if (!loading && typingQueue.current.length === 0) return;
    const interval = setInterval(() => {
      if (typingQueue.current.length > 0) {
        const increment = typingQueue.current.length > 50 ? 8 : 1;
        const chars = typingQueue.current.slice(0, increment);
        typingQueue.current = typingQueue.current.slice(increment);
        setStreamingContent(prev => prev + chars);
      }
    }, 15);
    return () => clearInterval(interval);
  }, [loading]);

  const sendQuery = async (text: string) => {
    if (!text?.trim()) {
      return;
    }

    if (!userId || !mainSessionId) {
      setError("User session not initialized. Please try logging in again.");
      return;
    }

    setLoading(true);
    setError('');
    setHistory([]); // Reset history for the current run
    setStreamingContent('');
    setStatusMessage('Initiating simulation...');

    let currentMsgs = messages;
    // Clean first message if it's the initial welcome
    if (messages.length === 1 && messages[0].content === WELCOME_MESSAGE.content) {
      currentMsgs = [{ ...messages[0], content: WELCOME_MESSAGE_CLEAN }];
    }

    const newUserMessage: Message = { role: 'user', content: text };
    const updatedWithUser = [...currentMsgs, newUserMessage];
    setMessages(updatedWithUser);
    setQuery('');

    // If this is the first interaction, add to sessions list with generated title
    if (messages.length === 1) {
      const firstLine = text.split('\n')[0].trim();
      const title = firstLine.length > 50 ? firstLine.substring(0, 50) + "..." : firstLine;
      // Update title locally immediately
      setSessions(prev => {
        const updated = prev.map(s => s.id === currentSessionId ? { ...s, title } : s);
        if (userId) saveThreadList(userId, updated);
        return updated;
      });
      saveSessionHistoryToBackend(currentSessionId, userId, mainSessionId, updatedWithUser);
    }

    const wsUrl = getHttpUrl('/api/ws/plan-design-what-if').replace(/^http/, "ws");
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      socket.send(JSON.stringify({
        query: text,
        thread_id: currentSessionId,
        user_id: userId,
        main_session_id: mainSessionId,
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
          typingQueue.current += data.data;
        } 
        else if (data.type === 'final_result') {
          const result = data.data;
          // Capture actual final response for disclaimer trigger
          const assistantMessage: Message = {
            role: 'assistant',
            content: result.final_response,
            simulation: result.simulation_results,
            history: result.agent_interaction_history || []
          };
          setMessages((prev: Message[]) => {
            const final = [...prev, assistantMessage];
            saveSessionHistoryToBackend(currentSessionId, userId, mainSessionId, final);
            return final;
          });
          setHistory(result.agent_interaction_history || []);
          setStreamingContent('');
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
            <p style={styles.subtitle}>Describe a plan design change in plain English. AI projects the impact on participation, deferral, and total cost.</p>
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
              {sessions.filter(s => !s.isDeleted).map(s => (
                <button 
                  key={s.id} 
                  style={{
                    ...styles.sessionItem, 
                    backgroundColor: currentSessionId === s.id ? '#eff6ff' : 'transparent',
                    color: currentSessionId === s.id ? '#2563eb' : '#475569',
                    fontWeight: currentSessionId === s.id ? 600 : 400,
                    justifyContent: 'space-between'
                  }}
                  onClick={() => {
                    if (editingSessionId !== s.id) {
                      loadSession(s.id);
                    }
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', flexGrow: 1 }}>
                    <MessageSquare size={14} style={{flexShrink: 0}} />
                    {editingSessionId === s.id ? (
                      <input
                        type="text"
                        value={editingSessionTitle}
                        onChange={(e) => setEditingSessionTitle(e.target.value)}
                        onBlur={() => handleRenameSession(s.id, editingSessionTitle)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setEditingSessionId(null);
                            setEditingSessionTitle("");
                          }
                        }}
                        autoFocus
                        style={{ flexGrow: 1, padding: '4px 6px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '13px', backgroundColor: '#fff', color: '#1e293b' }}
                      />
                    ) : (
                      <span style={styles.sessionTitle}>{s.title}</span>
                    )}
                  </div>
                  {isSidebarOpen && (
                    <Trash2 
                      size={14} 
                      onClick={(e) => handleDeleteSession(e, s.id)} 
                      style={{ flexShrink: 0, opacity: 0.7 }} 
                    />
                  )}
                  {isSidebarOpen && editingSessionId !== s.id && (
                    <Edit
                      size={14}
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingSessionId(s.id);
                        setEditingSessionTitle(s.title);
                      }}
                      style={{ flexShrink: 0, opacity: 0.7, cursor: 'pointer' }}
                    />
                  )}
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
              {messages.map((msg, i) => (
                <div key={i} style={msg.role === 'user' ? styles.userRow : styles.assistantRow}>
                  <div style={msg.role === 'user' ? styles.userBubble : styles.assistantBubble}>
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                    
                    {(msg.simulation?.scenario?.data?.metrics || msg.simulation?.trajectory) && (
                      <div style={styles.chartContainer}>
                        {msg.simulation?.scenario?.data?.metrics && (
                          <>
                            <h3 style={styles.chartTitle}>Metric Comparison: Before vs. After</h3>
                            <div style={styles.metricsGrid}>
                              {Object.entries(msg.simulation.scenario.data.metrics)
                                .filter(([name]) => !name.toUpperCase().includes('ADP'))
                                .map(([name, imp]: [string, any], idx: number) => (
                                <div key={idx} style={styles.metricCard}>
                                  <div style={styles.metricHeader}>
                                    <span style={styles.metricName}>{name}</span>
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
                                          const cur = parseFloat(imp.current?.replace(/[^0-9.]/g, ''));
                                          const proj = parseFloat(imp.projected?.replace(/[^0-9.]/g, ''));
                                          if (!isNaN(cur) && !isNaN(proj) && (cur !== 0 || proj !== 0)) {
                                            return `${(cur / Math.max(cur, proj)) * 95}%`;
                                          }
                                          return '60%';
                                        })()
                                      }} 
                                      title={`Current: ${imp.current}`}>
                                      <span style={styles.barLabel}>Before: {imp.current}</span>
                                    </div>
                                  </div>
                                  <div style={styles.barTrack}>
                                    <div 
                                      style={{
                                        ...styles.barProjected, 
                                        width: (() => {
                                          const cur = parseFloat(imp.current?.replace(/[^0-9.]/g, ''));
                                          const proj = parseFloat(imp.projected?.replace(/[^0-9.]/g, ''));
                                          if (!isNaN(cur) && !isNaN(proj) && (cur !== 0 || proj !== 0)) {
                                            return `${(proj / Math.max(cur, proj)) * 95}%`;
                                          }
                                          return imp.direction?.toLowerCase().includes('up') ? '85%' : '40%';
                                        })(), 
                                        backgroundColor: imp.direction?.toLowerCase().includes('up') ? '#10b981' : '#ef4444'
                                      }} 
                                      title={`Projected: ${imp.projected}`}
                                    >
                                      <span style={styles.barLabel}>After: {imp.projected}</span>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </>
                        )}
                        {msg.simulation?.trajectory && <PlotlyTrajectoryChart trajectory={msg.simulation.trajectory} />}
                      </div>
                    )}
                    {msg.role === 'assistant' && msg.content !== WELCOME_MESSAGE.content && msg.content !== WELCOME_MESSAGE_CLEAN && (
                      <div style={{ marginTop: '20px', fontSize: '12px', color: '#64748b', fontStyle: 'italic', borderTop: '1px solid #e2e8f0', paddingTop: '12px', textAlign: 'center' }}>
                        AI-generated outputs are approximate and should be independently reviewed before making any financial decisions.
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {messages.length === 1 && !loading && (
                <div style={{ ...styles.emptyState, height: 'auto', padding: '0 0 40px 0' }}>
                  <p style={{ marginBottom: '20px', color: '#64748b', fontSize: '14px' }}>Suggested scenarios to simulate:</p>
                  <div style={styles.samplesGrid}>
                    {samples.map((sample) => (
                      <button key={sample} type="button" onClick={() => handleSampleClick(sample)} style={styles.sampleButton}>
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {loading && (
                <div style={styles.assistantRow}>
                  <div style={{...styles.assistantBubble, display: 'flex', alignItems: 'flex-start', gap: '8px'}}> {/* Ensure Loader2 is used correctly */}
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
            <div style={styles.modalOverlay} onClick={() => setIsAgentCycleOpen(false)}>
              <div style={styles.sideDrawer} onClick={(e) => e.stopPropagation()}>
                <div style={styles.sideDrawerHeader}>
                  <span style={styles.drawerTitle}><Activity size={16} /> Agent Cycle</span>
                  <button style={styles.closeSideDrawerBtn} onClick={() => setIsAgentCycleOpen(false)}><X size={18} /></button>
                </div>
                <div style={styles.sideDrawerContent}>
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
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    backdropFilter: 'blur(4px)',
    zIndex: 1000,
    display: 'flex',
    justifyContent: 'flex-end',
    transition: 'opacity 0.25s',
  },
  chartDrawer: {
    width: 'min(650px, 94vw)',
    height: '100%',
    background: '#ffffff',
    boxShadow: '-8px 0 40px rgba(0,0,0,0.18)',
    display: 'flex',
    flexDirection: 'column',
    borderLeft: '1px solid #e2e8f0',
    animation: 'slideIn 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
  },
  sideDrawer: {
    width: 'min(560px, 94vw)',
    height: '100%',
    background: '#ffffff',
    boxShadow: '-8px 0 40px rgba(0,0,0,0.18)',
    display: 'flex',
    flexDirection: 'column',
    borderLeft: '1px solid #e2e8f0',
  },
  sideDrawerHeader: {
    padding: '1rem 1.25rem',
    borderBottom: '1px solid #f0f0f0',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    background: '#ffffff',
    flexShrink: 0,
  },
  closeSideDrawerBtn: {
    border: '1px solid #e5e7eb',
    background: 'transparent',
    color: '#6b7280',
    cursor: 'pointer',
    padding: '0.4rem',
    borderRadius: '6px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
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
  sideDrawerContent: {
    flex: 1,
    padding: '20px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'auto',
    background: '#f8fafc',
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