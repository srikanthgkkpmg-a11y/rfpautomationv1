import { useEffect, useState } from "react";
import { Download, FileOutput, Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/studio/components/ui/sheet";
import { Button } from "@/studio/components/ui/button";
import { DraftReviewPanel } from "@/studio/components/workflow/DraftReviewPanel";
import { downloadRfpDraft, fetchRfpDraftPreview, type RfpDraftPreview } from "@/studio/lib/api";
import { useResizableDrawerWidth } from "@/studio/hooks/useResizableDrawerWidth";
import { DOC_ACTION_BTN } from "@/studio/lib/docActionButtonStyles";

export function ResponseDraftDrawer({
  rfpId,
  open,
  onClose,
}: {
  rfpId: string;
  open: boolean;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<RfpDraftPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [downloadingDocx, setDownloadingDocx] = useState(false);
  const { drawerWidth, startResize } = useResizableDrawerWidth();

  useEffect(() => {
    if (!open || !rfpId) return;

    let cancelled = false;
    setLoading(true);
    setError("");
    setDraft(null);

    fetchRfpDraftPreview(rfpId)
      .then((data) => {
        if (!cancelled) setDraft(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load response draft");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, rfpId]);

  const handleDownloadDocx = async () => {
    if (!rfpId || downloadingDocx) return;
    setDownloadingDocx(true);
    try {
      await downloadRfpDraft(rfpId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed");
    } finally {
      setDownloadingDocx(false);
    }
  };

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
            <FileOutput className="h-4 w-4 text-primary" />
            Response Draft
          </SheetTitle>
          <SheetDescription className="text-xs">
            Full RFP response document — download as Word when ready to share.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 flex flex-col min-h-0">
          {loading ? (
            <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading draft…
            </div>
          ) : error ? (
            <div className="flex-1 flex items-center justify-center p-6 text-sm text-destructive text-center">
              {error}
            </div>
          ) : draft ? (
            <>
              <div className="flex flex-wrap items-center gap-2 px-5 py-3 border-b border-border/60 bg-muted/20">
                <span className="text-[11px] text-muted-foreground mr-1">{draft.rfp_name ?? "RFP Response"}</span>
                {draft.client ? (
                  <span className="text-[11px] text-muted-foreground hidden sm:inline">{draft.client}</span>
                ) : null}
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  className={`ml-auto ${DOC_ACTION_BTN}`}
                  disabled={downloadingDocx}
                  onClick={() => void handleDownloadDocx()}
                >
                  {downloadingDocx ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Download DOCX
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 bg-muted/15">
                <DraftReviewPanel
                  data={{
                    draft_sections: draft.sections,
                    section_documents: draft.section_documents,
                    pricing_table: draft.pricing_table,
                  }}
                  title={draft.rfp_name ?? "RFP Response"}
                  subtitle={draft.client ? `Prepared for ${draft.client}` : undefined}
                />
              </div>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
