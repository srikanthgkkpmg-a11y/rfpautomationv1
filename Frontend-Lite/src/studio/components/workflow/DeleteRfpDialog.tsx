import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/studio/components/ui/dialog";
import { Button } from "@/studio/components/ui/button";
import { Input } from "@/studio/components/ui/input";
import { AlertTriangle } from "lucide-react";
import { deleteRfp } from "@/studio/lib/api";

export function DeleteRfpDialog({
  rfp,
  onClose,
  onDeleted,
}: {
  rfp: { id: string; name: string } | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Reset input every time the dialog opens for a new RFP
  useEffect(() => {
    if (rfp) {
      setTyped("");
      setError("");
    }
  }, [rfp?.id]);

  const confirmed = typed.trim() === rfp?.name?.trim();

  async function handleDelete() {
    if (!rfp || !confirmed) return;
    setLoading(true);
    setError("");
    try {
      await deleteRfp(rfp.id);
      onDeleted();
      onClose();
    } catch {
      setError("Failed to delete. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={!!rfp} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="h-9 w-9 rounded-full bg-destructive/10 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="h-4.5 w-4.5 text-destructive" />
            </div>
            <DialogTitle className="text-base">Delete this RFP?</DialogTitle>
          </div>
          <DialogDescription className="text-sm leading-relaxed">
            This action <strong className="text-foreground">cannot be undone</strong>. The RFP, all agent
            outputs, and the full audit trail will be permanently deleted.
          </DialogDescription>
        </DialogHeader>

        <div className="py-2 space-y-3">
          <div className="rounded-sm border border-destructive/30 bg-destructive/5 px-3 py-2.5">
            <p className="text-xs text-muted-foreground">
              You are about to delete <span className="font-semibold text-foreground">{rfp?.name}</span>
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">
              To confirm, type <span className="font-mono font-semibold text-foreground">{rfp?.name}</span> below
            </label>
            <Input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && confirmed && handleDelete()}
              placeholder={rfp?.name}
              className="font-mono text-sm"
              autoFocus
            />
          </div>

          {error && (
            <p className="text-xs text-destructive">{error}</p>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleDelete}
            disabled={!confirmed || loading}
          >
            {loading ? "Deleting…" : "Delete this RFP"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
