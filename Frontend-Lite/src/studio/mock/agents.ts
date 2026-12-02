import type { AgentDef } from "@/studio/lib/workflow-types";

export const agents: AgentDef[] = [
  {
    id: "research",
    name: "RFP Research Analyst",
    role: "Builds client and market intelligence from the RFP, public filings, and web sources",
    icon: "Telescope",
    hitl: "research",
  },
  {
    id: "requirements",
    name: "Requirements Analyst",
    role: "Extracts and classifies every requirement, question, and submission rule from the RFP for your response team",
    icon: "ListChecks",
    hitl: "requirements",
  },
  {
    id: "pricing",
    name: "Pricing Analyst",
    role: "Builds pricing scenarios and a reviewer-editable recommendation aligned to the RFP and research",
    icon: "Calculator",
    hitl: "pricing",
  },
  {
    id: "draft",
    name: "Draft & Validation Analyst",
    role: "Drafts the client response and validates coverage and tone before human review",
    icon: "FileText",
    hitl: "draft",
  },
];

export const agentsById = Object.fromEntries(agents.map((a) => [a.id, a]));
