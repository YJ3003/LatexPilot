import { LatexError } from "./latex-parser";
import { FixRange } from "./fix-engine";

export type RepairConfidence = "safe" | "caution" | "risky";
// Note: Confidence represents "risk of unintended semantic change", NOT probability of correctness.

export interface RepairOption {
  id: string;
  type: "apply" | "explain_only";
  label: string;
  description?: string;
  reason?: string; // "Why this is safe" microcopy or explanation for explain_only
  
  // New Reasoning Fields
  semanticRisk: "none" | "low" | "medium" | "high";
  resolves?: string[]; // IDs of errors this resolves
  mayIntroduce?: string[]; // Potential side effects

  confidence: RepairConfidence; // Maintained for backward compatibility (maps to semanticRisk)
  isRecommended: boolean;
  changes?: {
    type: "insert" | "replace" | "delete";
    range: FixRange;
    text: string;
  }[];
}

export type FixScope = "syntax" | "content" | "layout" | "style";
export type FixOrigin = "heuristic" | "ai-text" | "ai-vision";

export interface FixGroup {
  id: string;
  title: string;
  scope: FixScope;
  origin: FixOrigin;
  safe: boolean;
  confidence: number; // 0-1
  edits: DiagnosticItem[]; // The low-level diagnostics this group resolves
}

export type PlanStatus = "draft" | "approved" | "applied";

export interface ChangePlan {
  id: string;
  status: PlanStatus;
  summary: string; // Factual dry-run summary
  safe_fixes: FixGroup[];
  approval_required: FixGroup[];
  observations: DiagnosticItem[];
}

export interface DiagnosticItem {
  id: string;
  error: LatexError;
  intent: string; // Heuristic-based intent
  options: RepairOption[];
  clusterId?: string;
  source?: "text" | "vision"; // New field for Quality Analysis
  pageNumber?: number; // New field for Visual Quality Analysis
}

export interface DiagnosticCluster {
  id: string;
  rootCauseId?: string; // The error that likely caused the others
  primaryDiagnosticId: string; // The main issue to highlight
  mainMessage: string;
  relatedDiagnostics: DiagnosticItem[];
}
