import { Button, Icon } from "@/components/ui";
import type { ClientId } from "@/lib/vanguard-data";
import { useHub } from "./store";

export function NbaList({ clientId }: { clientId?: ClientId }) {
  const { nbas, completeNba, toast } = useHub();
  const list = nbas.filter((n) => !clientId || n.clientId === clientId);
  if (!list.length) return <p className="small muted">No open actions for this client.</p>;
  return (
    <div className="grid-2">
      {list.map((n) => (
        <div key={n.id} className={`card tight ${n.done ? "done" : ""}`}>
          <div className="row between">
            <span className={`chip ${n.priority === "High" ? "red" : n.priority === "Medium" ? "amber" : "neutral"}`}>{n.priority} priority</span>
            <span className="chip neutral">Due {n.due}</span>
          </div>
          <div className="stack" style={{ gap: "var(--spacing-size-1)" }}><span className="tiny strong muted">RECOMMENDED ACTION</span><span className="body strong">{n.action}</span></div>
          <div className="stack" style={{ gap: "var(--spacing-size-1)" }}><span className="tiny strong muted">TARGET OUTCOME</span><span className="small">{n.outcome}</span></div>
          {n.done ? <span className="chip emerald" style={{ alignSelf: "flex-start" }}><Icon name="check" /> Completed</span> : (
            <div className="row">
              <Button variant="secondary" size="xsmall" label="Mark Complete" onClick={() => completeNba(n.id)} />
              <Button variant="text" size="xsmall" label="Launch Action" onClick={() => toast({ variant: "primary", title: "Action launched", subtitle: "Draft opened in Outlook & logged to Dynamics 365" })} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
