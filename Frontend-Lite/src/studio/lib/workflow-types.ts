export type RfpType = "prospect" | "rebid";

export type WorkflowStage =
  | "Research"
  | "Requirements Parsing"
  | "Draft Generation"
  | "Pricing Analysis";

export type ColumnKey =
  | "bench"
  | "working"
  | "collaboration"
  | "human-review"
  | "done";

export type HitlKind = "research" | "requirements" | "pricing" | "draft";

export interface Rfp {
  id: string;
  name: string;
  client: string;
  type: RfpType;
  submittedAt: string;
  dueAt: string;
  stage: WorkflowStage;
  activeAgent: string;
  hitlPending: HitlKind | null;
  progress: number;
  value: string;
}

export interface AgentDef {
  id: string;
  name: string;
  role: string;
  icon: string;
  hitl?: HitlKind;
  collabPartnerId?: string;
}

export interface AgentState {
  agentId: string;
  column: ColumnKey;
  task: string;
  startedAt: number;
  progress: number;
  awaiting?: HitlKind;
  interruptPayload?: string;
  outputSummary?: string;
}

export interface AuditEntry {
  id: string;
  timestamp: number;
  fromAgentId: string;
  toAgentId: string;
  topic: string;
  snippet: string;
  full?: string;
}

// ── Research brief types ──────────────────────────────────────────────────────

export interface ResearchFinding {
  value: string;
  source?: string;
  source_date?: string;
  url?: string;
  status: "found" | "not_found" | "partial";
  source_origin?: "rfp" | "web" | "filing" | "";
  source_id?: string;
  citation_status?: "verified" | "unverified" | "";
}

export interface WebResearchSource {
  title: string;
  url: string;
  search_label?: string;
}

export interface WebResearchSearchDetail {
  label: string;
  status?: string;
  source_count?: number;
  sources?: WebResearchSource[];
}

export interface WebResearchMeta {
  web_search_enabled?: boolean;
  searches_run?: number;
  searches_with_results?: number;
  searches_sourced?: number;
  searches_failed?: number;
  web_sources_found?: number;
  narrative_web_citations?: number;
  narrative_rfp_citations?: number;
  unverified_citations?: number;
  search_summaries?: string[];
  search_details?: WebResearchSearchDetail[];
  web_sources?: WebResearchSource[];
}

export interface ResearchNewsItem {
  headline: string;
  relevance: string;
  source?: string;
  date?: string;
  url?: string;
  citation_status?: "verified" | "unverified" | "";
}

export interface SimilarRfpMatch {
  record_id: string;
  match_reason: string;
  date?: string;
  outcome?: string;
  notes?: string;
}

export interface RfpClassification {
  deal_type?: string;
  complexity?: string;
  complexity_drivers?: string[];
}

export interface ResearchQaEntry {
  question: string;
  answer: string;
  confidence?: "high" | "medium" | "low";
  basis?: string;
  grounded?: boolean;
  answered_at?: number;
}

export interface ResearchRevisionNotes {
  request?: string;
  applied?: string[];
  issues?: string[];
  at?: number;
}

export interface ResearchBrief {
  summary?: string;
  company_name?: string;
  industry?: ResearchFinding;
  headquarters?: ResearchFinding;
  company_size?: ResearchFinding;
  ownership?: ResearchFinding;
  financial_signals?: ResearchFinding[];
  plan_type?: ResearchFinding;
  plan_participants?: ResearchFinding;
  plan_assets?: ResearchFinding;
  avg_participant_balance?: ResearchFinding;
  incumbent_provider?: ResearchFinding;
  plan_filing_year?: ResearchFinding;
  recent_news?: ResearchNewsItem[];
  similar_rfps?: SimilarRfpMatch[];
  rfp_classification?: RfpClassification;
  key_risks?: string[];
  key_opportunities?: string[];
  win_themes?: string[];
  web_research_meta?: WebResearchMeta;
  research_qa?: ResearchQaEntry[];
  revision_notes?: ResearchRevisionNotes;
}

// ── Requirements checklist types ─────────────────────────────────────────────

export interface RequirementItem {
  item_id: string;
  section: string;
  item_type: "requirement" | "question" | "submission_instruction";
  text: string;
  requirement_type?: string;
  category?: string;
  priority?: "high" | "medium" | "low";
  due_reference?: string;
  bespoke?: boolean;
  source_verified?: boolean;
  source_match_score?: number;
  /** Added from reviewer feedback rather than extracted from the RFP */
  reviewer_added?: boolean;
}

export interface RequirementsQuality {
  verified_count?: number;
  unverified_count?: number;
  coverage_pct?: number;
  reviewer_added_count?: number;
  duplicates_removed?: number;
  noise_dropped?: number;
}

