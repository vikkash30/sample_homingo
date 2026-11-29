export type Severity = 'CRITICAL' | 'WARNING';
export type Verdict = 'SAFE_TO_FILE' | 'FIX_REQUIRED' | 'ESCALATE_TO_CA';

export interface InvoiceLineItem {
  description: string;
  hsn_code: string;
  qty: number;
  unit_price: number;
  taxable_value: number;
  cgst_rate: number;
  sgst_rate: number;
  igst_rate: number;
  tax_amount: number;
  line_total: number;
}

export interface ExtractedInvoice {
  invoice_number: string;
  invoice_date: string;
  supplier_name: string;
  supplier_gstin: string;
  buyer_gstin: string;
  place_of_supply: string;
  line_items: InvoiceLineItem[];
  subtotal: number;
  total_tax: number;
  grand_total: number;
  extraction_confidence: number;
  is_reverse_charge?: boolean;
}

export interface RuleViolation {
  rule_id: string;
  rule_title: string;
  severity: Severity;
  field_path: string;
  expected_value: string;
  actual_value: string;
  financial_impact_inr: number;
  legal_excerpt: string;
}

export interface ViolationExplanation {
  rule_id: string;
  summary: string;
  clerk_action: string;
}

export interface GroundedExplanation {
  verdict: Verdict;
  executive_summary: string;
  violation_explanations: ViolationExplanation[];
  cited_rule_ids: string[];
  vendor_dispute_message: string;
}

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  model: string;
}

export interface AuditResponse {
  audit_id: string;
  created_at: string;
  source_filename: string;
  source_type: string;
  invoice: ExtractedInvoice;
  violations: RuleViolation[];
  explanation: GroundedExplanation;
  latency_ms: number;
  token_usage: TokenUsage;
  model_used?: string;
  estimated_cost_usd: number;
  is_grounded_verified: boolean;
}

export interface SampleScenario {
  sample_id: string;
  title: string;
  category: string;
  subtitle: string;
  filename: string;
  expected_verdict: Verdict;
  pdf_url: string;
}

export interface AuditHistoryItem {
  audit_id: string;
  created_at: string;
  source_filename: string;
  source_type: string;
  invoice_number: string;
  invoice_date: string;
  supplier_name: string;
  supplier_gstin: string;
  grand_total: number;
  verdict: Verdict;
  total_risk_inr: number;
  latency_ms: number;
  estimated_cost_usd: number;
  is_grounded_verified: boolean;
  violations_count: number;
}

export interface GstRule {
  rule_id: string;
  rule_title: string;
  category: string;
  severity: Severity;
  condition_summary: string;
  legal_excerpt: string;
  source_section: string;
}

export interface HsnRecord {
  hsn_code: string;
  description: string;
  category: string;
  gst_rate: number;
  cgst_rate: number;
  sgst_rate: number;
  igst_rate: number;
  effective_from: string;
  itc_eligible: boolean;
  itc_notes: string;
}

export interface EvalCategoryBreakdown {
  category: string;
  total: number;
  passed: number;
  failed: number;
}

export interface EvalCaseResult {
  case_id: string;
  category: string;
  description: string;
  invoice_number: string;
  expected_rule_ids: string[];
  predicted_rule_ids: string[];
  cited_rule_ids: string[];
  expected_verdict: Verdict;
  predicted_verdict: Verdict;
  passed: boolean;
  latency_ms: number;
  is_grounded_verified: boolean;
}

export interface EvalRunSummary {
  run_id: string;
  created_at: string;
  mode: string;
  total_cases: number;
  precision: number;
  recall: number;
  f1_score: number;
  error_detection_accuracy: number;
  exact_citation_accuracy: number;
  hallucination_rate: number;
  avg_latency_ms: number;
  total_cost_usd: number;
  avg_cost_per_invoice_usd: number;
  category_breakdown: EvalCategoryBreakdown[];
  results: EvalCaseResult[];
}

export interface HealthResponse {
  status: string;
  service: string;
  primary_model: string;
  fallback_model: string;
  rules_count: number;
  hsn_count: number;
  audits_count: number;
}
