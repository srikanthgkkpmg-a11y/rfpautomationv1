import type { ClientId } from "./vanguard-data";

export interface ParsedUpdate { clientId: ClientId; field: string; value: string; target: string; }

const CLIENT_KEYS: [RegExp, ClientId][] = [[/apex/i, "apex"], [/meridian/i, "meridian"], [/horizon/i, "horizon"], [/cascade/i, "cascade"]];

/** Turn a natural-language request into one or more proposed Dynamics 365 field updates. */
export function parseCrmRequest(text: string, fallback: ClientId): ParsedUpdate[] {
  const clientId = CLIENT_KEYS.find(([re]) => re.test(text))?.[1] ?? fallback;
  const out: ParsedUpdate[] = [];
  const date = text.match(/close date to ([A-Za-z]+ \d{1,2}(?:,? \d{4})?)/i);
  if (date) out.push({ clientId, target: "Opportunity", field: "Target Close Date", value: date[1] });
  const note = text.match(/note that (.+?)(?:\.|$)/i);
  if (note) out.push({ clientId, target: "Activity Note", field: "Note", value: note[1].trim() });
  const threat = text.match(/(fidelity|empower|tiaa|principal|alight)/i);
  if (threat && /threat|compet|pitch/i.test(text)) out.push({ clientId, target: "Opportunity Risk", field: "Competitive Threat", value: `High (${threat[1][0].toUpperCase()}${threat[1].slice(1).toLowerCase()})` });
  if (out.length === 0) out.push({ clientId, target: "Activity Note", field: "Note", value: text.trim() });
  return out;
}

/** Hygiene score rises 1 point per synced field, capped at 100. */
export const nextHygiene = (score: number) => Math.min(100, score + 1);
