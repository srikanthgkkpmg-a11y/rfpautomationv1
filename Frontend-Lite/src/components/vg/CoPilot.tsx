import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Button, Icon, TextArea } from "@/components/ui";
import { parseCrmRequest } from "@/lib/crm-parse";
import { CLIENTS } from "@/lib/vanguard-data";
import { useHub } from "./store";
import { CrmCardView } from "./CrmCardView";

const WIDTH_KEY = "vg.copilot.width";
const DEFAULT_WIDTH = 340;
const MIN_WIDTH = 280;
const MAX_WIDTH = 720;
/** Releasing the drag with the panel narrower than this closes it; reopen from the top-bar "AI Co-Pilot" button. */
const COLLAPSE_BELOW = 200;

const clampWidth = (w: number) => Math.round(Math.min(MAX_WIDTH, Math.min(window.innerWidth * 0.6, Math.max(MIN_WIDTH, w))));

export function CoPilot() {
  const { messages, pushMessage, addCard, clientId, setCopilotOpen, cards } = useHub();
  const [text, setText] = useState("");
  const [thinking, setThinking] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => { bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" }); }, [messages.length, thinking]);
  const pending = cards.filter((c) => c.status === "pending").length;
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  useEffect(() => {
    const saved = Number(localStorage.getItem(WIDTH_KEY));
    if (saved) setWidth(clampWidth(saved));
  }, []);

  const startResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startWidth = width;
    let next = startWidth;
    const move = (ev: PointerEvent) => {
      const raw = startWidth + (startX - ev.clientX);
      next = clampWidth(raw);
      setWidth(next);
      document.body.classList.toggle("copilot-collapsing", raw < COLLAPSE_BELOW);
    };
    const up = (ev: PointerEvent) => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      document.body.classList.remove("copilot-resizing", "copilot-collapsing");
      if (startWidth + (startX - ev.clientX) < COLLAPSE_BELOW) {
        setWidth(startWidth);
        setCopilotOpen(false);
        return;
      }
      localStorage.setItem(WIDTH_KEY, String(next));
    };
    document.body.classList.add("copilot-resizing");
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  };

  const resizeByKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 64 : 16;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = clampWidth(width + (e.key === "ArrowLeft" ? step : -step));
    setWidth(next);
    localStorage.setItem(WIDTH_KEY, String(next));
  };

  const send = (value = text) => {
    const v = value.trim();
    if (!v) return;
    pushMessage({ id: `u${Date.now()}`, role: "user", text: v });
    setText("");
    setThinking(true);
    setTimeout(() => {
      const updates = parseCrmRequest(v, clientId);
      const name = CLIENTS.find((c) => c.id === updates[0].clientId)!.name;
      pushMessage({ id: `b${Date.now()}`, role: "bot", text: `Got it. I drafted ${updates.length} Dynamics 365 update${updates.length > 1 ? "s" : ""} for ${name}. Please confirm:` });
      updates.forEach((u, i) => {
        const id = `k${Date.now()}${i}`;
        addCard({ id, clientId: u.clientId, insight: `From your message: “${v}”`, target: u.target, field: u.field, value: u.value, status: "pending" });
        pushMessage({ id: `m-${id}`, role: "bot", cardId: id });
      });
      setThinking(false);
    }, 900);
  };

  return (
    <aside className="copilot" aria-label="Vanguard AI Co-Pilot" style={{ width }}>
      <div
        className="copilot-resize"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize co-pilot. Drag left to expand, drag right to collapse."
        aria-valuemin={MIN_WIDTH}
        aria-valuemax={MAX_WIDTH}
        aria-valuenow={width}
        tabIndex={0}
        title="Drag to resize · drag far right to collapse · double-click to reset"
        onPointerDown={startResize}
        onKeyDown={resizeByKey}
        onDoubleClick={() => { setWidth(DEFAULT_WIDTH); localStorage.removeItem(WIDTH_KEY); }}
      />
      <div className="copilot-head">
        <span className="brand-mark">AI</span>
        <div className="stack" style={{ gap: 0, flex: 1 }}>
          <span className="h-card serif">Vanguard AI Co-Pilot</span>
          <span className="tiny muted">Dynamics 365 Sync · {pending} pending</span>
        </div>
        <Button variant="text" size="small" iconOnly icon={<Icon name="close" />} aria-label="Close co-pilot" onClick={() => setCopilotOpen(false)} />
      </div>
      <div className="copilot-body" ref={bodyRef}>
        {messages.map((m) => m.cardId ? <CrmCardView key={m.id} id={m.cardId} /> : <div key={m.id} className={`bubble ${m.role}`}>{m.text}</div>)}
        {thinking && <div className="bubble bot muted">Analyzing and mapping to CRM fields…</div>}
      </div>
      <div className="copilot-foot">
        <Button variant="text" size="xsmall" label="Try an example: update Apex close date" onClick={() => send("Update Apex's target close date to December 15 and note that Mercer approved the TDF lineup")} />
        <TextArea label="Message Co-Pilot" rows={2} resize="none" value={text} onChange={setText} placeholder="Tell me what changed with a client…" />
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <Button variant="primary" size="xsmall" label="Send" disabled={!text.trim()} onClick={() => send()} />
        </div>
      </div>
    </aside>
  );
}
