import React, { useState, useRef, useEffect } from 'react';
import { Send, ExternalLink, Loader2, Plus, MessageSquare } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Source {
  title: string;
  uri: string;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
}

const WELCOME_MESSAGE: Message = {
  role: "assistant",
  content: "Welcome to Retirement AI. Ask me anything about your plan, documents, or employer matching rules."
};

export const RetirementAI: React.FC = () => {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
  const [isLoading, setIsLoading] = useState(false);
  const [sessions, setSessions] = useState<any[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string>(
    crypto.randomUUID()
  );
  const [statusMessage, setStatusMessage] = useState("Understanding the query....");
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isSendHovered, setIsSendHovered] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  const typingQueue = useRef<string>("");
  const assistantContentRef = useRef<string>("");
  const socketRef = useRef<WebSocket | null>(null);

  // Fetch session list on mount
  useEffect(() => {
    fetchSessions().catch(err => console.error("Failed to load sessions:", err));
  }, []);

  
  // ✅ Store user_id from JWT into localStorage
  useEffect(() => {
    const token = localStorage.getItem("auth_token");

    if (token && !localStorage.getItem("user_id")) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        const email = payload.email;

        if (email) {
          localStorage.setItem("user_id", email);
          console.log("✅ user_id stored:", email);
        }
      } catch (err) {
        console.error("❌ Failed to decode token", err);
      }
    }
  }, []);
  const fetchSessions = async () => {
    const token = localStorage.getItem('token');
    // const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/chat/sessions`, {
    const userId = localStorage.getItem('user_id');
    console.log("Fetching sessions for user_id:", userId);
    const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/chat/sessions?user_id=${userId}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (res.ok) setSessions(await res.json());
  };

  const loadSession = async (sid: string) => {
    setIsLoading(true);
    setCurrentSessionId(sid);
    const token = localStorage.getItem('token');
    // const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/chat/history/${sid}`, {
    const userId = localStorage.getItem('user_id');
    console.log("Loading history for user_id:", userId);
    const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/chat/history/${sid}?user_id=${userId}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (res.ok) {
      const history = await res.json();
      setMessages([WELCOME_MESSAGE, ...history]);
    }
    setIsLoading(false);
  };

  const startNewChat = () => {
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
    setMessages([WELCOME_MESSAGE]);
    setCurrentSessionId(crypto.randomUUID());
    setIsLoading(false);
    setConnectionError(null);
    setStatusMessage("Understanding the query....");
    typingQueue.current = "";
    assistantContentRef.current = "";
  };

  // Auto-scroll to bottom of chat history when new messages arrive
  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  // Character-by-character typing effect
  useEffect(() => {
    if (!isLoading && typingQueue.current.length === 0) return;

    const typeCharacter = () => {
      if (typingQueue.current.length > 0) {
        // Faster typing: Variable speed based on queue pressure
        let increment = 1;
        if (typingQueue.current.length > 100) increment = 12;
        else if (typingQueue.current.length > 40) increment = 4;
        else if (typingQueue.current.length > 10) increment = 2;

        const chars = typingQueue.current.slice(0, increment);
        typingQueue.current = typingQueue.current.slice(increment);
        assistantContentRef.current += chars;

        setMessages(prev => {
          const last = prev[prev.length - 1];
          if (last && last.role === "assistant") {
            return [...prev.slice(0, -1), { ...last, content: assistantContentRef.current }];
          }
          return prev;
        });
      }
    };

    // Consistent interval, speed is controlled by character increment above
    const intervalTime = 10;
    const interval = setInterval(typeCharacter, intervalTime);
    return () => clearInterval(interval);
  }, [isLoading]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    if (socketRef.current) {
      socketRef.current.close();
    }

    const userQuestion = input.trim();
    const userMessage: Message = { role: "user", content: userQuestion };
    const updatedMessages = [...messages, userMessage];
    
    setMessages(updatedMessages);
    setInput("");
    setConnectionError(null);
    setStatusMessage("Understanding the query....");
    setIsLoading(true);

    // Robust WebSocket URL construction with automatic CloudShell port detection
    const getWsUrl = () => {
      let apiBase = import.meta.env.VITE_API_BASE_URL || window.location.origin;
      
      // If VITE_API_BASE_URL is a relative path, construct the full URL
      if (!apiBase.startsWith('http')) {
        let origin = window.location.origin.replace(/\/$/, "");
        
        // CloudShell Hack: If we are on port 5173 (frontend), swap to 8080 (backend)
        if (origin.includes('5173-cs-')) {
          origin = origin.replace('5173-cs-', '8000-cs-');
        }
        
        apiBase = `${origin}${apiBase.startsWith('/') ? '' : '/'}${apiBase}`;
      }

      apiBase = apiBase.replace(/\/$/, ""); // Remove trailing slash

      // Ensure we target the backend URL directly if it's explicitly set in .env
      // but we're currently on the frontend port

      // Convert to WebSocket protocol (ws/wss)
      let wsUrl = apiBase.replace(/^http/, "ws");

      // Ensure the path correctly points to the FastAPI endpoint /api/ws/retirement-ai
      // CloudShell URLs for port 8000 usually already include the full proxy path
      const path = wsUrl.endsWith('/api') ? '/ws/retirement-ai' : '/api/ws/retirement-ai';
      return wsUrl + path;
    };

    const wsUrl = getWsUrl();
    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;

    let assistantSources: Source[] = [];
    typingQueue.current = "";
    assistantContentRef.current = "";
    const userId = localStorage.getItem('user_id') || 'anonymous';

    // Add initial empty assistant message to chat
    setMessages(prev => [...prev, { role: "assistant", content: "" }]);
    setIsLoading(true);

    socket.onopen = () => {
      socket.send(JSON.stringify({
        query: userQuestion,
        thread_id: currentSessionId,
        // user_id: localStorage.getItem('user_email') || 'anonymous'
        user_id: userId
      }));
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === "node_start") {
          if (data.node === "rag_agent") {
            setStatusMessage("Fetching information from the documents...");
          } else if (data.node === "synthesizer") {
            setStatusMessage("Thinking...");
          }
        } else if (data.type === "sources") {
          assistantSources = data.data;
          setMessages(prev => {
            const last = prev[prev.length - 1];
            return [...prev.slice(0, -1), { ...last, sources: assistantSources }];
          });
        } else if (data.type === "chunk") {
          // Add incoming chunk to the typing queue instead of direct state update
          typingQueue.current += data.data;
        } else if (data.type === "done") {
          fetchSessions(); // Refresh history list
        } else if (data.type === "error") {
          setMessages(prev => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.role === "assistant") {
              last.content = "I'm sorry, I encountered an error while searching the retirement knowledge base.";
            }
            return next;
          });
          setIsLoading(false);
          socket.close();
        }
      } catch (e) {
        console.error("WebSocket message parse error:", e);
      }
    };

    socket.onerror = (err) => {
      console.error("WebSocket error:", err);
      setConnectionError("Connection failed. This is often due to an invalid URL or a proxy (CloudShell) blocking the request.");
      setIsLoading(false);
    };

    socket.onclose = (event) => {
      setIsLoading(false);
      if (!event.wasClean) {
        setConnectionError(`Socket closed (Code: ${event.code}). Targeted URL: ${wsUrl}. Ensure backend is running on port 8000.`);
      }
    };
  };

  return (
    <div style={styles.pageWrapper}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.title}>Retirement AI</h1>
          <p style={styles.subtitle}>Grounded in plan documents & regulations</p>
        </div>
      </header>

      <div style={styles.layout}>
        <aside 
          style={{...styles.sidebar, width: isSidebarOpen ? '260px' : '72px'}}
          onMouseEnter={() => setIsSidebarOpen(true)}
          onMouseLeave={() => setIsSidebarOpen(false)}
        >
          <button style={styles.newChatBtn} onClick={startNewChat}>
            <Plus size={20} />
            {isSidebarOpen && <span style={{ marginLeft: '8px' }}>New Chat</span>}
          </button>
          {isSidebarOpen && <div style={styles.sessionList}>
            {sessions.map(s => (
              <button 
                key={s.session_id} 
                style={{
                  ...styles.sessionItem, 
                  backgroundColor: currentSessionId === s.session_id ? '#eff6ff' : 'transparent',
                  color: currentSessionId === s.session_id ? '#2563eb' : '#475569',
                  fontWeight: currentSessionId === s.session_id ? 600 : 400
                }}
                onClick={() => loadSession(s.session_id)}
              >
                <MessageSquare size={14} style={{flexShrink: 0}} />
                <span style={styles.sessionTitle}>{s.title}</span>
              </button>
            ))}
          </div>}
        </aside>

        <div style={styles.mainArea}>
          {connectionError && (
            <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '12px', fontSize: '12px', borderBottom: '1px solid #fecaca', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ fontWeight: 'bold' }}>Debug:</div>
              <div>{connectionError}</div>
            </div>
          )}
          <div style={styles.chatScrollArea}>
            <div style={styles.messagesContainer} ref={messagesRef}>
              {messages.map((message, i) => {
                const isLastMessage = i === messages.length - 1;
                const isAssistant = message.role === "assistant";
                return (
                <div key={i} style={isAssistant ? styles.assistantRow : styles.userRow}>
                  <div style={isAssistant ? styles.assistantBubble : styles.userBubble}>
                    {isAssistant && message.content === "" && isLoading && isLastMessage ? (
                      <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
                        <Loader2 size={16} className="spinner" />
                        <span style={{opacity: 0.85, fontSize: '0.95rem'}}>{statusMessage}</span>
                      </div>
                    ) : (
                      <div className="markdown-content" style={{lineHeight: 1.6, wordBreak: 'break-word'}}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {message.content}
                        </ReactMarkdown>
                      </div>
                    )}
                    
                    {message.sources && message.sources.length > 0 && (
                      <div style={styles.sourcesContainer}>
                        <span style={styles.sourceLabel}>Cited Sources</span>
                        <div style={styles.sourceGrid}>
                          {message.sources.map((source, idx) => (
                            <a 
                              key={idx}
                              href={source.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={styles.sourcePill}
                            >
                              {source.title} <ExternalLink size={11} />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </div>

          <div style={styles.inputArea}>
            <div style={styles.inputWrapper}>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), handleSend())}
                placeholder="Ask a question about your retirement plan..."
                style={styles.input}
              />
              <button 
                type="button" 
                onClick={handleSend} 
                disabled={isLoading || !input.trim()}
                onMouseEnter={() => setIsSendHovered(true)}
                onMouseLeave={() => setIsSendHovered(false)}
                style={{
                  ...styles.sendBtn,
                  backgroundColor: isSendHovered && !isLoading && input.trim() ? '#c7c7c7' : 'transparent',
                  opacity: isLoading || !input.trim() ? 0.5 : 1
                }}
              >
                <Send size={18} />
              </button>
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
  sidebar: {
    backgroundColor: '#f8fafc',
    borderRight: '1px solid #e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    padding: '16px',
    gap: '16px',
    flexShrink: 0,
    transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
    height: '100%',
    overflow: 'hidden',
  },
  newChatBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    padding: '12px 14px',
    background: '#ffffff',
    color: '#1e293b',
    border: '1px solid #e2e8f0',
    borderRadius: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    width: '100%',
    boxSizing: 'border-box',
  },
  sessionList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    overflowY: 'auto',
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
  },
  sessionTitle: {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  mainArea: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minHeight: 0,
    position: 'relative',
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
    display: 'flex',
    flexDirection: 'column',
    gap: '18px',
  },
  inputArea: {
    padding: '12px 40px',
    borderTop: '1px solid #e2e8f0',
    background: '#ffffff',
    flexShrink: 0,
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
  },
  input: {
    flex: 1,
    border: 'none',
    padding: '12px 16px',
    fontSize: '15px',
    background: '#e2e2e2',
    color: '#1e293b',
    outline: 'none',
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
  },
  userRow: {
    display: 'flex',
    justifyContent: 'flex-end',
    width: '100%',
  },
  assistantRow: {
    display: 'flex',
    justifyContent: 'flex-start',
    width: '100%',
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
  sourcesContainer: {
    marginTop: '16px',
    paddingTop: '12px',
    borderTop: '1px solid rgba(0, 0, 0, 0.1)',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  sourceLabel: {
    fontSize: '10px',
    fontWeight: 700,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: '0.12em',
  },
  sourceGrid: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
  },
  sourcePill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 14px',
    background: 'rgba(37, 99, 235, 0.1)',
    border: '1px solid rgba(37, 99, 235, 0.2)',
    borderRadius: '99px',
    fontSize: '11px',
    color: '#2563eb',
    textDecoration: 'none',
    transition: 'all 0.2s ease',
  }
};