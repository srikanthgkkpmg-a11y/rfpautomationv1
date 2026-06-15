import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Send, ExternalLink, Loader2, Plus, MessageSquare, Trash2, Edit } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useAuth } from '../features/auth/AuthContext';

interface Source {
  title: string;
  uri: string;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  simulation?: any;
  history?: any[];
}

interface ChatSession {
  id: string;
  title: string;
  isDeleted?: boolean;
}

const SESSION_STORAGE_KEY_PREFIX = "retirement_ai_session_";

const WELCOME_MESSAGE: Message = {
  role: "assistant",
  content: "Welcome to Retirement AI. Ask me anything about your plan, documents, or employer matching rules."
};

const MAIN_SESSION_KEY = "main_retirement_ai_session_id";
const MAIN_SESSION_EXPIRATION_KEY = "main_retirement_ai_session_expiration";
const THREAD_LIST_KEY_PREFIX = "retirement_ai_thread_list_";
const LAST_ACTIVE_THREAD_KEY_PREFIX = "last_active_thread_";

const generateUUID = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15); // Fallback for non-secure contexts
};

// --- HELPERS MOVED ABOVE COMPONENT TO AVOID REFERENCE ERRORS ---

// Helper to load session history from sessionStorage
const loadSessionHistoryFromLocal = (threadId: string): Message[] => {
  if (!threadId) return [];
  try {
    const stored = sessionStorage.getItem(SESSION_STORAGE_KEY_PREFIX + threadId);
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    console.error("Failed to load session history from sessionStorage:", error);
    return [];
  }
};

// Helper to save current thread history to sessionStorage
const saveSessionHistoryToLocal = (threadId: string, msgs: Message[]) => {
  if (!threadId) return;
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY_PREFIX + threadId, JSON.stringify(msgs));
  } catch (error) {
    console.error("Failed to save session history to sessionStorage:", error);
  }
};

// Helper to manage thread list in localStorage
const getThreadList = (currentUserId: string | null): ChatSession[] => {
  if (!currentUserId) return [];
  try {
    const stored = localStorage.getItem(THREAD_LIST_KEY_PREFIX + currentUserId);
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    console.error("Failed to load thread list:", error);
    return [];
  }
};

const saveThreadList = (currentUserId: string | null, threads: { id: string; title: string }[]) => {
  if (!currentUserId) return;
  try {
    localStorage.setItem(THREAD_LIST_KEY_PREFIX + currentUserId, JSON.stringify(threads));
  } catch (error) {
    console.error("Failed to save thread list to localStorage:", error);
  }
};

const generateAndStoreMainSessionId = (currentUserId: string): string => {
  const storedSessionId = localStorage.getItem(MAIN_SESSION_KEY);
  const storedExpiration = localStorage.getItem(MAIN_SESSION_EXPIRATION_KEY);
  const now = Date.now();

  if (storedSessionId && storedExpiration && parseInt(storedExpiration, 10) > now) {
    return storedSessionId;
  } else {
    const newSessionId = generateUUID();
    const expirationTime = now + 30 * 24 * 60 * 60 * 1000; // 30 days
    localStorage.setItem(MAIN_SESSION_KEY, newSessionId);
    localStorage.setItem(MAIN_SESSION_EXPIRATION_KEY, expirationTime.toString());
    // Clear old thread list if main session expired
    localStorage.removeItem(THREAD_LIST_KEY_PREFIX + currentUserId);
    return newSessionId;
  }
};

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
    width: '100%',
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
    position: 'relative',
    zIndex: 10,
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

