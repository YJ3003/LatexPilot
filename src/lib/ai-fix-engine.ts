import { GoogleGenerativeAI } from "@google/generative-ai";
import { LatexError } from "./latex-parser";
import type { DiagnosticItem, RepairOption } from "./repair-types";

// Initialize Gemini Client
const apiKey = process.env.GOOGLE_API_KEY;
const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

// --- Prompts ---

const REPAIR_SYSTEM_PROMPT = `
You are an expert LaTeX debugger. 
Analyze the following LaTeX code and the compilation errors.
Return a JSON array of "DiagnosticItems".

INSTRUCTIONS:
1. Identify the root cause. Check context heavily.
2. Determine likely INTENT. Write intents as "Action + Object" (e.g. "Fix unclosed brace", "Add missing package").
3. Generate Repair Options. 
   - Option 1: The likely fix (type: "apply").
   - Option 2: An "Explain only" fallback (type: "explain_only") if there is ambiguity.
4. Return ONLY valid JSON matching this interface:

interface DiagnosticItem {
  id: string; // Unique string
  intent: string; // e.g. "Fix syntax error"
  error: { message: string, type: "error"|"warning", line?: number }; 
  options: RepairOption[];
}

interface RepairOption {
  id: string;
  type: "apply" | "explain_only";
  label: string; 
  description?: string; 
  reason?: string; 
  semanticRisk: "none" | "low" | "medium" | "high";
  resolves?: string[]; 
  mayIntroduce?: string[]; 
  confidence: "safe" | "caution" | "risky"; 
  isRecommended: boolean;
  changes?: { 
      type: "insert" | "replace" | "delete";
      range: { startLine: number; endLine: number }; // 1-indexed, inclusive
      text: string; 
  }[];
}

IMPORTANT: 
- For "replace", "text" must be the FULL content of the lines in range.
- You must return ONLY the raw JSON array.
`;

const QUALITY_TEXT_PROMPT = `
You are an expert LaTeX Editor.
Analyze the following LaTeX code for QUALITY issues (spelling, grammar, phrasing, style inconsistencies).
Ignore compilation errors (assume it compiles).

CODE (line numbers 1-indexed):
{{CODE}}

INSTRUCTIONS:
1. Detect:
   - Spelling mistakes (be conservative, ignore jargon/names).
   - Grammar errors.
   - Non-academic phrasing (if clearly informal).
   - Missing non-breaking spaces before references/citations (e.g., use \`Eq.~\\ref{}\` instead of \`Eq. \\ref{}\`).
   - Deprecated environments (e.g., recommend \`align\` over \`eqnarray\`).
   - Hardcoded formatting (recommend semantic tags like \`\\emph{}\` over \`\\it\`, or recommend \`booktabs\` for tables instead of vertical lines).
   - Paragraphs missing "one-sentence-per-line" formatting (for better version control).
2. Start small. Limit to top 5 high-impact issues.
3. Return JSON array of DiagnosticItem.

interface DiagnosticItem {
  id: string; 
  intent: string; // e.g. "Fix spelling of 'recieve'"
  source: "text";
  error: { message: string, type: "warning", line: number }; 
  options: RepairOption[];
}

interface RepairOption {
  id: string;
  type: "apply" | "explain_only";
  label: string; // e.g. "Change to 'receive'"
  semanticRisk: "low" | "medium";
  confidence: "safe" | "caution";
  isRecommended: boolean;
  changes: { type: "replace", range: { startLine, endLine }, text: string }[];
}
`;