export interface RequirementsPacket {
  summary?: string;
  total_items?: number;
  question_count?: number;
  requirement_count?: number;
  submission_instruction_count?: number;
  sections?: string[];
  line_items?: RequirementItem[];
  document_char_count?: number;
  validation_errors?: string[];
  /** Reviewer feedback the last revision could not apply */
  revision_notes?: string[];
  quality?: RequirementsQuality;
}

// ── VG Pricing calculator types ───────────────────────────────────────────────

export interface VGPlanContext {
  company_name?: string;
  participants?: number;
  avg_participant_balance?: number;
  expected_aum?: number;
  aum_derived?: boolean;
  plan_type?: string;
  incumbent_provider?: string;
  context_available?: boolean;
  missing_fields?: string[];
}

export interface VGFeeConfig {
  fund_fee_bps: number;
  advice_fee_bps: number;
  fund_discount_pct: number;
  advice_discount_pct: number;
}

export interface VGScenarioInput {
  id: string;
  label: string;
  vanguard_fund_pct: number;
  relationship_discount_pct: number;
  advice_adoption_pct: number;
  fixed_fee: number;
  base_price_per_participant: number;
}

export interface VGScenarioOutput {
  scenario_id: string;
  price_a: number;
  discount_b: number;
  fees_h: number;
  discount_c: number;
  fees_i: number;
  discount_d: number;
  total_discounts_e: number;
  net_price_f: number;
  total_vanguard_g: number;
}

export interface VGRevisionRecord {
  revision_number?: number;
  applied_at?: string;
  request_notes: string;
  operations_applied: Record<string, unknown>[];
  change_summary: string;
  validation_errors: string[];
}

export interface VGPricingAiRecommendation {
  recommended_scenario_id: string;
  confidence: "high" | "medium" | "low";
  headline: string;
  rationale: string;
  scenario_highlights?: string[];
  improvement_suggestions?: string[];
  competitive_note?: string;
}

export interface VGPricingOutput {
  plan_context?: VGPlanContext;
  fee_config?: VGFeeConfig;
  scenarios?: VGScenarioInput[];
  scenario_outputs?: Record<string, VGScenarioOutput>;
  selected_scenario_id?: string | null;
  revision_history?: VGRevisionRecord[];
  last_change_summary?: string;
  validation_errors?: string[];
  summary?: string;
  ai_recommendation?: VGPricingAiRecommendation | null;
}

// ── Draft output types ───────────────────────────────────────────────────────

export type RequirementResponseStatus = "answered" | "partial" | "needs_data" | "not_applicable";

export interface RequirementResponse {
  item_id: string;
  item_type: string;
  source_text: string;
  answer: string;
  draft_section?: string;
  status?: RequirementResponseStatus;
}

export interface DraftValidation {
  overall_assessment?: string;
  coverage_score?: number;
  tone_score?: number;
  requirement_coverage_score?: number;
  missing_item_ids?: string[];
  ready_to_submit?: boolean;
  summary?: string;
}

export interface ExecutiveSlidePacket {
  title?: string;
  client_name?: string;
  problem_statement?: string;
  proposed_solution?: string;
  solution_pillars?: string[];
  pricing_summary?: string;
  company_details?: string;
  key_differentiators?: string[];
}

export interface SlidePricingTile {
  icon?: string;
  label?: string;
  value?: string;
}

export interface SlidePricingBlock {
  label?: string;
  value?: string;
  sub?: string;
}

/** Curated pricing payload matching the executive slide layout. */
export interface SlidePricing {
  profile?: SlidePricingTile[];
  buildup?: {
    list?: SlidePricingBlock;
    discount?: SlidePricingBlock;
    net?: SlidePricingBlock;
  };
  fee_basis?: string[][];
  vanguard?: string[][];
  vanguard_total?: string[];
}

export interface DraftPricingTable {
  scenario_id?: string;
  scenario_label?: string;
  headers?: string[];
  rows?: string[][];
  /** Curated pricing as laid out on the executive slide */
  slide_pricing?: SlidePricing;
}

export interface SectionQaPair {
  item_id: string;
  item_type: string;
  question: string;
  answer: string;
  status?: RequirementResponseStatus;
}

export interface SectionDocument {
  narrative: string;
  qa_pairs: SectionQaPair[];
}

export interface DraftReviewPacket {
  draft_sections?: Record<string, string>;
  draft_narrative?: Record<string, string>;
  draft_generation?: Record<string, string>;
  section_documents?: Record<string, SectionDocument>;
  requirement_responses?: RequirementResponse[];
  executive_slide?: ExecutiveSlidePacket;
  pricing_table?: DraftPricingTable | null;
  executive_pricing_table?: DraftPricingTable | null;
  validation?: DraftValidation;
  ready_to_submit?: boolean;
}