export const RetirementAI: React.FC = () => {
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [mainSessionId, setMainSessionId] = useState<string | null>(null);
  const [currentSessionId, setCurrentSessionId] = useState<string>(""); // This will be the current thread ID
  const [statusMessage, setStatusMessage] = useState("Understanding the query....");
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isSendHovered, setIsSendHovered] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingSessionTitle, setEditingSessionTitle] = useState<string>("");
  const messagesRef = useRef<HTMLDivElement>(null);
  const typingQueue = useRef<string>("");
  const assistantContentRef = useRef<string>("");
  const [messages, setMessages] = useState<Message[]>(() => {
    return [WELCOME_MESSAGE];
  });

  const { state: authState } = useAuth();
  const user = authState.user;

  // Initialize userId, mainSessionId, and initial thread on mount
  useEffect(() => {
    if (authState.loading) return;

    if (user?.userId) {
      const email = user.email;
      const uuid = user.userId;
      setUserId(uuid);
      
      const newMainSessionId = user.mainSessionId || generateAndStoreMainSessionId(email);
      setMainSessionId(newMainSessionId);

      const storedThreads = getThreadList(email);
      if (storedThreads.length > 0) {
        setSessions(storedThreads);
        const lastActiveThreadId = localStorage.getItem(`${LAST_ACTIVE_THREAD_KEY_PREFIX}${email}_${newMainSessionId}`);
        const initialThreadId = lastActiveThreadId || storedThreads[0].id;
        setCurrentSessionId(initialThreadId);
        const localHistory = loadSessionHistoryFromLocal(initialThreadId);
        setMessages(localHistory.length > 0 ? localHistory : [WELCOME_MESSAGE]);
      } else {
        const newThreadId = generateUUID();
        setCurrentSessionId(newThreadId);
        setMessages([WELCOME_MESSAGE]);
        const newThread = { id: newThreadId, title: "New Chat" };
        setSessions([newThread]);
        saveThreadList(email, [newThread]);
        localStorage.setItem(`${LAST_ACTIVE_THREAD_KEY_PREFIX}${email}_${newMainSessionId}`, newThreadId);
      }
      // Fetch sessions from backend after initial local setup
      fetchSessions();
    }
  }, [user, authState.loading]);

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

  const fetchSessions = useCallback(async () => {
    if (!userId || !mainSessionId || !authState.token) return;
    try {
      const res = await fetch(getHttpUrl(`/api/chat/sessions?main_session_id=${mainSessionId}&feature=retirement`), {
        headers: { 'Authorization': `Bearer ${authState.token}` }
      });
      
      if (res.ok) {
        const backendSessions = await res.json();
        if (!Array.isArray(backendSessions)) return;

        // Merge with local threads, prioritizing backend if titles differ
        const localThreads = getThreadList(userId);
        const mergedSessions = backendSessions.map((bs: any) => {
          // Use the id property consistently
          const sessionId = bs.id || bs.session_id; // Prefer 'id' if available, fallback to 'session_id'
          const local = localThreads.find(lt => lt.id === sessionId); // Find local version
          return { id: sessionId, title: bs.title || local?.title || "Untitled Chat" }; // Prioritize backend title
        });
        setSessions(mergedSessions);
        saveThreadList(userId, mergedSessions); // Update local storage with merged list
      } else {
        console.error("Failed to fetch sessions from backend:", res.status, res.statusText);
        setConnectionError(`Failed to load chat sessions: ${res.status} ${res.statusText}`);
      }
    } catch (error: any) {
      console.error("Network error or unexpected response when fetching sessions:", error);
      setConnectionError(`Network error or unexpected response when fetching sessions: ${error.message}`);
    }
  }, [userId, mainSessionId]);

  const loadSession = async (threadId: string) => {
    if (!userId || !mainSessionId) return;
    setIsLoading(true);
    setCurrentSessionId(threadId);

    // First try to load from sessionStorage
    const storedMessages = loadSessionHistoryFromLocal(threadId);
    if (storedMessages.length > 0) {
      setMessages(storedMessages);
      setIsLoading(false);
      return;
    }

    // If not in sessionStorage, fetch from API
    try {
      const token = authState.token;
      const res = await fetch(getHttpUrl(`/api/chat/history/${threadId}?main_session_id=${mainSessionId}&feature=retirement`), {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) {
        console.error("Failed to load session history from API:", res.status, res.statusText);
        setConnectionError(`Failed to load chat history: ${res.status} ${res.statusText}`);
        setMessages([WELCOME_MESSAGE]); // Fallback to welcome message
        return;
      }
      const history = await res.json();
      const fullHistory = [WELCOME_MESSAGE, ...history];
      setMessages(fullHistory);
      saveSessionHistoryToLocal(threadId, fullHistory); // Save to local storage after fetching
    } catch (error: any) {
      console.error("Network error or unexpected response when loading session history:", error);
      setConnectionError(`Network error or unexpected response when loading session history: ${error.message}`);
      setMessages([WELCOME_MESSAGE]); // Fallback to welcome message
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteSession = async (e: React.MouseEvent, threadId: string) => {
    e.stopPropagation();
    if (!userId || !mainSessionId || !authState.token) return;
    if (isLoading) return;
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
        startNewChat(true);
      }
    }
  };

  const socketRef = useRef<WebSocket | null>(null); // Moved here to be accessible by startNewChat

  const startNewChat = (skipSave = false) => {
    if (!userId || !mainSessionId) {
      console.warn("Cannot start new chat: user not logged in or main session not established.");
      return;
    }
    // No immediate push to backend. sessionStorage handles local persistence.

    if (socketRef.current) {
      // Close any active WebSocket connection
      // The current session history will be saved on beforeunload if the user navigates away
      socketRef.current.close();
      socketRef.current = null;
    }
    setMessages([WELCOME_MESSAGE]);
    const newThreadId = generateUUID();
    setCurrentSessionId(newThreadId);
    setIsLoading(false);
    setConnectionError(null);
    setStatusMessage("Understanding the query....");
    typingQueue.current = "";
    assistantContentRef.current = ""; // Clear assistant content for new chat

    // Add new thread to local list and save
    const newThread = { id: newThreadId, title: "New Chat" };
    setSessions(prev => {
      const updated = [newThread, ...prev]; // Prepend new chat to top
      saveThreadList(userId, updated);
      return updated;
    });
    localStorage.setItem(`${LAST_ACTIVE_THREAD_KEY_PREFIX}${userId}_${mainSessionId}`, newThreadId);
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

  // Auto-scroll to bottom of chat history when new messages arrive
  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [messages]); // Removed isLoading from deps, as it can cause unnecessary scrolls

  // Effect to save current thread messages to sessionStorage and update last active thread
  useEffect(() => {
    if (currentSessionId && messages.length > 0) {
      saveSessionHistoryToLocal(currentSessionId, messages);
      if (userId && mainSessionId) {
         localStorage.setItem(`${LAST_ACTIVE_THREAD_KEY_PREFIX}${userId}_${mainSessionId}`, currentSessionId);
      }
    }
  }, [messages, currentSessionId, userId, mainSessionId]);

  // Function to save current thread history to backend
  const saveSessionHistoryToBackend = async (threadId: string, currentUserId: string, currentMainSessionId: string, msgs: Message[], isDeleted = false) => {
    if (msgs.length > 1 && authState.token) { 
      const messagesToSave = msgs.filter(msg => msg !== WELCOME_MESSAGE);
      // Determine a title for the session from the first user message
      const firstUserMessage = messagesToSave.find(msg => msg.role === "user");
      const firstLine = firstUserMessage ? firstUserMessage.content.split('\n')[0].trim() : "New Chat";
      const title = firstLine.length > 50 ? firstLine.substring(0, 50) + "..." : firstLine;

      const payload = JSON.stringify({
        thread_id: threadId,
        user_id: currentUserId,
        main_session_id: currentMainSessionId, // Pass main session ID
        title: title,
        feature: "retirement",
        is_deleted: isDeleted,
        messages: messagesToSave
      });

      // Use navigator.sendBeacon for best-effort send on unload, or fetch for explicit save
      try {
        // For explicit save, use fetch
        await fetch(getHttpUrl('/api/chat/save-session'), {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${authState.token}`,
            'Content-Type': 'application/json'
          },
          body: payload
        });
        // Update the title in the local sessions list after successful save
        setSessions(prev => {
          const updated = prev.map(s => s.id === threadId ? { ...s, title: title } : s);
          saveThreadList(currentUserId, updated);
          return updated;
        });
      } catch (error) {
        console.error("Failed to save session history to backend:", error);
      }
    }
  };

  // Effect to handle saving session history to backend on page unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (userId && mainSessionId) {
        const localThreads = getThreadList(userId);
        localThreads.forEach(thread => {
          const msgs = loadSessionHistoryFromLocal(thread.id);
          if (msgs.length > 1) {
            const messagesToSave = msgs.filter(msg => msg !== WELCOME_MESSAGE);
            const firstUserMessage = messagesToSave.find(msg => msg.role === "user");
            const firstLine = firstUserMessage ? firstUserMessage.content.split('\n')[0].trim() : "New Chat";
            const title = firstLine.length > 50 ? firstLine.substring(0, 50) + "..." : firstLine;

            const payload = JSON.stringify({
              thread_id: thread.id,
              user_id: userId,
              main_session_id: mainSessionId,
              title: title,
              is_deleted: !!thread.isDeleted,
              messages: messagesToSave
            });
            const blob = new Blob([payload], { type: 'application/json' });
            navigator.sendBeacon(getHttpUrl('/api/chat/save-session'), blob);
          }
        });
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [currentSessionId, messages]);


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

    if (!userId || !mainSessionId) {
      setConnectionError("User session not initialized. Please try logging in again.");
      return;
    }

    // Close any existing WebSocket connection before starting a new one
    if (socketRef.current) {
      socketRef.current.close();
    }

    const userQuestion = input.trim();
    // Add user message to local state immediately
    const userMessage: Message = { role: "user", content: userQuestion };
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    
    // If this is the first interaction in a "New Chat", update the sidebar title immediately
    if (messages.length === 1 && messages[0] === WELCOME_MESSAGE) {
      const firstLine = userQuestion.split('\n')[0].trim();
      const newTitle = firstLine.length > 50 ? firstLine.substring(0, 50) + "..." : firstLine;
      setSessions(prev => {
        const updated = prev.map(s => s.id === currentSessionId ? { ...s, title: newTitle } : s);
        if (userId) saveThreadList(userId, updated);
        return updated;
      });
      saveSessionHistoryToBackend(currentSessionId, userId, mainSessionId, updatedMessages);
    }

    setInput("");
    setConnectionError(null);
    setStatusMessage("Understanding the query....");
    setIsLoading(true);

    const getWsUrl = () => getHttpUrl('/api/ws/retirement-ai').replace(/^http/, "ws");

    try {
      const wsUrl = getWsUrl();
      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      // Reset typing queue and assistant content for the new response
      let assistantSources: Source[] = [];
      typingQueue.current = "";
      assistantContentRef.current = "";

      // Use functional updates to keep track of state within the WebSocket closure
      setMessages((prev: Message[]) => {
        const next: Message[] = [...prev, { role: "assistant", content: "" }];
        // We can't save here yet as content is empty, but we've established the list
        return next;
      });

      socket.onopen = () => {
        socket.send(JSON.stringify({ 
          query: userQuestion,
          thread_id: currentSessionId, // This is the sub-session ID
          user_id: userId,
          main_session_id: mainSessionId // Pass the main session ID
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
            assistantSources = data.data || [];
            setMessages(prev => {
              const last = prev[prev.length - 1];
              return [...prev.slice(0, -1), { ...last, sources: assistantSources }];
            });
          } else if (data.type === "chunk") {
            typingQueue.current += data.data;
          } else if (data.type === "done") {
            // Use functional update to get the absolute latest state for saving
            setMessages(finalMsgs => {
                saveSessionHistoryToBackend(currentSessionId, userId, mainSessionId, finalMsgs);
                return finalMsgs;
            });
            socket.close();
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
            fetchSessions();
          }
        } catch (e: any) {
          console.error("WebSocket message parse error:", e);
        }
      };

      socket.onerror = (err) => {
        console.error("WebSocket error:", err);
        setConnectionError("Connection failed. Targeted URL: " + wsUrl);
        setIsLoading(false);
      };

      socket.onclose = (event) => {
        setIsLoading(false);
        if (!event.wasClean) {
          setConnectionError(`Socket closed (Code: ${event.code}). Ensure backend is running.`);
          fetchSessions();
        }
      };
    } catch (e: any) {
      console.error("Failed to initialize WebSocket:", e);
      setConnectionError("Failed to initialize connection: " + e.message);
      setIsLoading(false);
    }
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
          <button style={styles.newChatBtn} onClick={() => startNewChat()}>
            <Plus size={20} />
            {isSidebarOpen && <span style={{ marginLeft: '8px' }}>New Chat</span>}
          </button>
          {isSidebarOpen && <div style={styles.sessionList}>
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
                  if (editingSessionId !== s.id) { // Prevent loading if currently editing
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
                          e.currentTarget.blur(); // Trigger onBlur to save
                        } else if (e.key === 'Escape') {
                          setEditingSessionId(null); // Cancel editing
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
                {isSidebarOpen && editingSessionId !== s.id && ( // Only show edit icon if not currently editing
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
                              // href={source.uri}
                              href={convertGcsToHttp(source.uri)}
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

const convertGcsToHttp = (uri: string) => {
  if (uri.startsWith("gs://")) {
    const parts = uri.replace("gs://", "").split("/");
    const bucket = parts.shift();
    const path = parts.join("/");
    return `https://storage.googleapis.com/${bucket}/${path}`;
  }
  return uri;
};