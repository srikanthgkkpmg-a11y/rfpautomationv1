import type {
  Rfp,
  RfpType,
  WorkflowStage,
  HitlKind,
  RequirementResponse,
  ExecutiveSlidePacket,
  DraftPricingTable,
  DraftValidation,
  SectionDocument,
} from "./workflow-types";

const configuredApiBase = (import.meta.env.VITE_API_BASE ?? import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

function getDefaultWebSocketBase() {
  if (!configuredApiBase) {
    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    return `${protocol}://${window.location.host}`;
  }

  return configuredApiBase.replace(/^http/i, "ws");
}

export const API_BASE = configuredApiBase;

// Resolved lazily: this module is also imported during SSR, where `window` is undefined.
function getWebSocketBase() {
  return (import.meta.env.VITE_WS_URL ?? getDefaultWebSocketBase()).replace(/\/$/, "");
}

export function makeApiUrl(path: string) {
  return `${API_BASE}${path}`;
}

export function makeWebSocketUrl(path: string) {
  return `${getWebSocketBase()}${path}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapRfp(row: Record<string, any>): Rfp {
  return {
    id: row.id,
    name: row.name,
    client: row.client,
    type: row.rfp_type as RfpType,
    submittedAt: row.submitted_at,
    dueAt: row.due_at,
    stage: (row.stage ?? "Research") as WorkflowStage,
    activeAgent: "",
    hitlPending: (row.hitl_pending ?? null) as HitlKind | null,
    progress: row.progress ?? 0,
    value: row.value ?? "",
  };
}

export async function fetchRfps(): Promise<Rfp[]> {
  const res = await fetch(makeApiUrl("/api/rfps"));
  if (!res.ok) throw new Error("Failed to fetch RFPs");
  const rows: Record<string, unknown>[] = await res.json();
  return rows.map(mapRfp);
}

export async function fetchRfp(id: string): Promise<Rfp | null> {
  const res = await fetch(makeApiUrl(`/api/rfps/${id}`));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch RFP");
  return mapRfp(await res.json());
}

export interface RfpDocument {
  rfp_id: string;
  rfp_name?: string;
  source: "upload" | "paste";
  filename: string | null;
  char_count: number;
  download_ext?: "pdf" | "docx";
  download_label?: string;
  text: string;
}

export async function fetchRfpDocument(id: string): Promise<RfpDocument> {
  const res = await fetch(makeApiUrl(`/api/rfps/${id}/document`));
  if (res.status === 404) {
    throw new Error("Source document not found for this RFP");
  }
  if (!res.ok) {
    let detail = "Failed to load source document";
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<RfpDocument>;
}

export async function downloadRfpSourceDocument(id: string, _filename?: string): Promise<void> {
  const res = await fetch(makeApiUrl(`/api/rfps/${id}/document?download=true`));
  if (!res.ok) {
    let detail = "Could not download source document";
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }

  const blob = await res.blob();
  const filename =
    getFilenameFromContentDisposition(res.headers.get("Content-Disposition")) ?? `${id}-Source.docx`;
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

export interface RfpDraftPreview {
  rfp_id: string;
  rfp_name?: string;
  client?: string;
  sections: Record<string, string>;
  section_documents?: Record<string, SectionDocument>;
  section_count: number;
  requirement_responses?: RequirementResponse[];
  executive_slide?: ExecutiveSlidePacket;
  pricing_table?: DraftPricingTable | null;
  executive_pricing_table?: DraftPricingTable | null;
  validation?: DraftValidation;
  ready_to_submit?: boolean;
  executive_pptx_available?: boolean;
  download_ext: "docx";
  download_label: string;
}

export async function fetchRfpDraftPreview(id: string): Promise<RfpDraftPreview> {
  const res = await fetch(makeApiUrl(`/api/rfps/${id}/draft/preview`));
  if (res.status === 404) {
    throw new Error("Response draft is not yet available");
  }
  if (!res.ok) {
    let detail = "Failed to load response draft";
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<RfpDraftPreview>;
}

export async function deleteRfp(id: string): Promise<void> {
  const res = await fetch(makeApiUrl(`/api/rfps/${id}`), { method: "DELETE" });
  if (res.status === 404) throw new Error("RFP not found");
  if (!res.ok && res.status !== 204) throw new Error("Failed to delete RFP");
}

export interface BulkDeleteRfpResult {
  deleted_count: number;
  deleted_ids: string[];
  not_found_ids: string[];
}

export async function bulkDeleteRfps(ids: string[]): Promise<BulkDeleteRfpResult> {
  const res = await fetch(makeApiUrl("/api/rfps/bulk-delete"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  if (!res.ok) {
    let detail = "Failed to delete RFPs";
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<BulkDeleteRfpResult>;
}

function getFilenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;

  const utf8Match = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ""));
    } catch {
      return utf8Match[1].trim().replace(/^"|"$/g, "");
    }
  }

  const basicMatch = header.match(/filename=([^;]+)/i);
  if (!basicMatch?.[1]) return null;

  return basicMatch[1].trim().replace(/^"|"$/g, "");
}

export async function downloadRfpDraft(id: string): Promise<void> {
  const res = await fetch(makeApiUrl(`/api/rfps/${id}/draft`));

  if (!res.ok) {
    let detail = "Draft is not yet available for download";
    try {
      const body = await res.json();
      if (typeof body?.detail === "string" && body.detail) {
        detail = body.detail;
      }
    } catch {
      // Ignore JSON parse errors and keep the default message.
    }
    throw new Error(detail);
  }

  const blob = await res.blob();
  const filename = getFilenameFromContentDisposition(res.headers.get("Content-Disposition")) ?? `${id}-draft.docx`;
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(href);
}

export async function downloadExecutiveSlide(id: string): Promise<void> {
  const res = await fetch(makeApiUrl(`/api/rfps/${id}/executive-slide`));

  if (!res.ok) {
    let detail = "Executive slide is not yet available for download";
    try {
      const body = await res.json();
      if (typeof body?.detail === "string" && body.detail) {
        detail = body.detail;
      }
    } catch {
      // ignore
    }
    throw new Error(detail);
  }

  const blob = await res.blob();
  const filename =
    getFilenameFromContentDisposition(res.headers.get("Content-Disposition")) ??
    `${id}-Executive-Summary.pptx`;
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}
