import { useState } from "react";
import { Button, Tabs, TextArea } from "@/components/ui";
import { CLIENTS, UPCOMING_MEETINGS } from "@/lib/vanguard-data";
import { useHub } from "./store";
import { InfoTip, ValueNote } from "./Explain";

/** Pulls likely follow-ups out of free-form notes (sentences with action verbs). */
export function extractActions(notes: string) {
  return notes.split(/[\n.]/).map((s) => s.trim()).filter((s) => /\b(will|send|follow|schedule|share|need|wants)\b/i.test(s)).slice(0, 6);
}

export function Meetings() {
  const { toast, setClientId } = useHub();
  const [sel, setSel] = useState(UPCOMING_MEETINGS[0].id);
  const [notes, setNotes] = useState<Record<string, string>>(() => Object.fromEntries(UPCOMING_MEETINGS.map((m) => [m.id, m.notes])));
  const [actions, setActions] = useState<Record<string, string[]>>({});
  const [synced, setSynced] = useState<Record<string, boolean>>({});
  const m = UPCOMING_MEETINGS.find((x) => x.id === sel)!;
  const client = CLIENTS.find((c) => c.id === m.clientId)!;
  const list = actions[m.id];

  return (
    <>
      <div className="stack"><h1 className="h-display">Meetings</h1><span className="small muted">Your upcoming client meetings with an AI prep brief, live notes and one-click follow-ups.</span></div>
      <ValueNote title="Walk in prepared">Each meeting gets an automatic brief with goals, attendees and talking points, replacing an hour of digging through CRM and email.</ValueNote>
      <div className="card">
        <Tabs tabs={UPCOMING_MEETINGS.map((x) => ({ key: x.id, label: x.when }))} activeKey={m.id} onChange={setSel} />
        <div className="row between">
          <div className="stack" style={{ gap: "var(--spacing-size-1)" }}><h2 className="h-section">{m.title}</h2><span className="small muted">{client.name} · {client.consultant} · AUM ${(client.aum / 1000).toFixed(2)}B</span></div>
          <Button variant="secondary" size="small" label="Open Client 360°" onClick={() => setClientId(client.id)} />
        </div>
        <div className="grid-2">
          <div className="stack">
            <div className="card tight d365"><span className="tiny strong">OBJECTIVE</span><span className="small">{m.objective}</span></div>
            <h3 className="h-card">Prep brief<InfoTip what="Talking points generated for this meeting." calc="Pulled from the client's latest CRM notes, risk signals and consultant activity in the last 30 days." /></h3>
            {m.brief.map((b) => <div className="signal" key={b}><span className="dot" style={{ background: "var(--vg-crimson)" }} /><span className="small">{b}</span></div>)}
            <h3 className="h-card">Who's in the room</h3>
            {m.attendees.map((a) => <div className="row between" key={a.name}><span className="small"><span className="strong">{a.name}</span> · {a.role}</span><span className="chip neutral">{a.stance}</span></div>)}
          </div>
          <div className="stack">
            <ValueNote title="Notes become actions">Type notes as you talk; AI pulls out the follow-ups and logs them to Dynamics 365, so nothing promised in a meeting gets lost.</ValueNote>
            <TextArea label="Meeting notes" value={notes[m.id]} onChange={(v: string) => setNotes((n) => ({ ...n, [m.id]: v }))} rows={6} placeholder="Type notes during the meeting…" />
            <div className="row">
              <Button variant="secondary" size="small" label="Extract action items" onClick={() => setActions((a) => ({ ...a, [m.id]: extractActions(notes[m.id] ?? "") }))} />
              <Button variant="primary" size="small" label={synced[m.id] ? "Synced to Dynamics 365" : "Sync to Dynamics 365"} disabled={!list?.length || synced[m.id]} onClick={() => { setSynced((s) => ({ ...s, [m.id]: true })); toast({ variant: "success", title: "Meeting logged in Dynamics 365", subtitle: `${list!.length} follow-up tasks created` }); }} />
            </div>
            {list && (list.length ? list.map((a) => <div className="row" key={a}><span className="chip emerald">Task</span><span className="small">{a}</span></div>) : <span className="small muted">No follow-ups found yet — add notes with who will do what.</span>)}
          </div>
        </div>
      </div>
    </>
  );
}
