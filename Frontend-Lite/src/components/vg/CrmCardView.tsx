import { useState } from "react";
import { Button, Icon, TextField } from "@/components/ui";
import { CLIENTS } from "@/lib/vanguard-data";
import { useHub } from "./store";

export function CrmCardView({ id }: { id: string }) {
  const { cards, syncCard, dismissCard } = useHub();
  const card = cards.find((c) => c.id === id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(card?.value ?? "");
  if (!card) return null;
  const client = CLIENTS.find((c) => c.id === card.clientId)!;
  if (card.status === "dismissed") return <p className="tiny muted">Dismissed: {card.field} for {client.name}</p>;
  return (
    <div className={`card tight d365`}>
      <div className="row between">
        <span className="chip d365">Dynamics 365 verification</span>
        <span className="tiny muted">{client.name}</span>
      </div>
      <p className="small">{card.insight}</p>
      <p className="tiny" style={{ fontFamily: "var(--font-family-mono)" }}>Dynamics 365 › {card.target} › <b>{card.field}</b> = {card.status === "synced" ? card.value : editing ? "…" : card.value}</p>
      {card.status === "synced" ? (
        <span className="chip emerald" role="status"><Icon name="check" /> Synced to Dynamics 365 ✓</span>
      ) : editing ? (
        <div className="stack">
          <TextField label={card.field} value={draft} onChange={setDraft} />
          <div className="row">
            <Button variant="secondary" size="xsmall" label="Save & Sync" onClick={() => { syncCard(card.id, draft); setEditing(false); }} />
            <Button variant="text" size="xsmall" label="Cancel" onClick={() => { setDraft(card.value); setEditing(false); }} />
          </div>
        </div>
      ) : (
        <div className="row">
          <Button variant="secondary" size="xsmall" label="Confirm & Sync to CRM" onClick={() => syncCard(card.id)} />
          <Button variant="tertiary" size="xsmall" label="Edit Value" onClick={() => setEditing(true)} />
          <Button variant="text" size="xsmall" label="Dismiss" onClick={() => dismissCard(card.id)} />
        </div>
      )}
    </div>
  );
}
