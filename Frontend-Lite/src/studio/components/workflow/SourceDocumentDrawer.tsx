import { useEffect, useState } from "react";
import { Download, FileText, Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/studio/components/ui/sheet";
import { Button } from "@/studio/components/ui/button";
import { downloadRfpSourceDocument, fetchRfpDocument, type RfpDocument } from "@/studio/lib/api";
import { useResizableDrawerWidth } from "@/studio/hooks/useResizableDrawerWidth";
import { DOC_ACTION_BTN_COMPACT } from "@/studio/lib/docActionButtonStyles";

export function SourceDocumentDrawer({
  rfpId,
  open,
  onClose,
}: {
  rfpId: string;
  open: boolean;
  onClose: () => void;
}) {
  const [doc, setDoc] = useState<RfpDocument | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const { drawerWidth, startResize } = useResizableDrawerWidth();

  useEffect(() => {
    if (!open || !rfpId) return;

    let cancelled = false;
    setLoading(true);
    setError("");
    setDoc(null);

    fetchRfpDocument(rfpId)
      .then((data) => {
        if (!cancelled) setDoc(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load source document");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, rfpId]);

  const handleDownload = async () => {
    if (!rfpId || downloading) return;
    setDownloading(true);
    try {
      await downloadRfpSourceDocument(rfpId, doc?.filename ?? undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed");
    } finally {
      setDownloading(false);
    }
  };

  const sourceLabel =
    doc?.source === "upload"
      ? doc.filename
        ? `Uploaded file · ${doc.filename}`
        : "Uploaded file"
      : "Pasted text";

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="w-full max-w-none p-0 flex flex-col"
        style={{ maxWidth: drawerWidth, minWidth: 320 }}
      >
        <div
          className="absolute left-0 top-0 bottom-0 w-3 cursor-ew-resize hover:bg-primary/10 transition-colors z-10"
          onMouseDown={startResize}
          aria-hidden
        />
        <SheetHeader className="p-5 border-b border-border space-y-1">
          <SheetTitle className="font-serif text-lg flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Source RFP Document
          </SheetTitle>
          <SheetDescription className="text-xs">
            Extracted text from the RFP submitted at intake — what agents read from the upload or paste.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 flex flex-col min-h-0">
          {loading ? (
            <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading document…
            </div>
          ) : error ? (
            <div className="flex-1 flex items-center justify-center p-6 text-sm text-destructive text-center">
              {error}
            </div>
          ) : doc ? (
            <>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 border-b border-border/60 bg-muted/20 text-[11px] text-muted-foreground">
                <span>{sourceLabel}</span>
                <span className="tabular">{doc.char_count.toLocaleString()} characters</span>
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  className={`ml-auto ${DOC_ACTION_BTN_COMPACT}`}
                  disabled={downloading}
                  onClick={() => void handleDownload()}
                >
                  <Download className="h-3.5 w-3.5" />
                  {doc.download_label ?? "Download DOCX"}
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto p-5">
                <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-foreground/90">
                  {doc.text}
                </pre>
              </div>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
