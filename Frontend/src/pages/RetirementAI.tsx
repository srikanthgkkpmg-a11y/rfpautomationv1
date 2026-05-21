import React, { useState, useRef, useEffect } from 'react';
import { Send, ExternalLink, Loader2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

interface Source {
  title: string;
  uri: string;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
}

export const RetirementAI: React.FC = () => {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom of chat history when new messages arrive
  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userQuestion = input.trim();
    setMessages((prev) => [...prev, { role: "user", content: userQuestion }]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/rag/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: userQuestion }),
      });

      if (!response.ok) throw new Error("Knowledge base request failed");

      const data = await response.json();

      setMessages((prev) => [...prev, {
        role: "assistant",
        content: data.answer,
        sources: data.sources
      }]);
    } catch (error) {
      console.error("RetirementAI Error:", error);
      setMessages((prev) => [...prev, {
        role: "assistant",
        content: "I'm sorry, I encountered an error while searching the retirement knowledge base. Please try again later."
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="ai-page-shell">
      <div className="chat-container">
        <header className="chat-header">
          <div>
            <h1>Retirement AI</h1>
            <p className="subtitle">Grounded in plan documents & regulations</p>
          </div>
        </header>

        <section className="chat-panel">
          <div ref={messagesRef} className="messages">
            {messages.length === 0 && (
              <div className="message-row assistant">
                <div className="message-bubble">
                  <span>Welcome to Retirement AI. Ask me anything about your plan, documents, or employer matching rules.</span>
                </div>
              </div>
            )}
            {messages.map((message, i) => (
              <div
                key={i}
                className={`message-row ${message.role === "assistant" ? "assistant" : "user"}`}
              >
                <div className="message-bubble">
                  <div className="markdown-content">
                    <ReactMarkdown>
                      {message.content}
                    </ReactMarkdown>
                  </div>

                  {message.sources && message.sources.length > 0 && (
                    <div className="sources-container">
                      <span className="source-label">Cited Sources</span>
                      <div className="source-grid">
                        {message.sources.map((source, idx) => (
                          <a 
                            key={idx}
                            href={source.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="source-pill"
                          >
                            {source.title} <ExternalLink size={11} />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="message-row assistant">
                <div className="message-bubble">
                  <div className="loading-row">
                    <Loader2 size={16} className="spinner" />
                    <span className="loading-text">Analyzing documents...</span>
                  </div>
                </div>
              </div>
            )}</div>

          <div className="chat-input-row">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), handleSend())}
              placeholder="Ask a question about your retirement plan..."
            />
            <button type="button" onClick={handleSend} disabled={isLoading || !input.trim()}>
              <Send size={18} />
            </button>
          </div>
        </section>
      </div>

      <style>{`
        .ai-page-shell {
          display: flex;
          flex-direction: column;
          height: calc(100vh - 130px);
          background: #ffffff;
          color: #111827;
          font-family: Inter, system-ui, sans-serif;
          overflow-y: auto;
          box-sizing: border-box;
        }

        .chat-container {
          display: flex;
          flex-direction: column;
          width: 100%;
          max-width: 940px;
          margin: 0 auto;
          padding: 20px;
          min-height: 0;
          flex-grow: 1;
          gap: 18px;
        }

        .chat-header {
          display: flex;
          justify-content: space-between;
          gap: 20px;
          align-items: flex-start;
        }

        .chat-header h1 {
          margin: 0;
          font-size: clamp(2rem, 2.5vw, 2.4rem);
          letter-spacing: -0.03em;
          color: #111827;
        }

        .subtitle {
          margin: 4px 0 0;
          color: #111827;
          line-height: 1.5;
          font-size: 0.95rem;
        }

        .info-card {
          background: #ffffff;
          border-radius: 28px;
          padding: 24px 28px;
          margin-bottom: 8px;
          border: 1px solid rgba(0,0,0,0.02);
        }

        .info-title {
          margin: 0 0 10px;
          font-size: 1.05rem;
          font-weight: 700;
          color: #0f172a;
        }

        .info-body {
          margin: 0;
          line-height: 1.6;
          color: #475569;
          font-size: 0.95rem;
        }

        .documents {
          margin-top: 18px;
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
        }

        .doc-link {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 8px 14px;
          background: #f1f5f9;
          border-radius: 12px;
          color: #334155;
          text-decoration: none;
          font-size: 0.85rem;
          border: 1px solid #e2e8f0;
          transition: all 0.2s;
        }

        .doc-link:hover {
          background: #e2e8f0;
          border-color: #cbd5e1;
        }

        .chat-panel {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          box-shadow: 0 12px 40px rgba(15, 23, 42, 0.08);
          border-radius: 24px;
          display: flex;
          flex-direction: column;
          gap: 0;
          flex-grow: 1;
          min-height: 0;
        }

        .messages {
          display: flex;
          flex-direction: column;
          gap: 18px;
          flex-grow: 1;
          padding: 20px;
          scroll-behavior: smooth;
          min-height: 0;
        }

        .sources-container {
          margin-top: 16px;
          padding-top: 12px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .source-label {
          font-size: 10px;
          font-weight: 700;
          color: rgba(255, 255, 255, 0.4);
          text-transform: uppercase;
          letter-spacing: 0.12em;
        }

        .source-grid {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .source-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 14px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 99px;
          font-size: 11px;
          color: #ffffff !important;
          text-decoration: none;
          transition: all 0.2s ease;
        }

        .source-pill:hover {
          background: rgba(255, 255, 255, 0.2);
          border-color: rgba(255, 255, 255, 0.4);
          transform: translateY(-1.5px);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        }

        .message-row {
          display: flex;
        }

        .message-row.assistant {
          justify-content: flex-start;
        }

        .message-row.user {
          justify-content: flex-end;
        }

        .message-bubble {
          max-width: 80%;
          padding: 16px 22px;
          border-radius: 24px;
          font-size: 1rem;
          letter-spacing: 0.01em;
          color: #ffffff;
          background: #2563eb;
        }

        .message-row.assistant .message-bubble {
          background: #1e40af;
          border-bottom-left-radius: 6px;
        }

        .message-row.user .message-bubble {
          background: #3b82f6;
          border-bottom-right-radius: 6px;
        }

        .message-bubble,
        .message-bubble * {
          color: #ffffff !important;
        }

        .markdown-content {
          line-height: 1.65;
        }

        .markdown-content p:not(:last-child) {
          margin-bottom: 0.95rem;
        }

        .markdown-content strong {
          color: #ffffff;
          font-weight: 700;
        }

        .markdown-content ul,
        .markdown-content ol {
          margin: 0.75rem 0;
          padding-left: 1.25rem;
        }

        .markdown-content li {
          margin-bottom: 0.4rem;
        }

        .loading-row {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          color: #ffffff;
        }

        .loading-text {
          opacity: 0.85;
          font-size: 0.95rem;
        }

        .spinner {
          animation: spin 1s linear infinite;
          color: #ffffff;
        }

        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }

        .chat-input-row {
          position: relative;
          padding: 16px 20px;
          background: #ffffff;
          border-top: 1px solid #e2e8f0;
          border-bottom-left-radius: 24px;
          border-bottom-right-radius: 24px;
          flex-shrink: 0;
        }

        .chat-input-row input {
          width: 100%;
          border: 1px solid #d1d5db;
          border-radius: 24px;
          padding: 18px 72px 18px 20px;
          font-size: 1rem;
          background: #ffffff;
          color: #111827;
          outline: none;
        }

        .chat-input-row input:focus {
          background: #ffffff;
          border-color: #2563eb;
        }

        .chat-input-row input::placeholder {
          color: #6b7280;
        }

        .chat-input-row button {
          position: absolute;
          right: 32px;
          top: 50%;
          transform: translateY(-50%);
          border: none;
          border-radius: 50%;
          width: 52px;
          height: 52px;
          display: grid;
          place-items: center;
          background: #3b82f6;
          color: #ffffff;
          cursor: pointer;
        }

        .chat-input-row button:hover:not(:disabled) {
          background: #2563eb;
        }

        .chat-input-row button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  );
};