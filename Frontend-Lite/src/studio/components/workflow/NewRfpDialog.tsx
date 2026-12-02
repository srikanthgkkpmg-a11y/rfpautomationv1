import { useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/studio/components/ui/dialog";
import { Button } from "@/studio/components/ui/button";
import { Input } from "@/studio/components/ui/input";
import { Textarea } from "@/studio/components/ui/textarea";
import { makeApiUrl } from "@/studio/lib/api";
import { Loader2, Paperclip, X } from "lucide-react";
 
interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  existingNames?: string[];
}

function normalizeRfpName(value: string): string {
  return value.trim().toLowerCase();
}

function isDuplicateRfpName(name: string, existingNames: string[]): boolean {
  const normalized = normalizeRfpName(name);
  if (!normalized) return false;
  return existingNames.some((existing) => normalizeRfpName(existing) === normalized);
}
 
type InputMode = "paste" | "upload";
type Stage = "idle" | "extracting" | "done" | "error";
 
export function NewRfpDialog({ open, onClose, onCreated, existingNames = [] }: Props) {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
 
  const [name, setName] = useState("");
  const [mode, setMode] = useState<InputMode>("upload");
  const [documentText, setDocumentText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [errorMsg, setErrorMsg] = useState("");
 
  function reset() {
    setName("");
    setMode("paste");
    setDocumentText("");
    setFile(null);
    setStage("idle");
    setErrorMsg("");
  }
 
  function handleClose() {
    reset();
    onClose();
  }
 
 
  const trimmedName = name.trim();
  // Only while the reviewer can still act on it. Creating an RFP refreshes
  // existingNames before this dialog closes, so a live check would flag the
  // name against the row it just created.
  const nameConflict =
    (stage === "idle" || stage === "error") && isDuplicateRfpName(name, existingNames);

  const canSubmit =
    trimmedName.length > 0 &&
    !nameConflict &&
    (mode === "paste"
      ? documentText.trim().length > 0
      : file !== null) &&
    stage !== "extracting" &&
    stage !== "done";
 
 
 
  async function handleCreate() {
    if (!trimmedName) {
      setStage("error");
      setErrorMsg("RFP Name is required.");
      return;
    }

    if (nameConflict) {
      setStage("error");
      setErrorMsg(`An RFP named "${trimmedName}" already exists. Choose a different name.`);
      return;
    }

    if (!canSubmit) return;
 
    setStage("extracting");
    setErrorMsg("");
    try {
      const fd = new FormData();
      fd.append("name", trimmedName);
      if (mode === "paste") {
        fd.append("text", documentText);
      } else if (file) {
        fd.append("file", file);
      }
 
      const res = await fetch(makeApiUrl("/api/rfps"), { method: "POST", body: fd });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const detail = (body as { detail?: unknown }).detail;
        const message =
          typeof detail === "string"
            ? detail
            : Array.isArray(detail)
              ? detail.map((item) => (typeof item === "object" && item && "msg" in item ? String((item as { msg: unknown }).msg) : String(item))).join("; ")
              : `HTTP ${res.status}`;
        throw new Error(message);
      }
      const row = await res.json();
      setStage("done");
      onCreated();
      setTimeout(() => {
        handleClose();
        navigate({ to: "/studio/rfp/$id", params: { id: row.id } });
      }, 1100);
    } catch (err: unknown) {
      setStage("error");
      setErrorMsg(err instanceof Error ? err.message : "RFP creation failed");
    }
  }
 
  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">New RFP</DialogTitle>
        </DialogHeader>
 
        <div
          className={`space-y-3 mt-1 transition-all duration-500 ease-out ${
            stage === "extracting" ? "opacity-40 scale-[0.99] pointer-events-none blur-[0.3px]" : "opacity-100 scale-100"
          }`}
        >
          {/* Input mode toggle */}
          <div className="flex rounded-sm border border-border overflow-hidden text-xs">
            {(["upload", "paste"] as InputMode[]).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setStage("idle"); setErrorMsg(""); }}
                disabled={stage === "extracting"}
                className={`flex-1 py-1.5 transition-colors ${
                  mode === m
                    ? "bg-primary text-primary-foreground font-medium"
                    : "text-muted-foreground hover:bg-secondary"
                }`}
              >
                {m === "paste" ? "Paste Text" : "Upload File"}
              </button>
            ))}
          </div>
 
          {/* RFP Name */}
         
          <div className="space-y-1">
            <label className="text-sm font-medium">
              RFP Name <span className="text-destructive">*</span>
            </label>
 
            <Input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (stage === "error") {
                  setStage("idle");
                  setErrorMsg("");
                }
              }}
              placeholder="Enter RFP Name"
              disabled={stage === "extracting"}
              className={nameConflict ? "border-destructive focus-visible:ring-destructive" : undefined}
            />
            {nameConflict ? (
              <p className="text-xs text-destructive">
                An RFP named &ldquo;{trimmedName}&rdquo; already exists. Choose a different name.
              </p>
            ) : null}
          </div>
 
          {/* Paste mode */}
          {mode === "paste" && (
            <>
              <Textarea
                value={documentText}
                onChange={(e) => { setDocumentText(e.target.value); if (stage !== "extracting") { setStage("idle"); setErrorMsg(""); } }}
                placeholder="Paste the full RFP content here…"
                className="min-h-[200px]"
                disabled={stage === "extracting"}
              />
              <p className="text-[11px] text-muted-foreground">
                Include scope, due date, and commercial details for more accurate extraction.
              </p>
            </>
          )}
 
          {/* Upload mode */}
          {mode === "upload" && (
            <div
              onClick={() => !stage.includes("extracting") && fileRef.current?.click()}
              className="rounded-sm border-2 border-dashed border-border hover:border-primary/40 transition-colors cursor-pointer px-4 py-8 flex flex-col items-center gap-2 text-center"
            >
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.docx,.txt"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); setStage("idle"); setErrorMsg(""); }}
              />
              {file ? (
                <div className="flex items-center gap-2 text-sm text-foreground">
                  <Paperclip className="h-4 w-4 text-primary" />
                  <span className="max-w-[260px] truncate">{file.name}</span>
                  <button
                    onClick={(e) => { e.stopPropagation(); setFile(null); if (fileRef.current) fileRef.current.value = ""; }}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <Paperclip className="h-5 w-5 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Click to select a file</p>
                  <p className="text-[11px] text-muted-foreground/60">PDF, DOCX, or TXT</p>
                </>
              )}
            </div>
          )}
        </div>
 
        {/* Status */}
        <div className="mt-3 min-h-[52px]">
          <div
            className={`transition-all duration-500 ease-out ${
              stage === "extracting"
                ? "opacity-100 translate-y-0"
                : "opacity-0 -translate-y-1 pointer-events-none h-0 overflow-hidden"
            }`}
            aria-hidden={stage !== "extracting"}
          >
            <div className="rounded-lg border border-primary/20 bg-gradient-to-r from-primary/[0.06] to-transparent px-3.5 py-3 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground tracking-tight">Extracting Metadata</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Reading your document and preparing the workflow…
                  </p>
                </div>
              </div>
              <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-primary/10">
                <div className="h-full w-2/5 rounded-full bg-primary/50 animate-[metadata-slide_1.6s_ease-in-out_infinite]" />
              </div>
            </div>
          </div>

          <div
            className={`transition-all duration-500 ease-out ${
              stage === "done"
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-1 pointer-events-none h-0 overflow-hidden"
            }`}
            aria-hidden={stage !== "done"}
          >
            <div className="rounded-lg border border-success/25 bg-success/[0.06] px-3.5 py-2.5">
              <p className="text-sm text-success font-medium">Metadata extracted — opening workflow…</p>
            </div>
          </div>

          <div
            className={`transition-all duration-300 ease-out ${
              stage === "error"
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-1 pointer-events-none h-0 overflow-hidden"
            }`}
            aria-hidden={stage !== "error"}
          >
            <p className="text-xs text-destructive pt-1">{errorMsg}</p>
          </div>
        </div>
 
        <div className="flex justify-end gap-2 mt-3">
          <Button variant="outline" size="sm" onClick={handleClose} disabled={stage === "extracting"}>
            Cancel
          </Button>
          <Button
            size="sm"
            className="bg-primary hover:bg-primary-hover"
            disabled={!canSubmit}
            onClick={handleCreate}
          >
            {stage === "extracting"
              ? <><Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />Extracting Metadata…</>
              : "Create & Run Agents"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
 
 
 