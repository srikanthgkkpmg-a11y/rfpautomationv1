import { useEffect, useState } from "react";
import { Download, Loader2, Presentation } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/studio/components/ui/sheet";
import { Button } from "@/studio/components/ui/button";
import { ExecutiveSlidePanel } from "@/studio/components/workflow/ExecutiveSlidePanel";
import { downloadExecutiveSlide, fetchRfpDraftPreview } from "@/studio/lib/api";
import type { DraftPricingTable, ExecutiveSlidePacket } from "@/studio/lib/workflow-types";
import { useResizableDrawerWidth } from "@/studio/hooks/useResizableDrawerWidth";
import { DOC_ACTION_BTN } from "@/studio/lib/docActionButtonStyles";

export function ExecutiveSlideDrawer({
  rfpId,
  open,
  onClose,
}: {
  rfpId: string;
  open: boolean;
  onClose: () => void;
}) {
  const [slide, setSlide] = useState<ExecutiveSlidePacket | null>(null);
  const [pricingTable, setPricingTable] = useState<DraftPricingTable | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const { drawerWidth, startResize } = useResizableDrawerWidth();

  useEffect(() => {
    if (!open || !rfpId) return;

    let cancelled = false;
    setLoading(true);
    setError("");
    setSlide(null);
    setPricingTable(null);

    fetchRfpDraftPreview(rfpId)
      .then((data) => {
        if (cancelled) return;
        setSlide(data.executive_slide ?? null);
        setPricingTable(data.executive_pricing_table ?? data.pricing_table ?? null);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load executive slide deck");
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
      await downloadExecutiveSlide(rfpId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PPTX download failed");
    } finally {
      setDownloading(false);
    }
  };

  const hasSlide = !!(slide?.title || slide?.problem_statement);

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
            <Presentation className="h-4 w-4 text-primary" />
            Executive Slide Deck
          </SheetTitle>
          <SheetDescription className="text-xs">
            Single-slide executive summary for stakeholder readouts — download as PowerPoint to share.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 flex flex-col min-h-0">
          {loading ? (
            <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading deck…
            </div>
          ) : error ? (
            <div className="flex-1 flex items-center justify-center p-6 text-sm text-destructive text-center">
              {error}
            </div>
          ) : hasSlide ? (
            <>
              <div className="flex items-center justify-end px-5 py-3 border-b border-border/60 bg-muted/20">
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  className={DOC_ACTION_BTN}
                  disabled={downloading}
                  onClick={() => void handleDownload()}
                >
                  {downloading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Download PPTX
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 bg-muted/15">
                <ExecutiveSlidePanel data={slide!} pricingTable={pricingTable} />
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-6 text-sm text-muted-foreground text-center">
              Executive slide deck is not yet available. Complete the Draft agent first.
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
