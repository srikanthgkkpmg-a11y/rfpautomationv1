import type { AuditEntry } from "@/studio/lib/workflow-types";

const t0 = Date.now() - 1000 * 60 * 90; // 90 min ago
const m = (mins: number) => t0 + mins * 60 * 1000;

export const seedAudit: AuditEntry[] = [
  {
    id: "a1",
    timestamp: m(1),
    fromAgentId: "research",
    toAgentId: "requirements",
    topic: "Prospect profile",
    snippet:
      "Pulled Acme Industries Form 5500: 2,847 participants, $412M plan assets, current recordkeeper Fidelity since 2017.",
    full: "Form 5500 latest filing shows 2,847 active participants, $412.3M plan assets, average account balance $145K. Current recordkeeper Fidelity, contracted 2017. Recent news: Acme announced expansion into Mexico Q3, headcount growth ~12% YoY. Handing structured profile to Requirements Parsing.",
  },
  {
    id: "a2",
    timestamp: m(4),
    fromAgentId: "requirements",
    toAgentId: "draft",
    topic: "Section map",
    snippet:
      "RFP has 14 sections, 96 questions. Flagged 7 as bespoke (cybersecurity, financial wellness, ESG glide path).",
    full: "Section map complete. 14 sections, 96 questions, 7 flagged bespoke: cybersecurity certifications, financial wellness offering, ESG glide path, Mexico participant onboarding, fee transparency disclosures, IPS support, advisor coordination.",
  },
  {
    id: "a3",
    timestamp: m(7),
    fromAgentId: "draft",
    toAgentId: "historical",
    topic: "Language reuse",
    snippet:
      "Drafting cybersecurity section. Any approved boilerplate from last 12 months I should anchor to?",
  },
  {
    id: "a4",
    timestamp: m(8),
    fromAgentId: "historical",
    toAgentId: "draft",
    topic: "Language reuse",
    snippet:
      "Yes — Northwind Pension (Mar 2026) and Vertex Health (Jan 2026) both used the SOC 2 Type II + penetration cadence framing. Sending those passages.",
  },
  {
    id: "a5",
    timestamp: m(14),
    fromAgentId: "draft",
    toAgentId: "compliance",
    topic: "Draft handoff",
    snippet:
      "Initial draft complete across all 14 sections. Sending to Compliance and Pricing in parallel.",
  },
  {
    id: "a6",
    timestamp: m(18),
    fromAgentId: "compliance",
    toAgentId: "historical",
    topic: "Collaboration",
    snippet:
      "Cross-checking fiduciary language against last 8 submissions — want to confirm consistent 3(16) framing.",
  },
  {
    id: "a7",
    timestamp: m(21),
    fromAgentId: "historical",
    toAgentId: "compliance",
    topic: "Collaboration",
    snippet:
      "Confirmed. 3(16) framing matches Q1 2026 submissions. Flag: response §4.2 references 'co-fiduciary' which conflicts with prior 'directed trustee' framing.",
  },
  {
    id: "a8",
    timestamp: m(24),
    fromAgentId: "compliance",
    toAgentId: "human",
    topic: "Governance flag",
    snippet:
      "Escalating §4.2 fiduciary language conflict to governance reviewer. Recommend aligning to 'directed trustee'.",
  },
  {
    id: "a9",
    timestamp: m(28),
    fromAgentId: "pricing",
    toAgentId: "historical",
    topic: "Collaboration",
    snippet:
      "Modeling fees for 2,847 participants. Pulling our last 3 wins in 2K–5K participant range for benchmark.",
  },
  {
    id: "a10",
    timestamp: m(32),
    fromAgentId: "historical",
    toAgentId: "pricing",
    topic: "Collaboration",
    snippet:
      "Sent: 3 comparable wins, blended per-head $42–$48. Acme requirement for Mexico onboarding adds ~$6/head if we use partner vendor.",
  },
  {
    id: "a11",
    timestamp: m(35),
    fromAgentId: "pricing",
    toAgentId: "human",
    topic: "Pricing exception",
    snippet:
      "Recommending $46/head base + $6 Mexico surcharge waived first 12 months. Margin 23% — below 25% floor. Needs pricing approver.",
  },
  {
    id: "a12",
    timestamp: m(41),
    fromAgentId: "draft",
    toAgentId: "human",
    topic: "Tone validation",
    snippet:
      "Reviewed all 14 sections. 3 paragraphs read too marketing-heavy in Executive Summary. Suggesting tightening.",
  },
];