const QUALITY_VISION_PROMPT = `
You are an expert LaTeX Typesetter.
You are looking at PAGE {{PAGE_NUMBER}} of a rendered PDF.
Analyze the *visual layout* for issues.

INSTRUCTIONS:
1. Detect:
   - Excessive whitespace / large gaps.
   - Tables/Figures overflowing margins.
   - Orphaned headers (header at bottom of page).
   - Widows/Orphans (single lines).
   - Figures far from text reference (if detectable).
2. Limit to top 3 issues per page.
3. Return JSON array of DiagnosticItem.

interface DiagnosticItem {
  id: string;
  intent: string; // e.g. "Fix large whitespace gap"
  source: "vision";
  pageNumber: number;
  error: { message: string, type: "warning" }; // No line number often
  options: RepairOption[];
}

interface RepairOption {
  id: string;
  type: "explain_only"; // Vision usually can't auto-apply tex fixes
  label: string; // e.g. "Check float placement"
  description: "Try adding [htbp] or moving the figure code.";
  semanticRisk: "none";
  confidence: "safe";
  isRecommended: true;
}
`;

// --- Functions ---

export async function generateAiDiagnostics(code: string, errors: LatexError[]): Promise<DiagnosticItem[]> {
  if (!genAI) {
    console.warn("GOOGLE_API_KEY not found. Skipping AI fix generation.");
    return [];
  }

  try {
    const model = genAI.getGenerativeModel({ 
        model: "gemini-2.5-flash",
        systemInstruction: REPAIR_SYSTEM_PROMPT,
        generationConfig: { responseMimeType: "application/json" }
    });

    const prompt = `
CODE (with line numbers implied, 1-indexed):
${code.split('\n').map((line, i) => `${i + 1}: ${line}`).join('\n')}

ERRORS:
${JSON.stringify(errors, null, 2)}
`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    const diagnostics = JSON.parse(responseText) as DiagnosticItem[];
    
    return diagnostics.map((d, i) => ({
        ...d,
        id: d.id || `ai_diag_${Date.now()}_${i}`,
        error: d.error || errors[0] 
    }));

  } catch (error) {
    console.error("AI Fix Generation Failed:", error);
    return [];
  }
}

export async function generateQualityDiagnostics(
    code: string, 
    images: { page: number, base64: string }[]
): Promise<DiagnosticItem[]> {
    if (!genAI) return []; 

    const modelFlashText = genAI.getGenerativeModel({ 
        model: "gemini-2.5-flash",
        systemInstruction: QUALITY_TEXT_PROMPT,
        generationConfig: { responseMimeType: "application/json" }
    });
    
    const modelFlashVision = genAI.getGenerativeModel({
        model: "gemini-2.5-flash",
        systemInstruction: QUALITY_VISION_PROMPT,
        generationConfig: { responseMimeType: "application/json" }
    });

    const allDiagnostics: DiagnosticItem[] = [];

    // 1. Text Analysis
    const textPromise = (async () => {
        try {
            const prompt = `CODE (line numbers 1-indexed):\n${code.split('\n').map((l, i) => `${i+1}: ${l}`).join('\n')}`;
            const result = await modelFlashText.generateContent(prompt);
            const json = result.response.text();
            const items = JSON.parse(json) as DiagnosticItem[];
            return items.map(d => ({ ...d, source: "text" as const }));
        } catch (e) {
            console.error("Text Quality Analysis Failed", e);
            return [];
        }
    })();

    // 2. Vision Analysis
    const visionPromises = images.map(async (img) => {
        try {
            const result = await modelFlashVision.generateContent([
                `Analyze PAGE ${img.page} of the document.`,
                { inlineData: { data: img.base64, mimeType: "image/png" } }
            ]);
            const json = result.response.text();
            const items = JSON.parse(json) as DiagnosticItem[];
            return items.map(d => ({ ...d, source: "vision" as const, pageNumber: img.page }));
        } catch (e) {
            console.error(`Vision Analysis Failed for Page ${img.page}`, e);
            return [];
        }
    });

    const [textResults, ...visionResults] = await Promise.all([textPromise, ...visionPromises]);
    
    allDiagnostics.push(...textResults);
    visionResults.forEach(res => allDiagnostics.push(...res));

    return allDiagnostics.slice(0, 10);
}
