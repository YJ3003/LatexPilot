
import { DiagnosticItem, FixGroup, ChangePlan, FixScope, FixOrigin } from "./repair-types";
import { LatexError } from "./latex-parser";
import { generateAiDiagnostics, generateQualityDiagnostics } from "./ai-fix-engine";

// Helper to determine scope from diagnostic
function getScope(d: DiagnosticItem): FixScope {
    if (d.source === "vision") return "layout";
    if (d.intent?.toLowerCase().includes("spelling") || d.intent?.toLowerCase().includes("grammar")) return "content";
    if (d.error.type === "error") return "syntax";
    return "style";
}

// Helper to determine origin
function getOrigin(d: DiagnosticItem): FixOrigin {
    if (d.source === "vision") return "ai-vision";
    if (d.source === "text") return "ai-text";
    // Assuming heuristics if no source set, or explicit check (future)
    return "heuristic";
}

// Heuristic: Are two diagnostics close enough to be one intent?
function areRelated(d1: DiagnosticItem, d2: DiagnosticItem): boolean {
    const scope1 = getScope(d1);
    const scope2 = getScope(d2);
    if (scope1 !== scope2) return false;

    // Line distance check
    const line1 = d1.error.line || 0;
    const line2 = d2.error.line || 0;
    return Math.abs(line1 - line2) <= 5;
}

export async function generateChangePlan(
    latex: string, 
    errors: LatexError[],
    mode: "repair" | "quality" = "repair",
    images?: { page: number, base64: string }[]
): Promise<ChangePlan> {
    
    // 1. Fetch Raw Diagnostics
    let diagnostics: DiagnosticItem[] = [];
    if (mode === "repair") {
        if (errors.length > 0) {
            diagnostics = await generateAiDiagnostics(latex, errors);
        }
    } else if (mode === "quality" && images) {
        diagnostics = await generateQualityDiagnostics(latex, images);
    }

    // 2. Group into FixGroups
    const groups: FixGroup[] = [];
    const usedIds = new Set<string>();

    for (const diag of diagnostics) {
        if (usedIds.has(diag.id)) continue;

        // Start a new group
        const currentGroup: DiagnosticItem[] = [diag];
        usedIds.add(diag.id);

        // Find related items
        for (const other of diagnostics) {
            if (usedIds.has(other.id)) continue;
            if (areRelated(diag, other)) {
                currentGroup.push(other);
                usedIds.add(other.id);
            }
        }

        // Determine Group Metadata
        const scope = getScope(diag);
        const origin = getOrigin(diag);
        
        // Safety Logic:
        // - Syntax: usually safe if confidence is high (from AI)
        // - Content: typo fixes are safe, rewrites are not.
        // - Vision: never safe to auto-apply logic without review.
        
        // For now, we trust the first option's confidence if it exists
        // AI engine returns "safe" | "caution" | "risky"
        // We map this to boolean
        const primaryOption = diag.options[0];
        const isAiSafe = primaryOption?.semanticRisk === "none" || primaryOption?.semanticRisk === "low";
        const isNotVision = origin !== "ai-vision";
        
        // Final Safety Check
        const isSafe = isAiSafe && isNotVision && (scope === "syntax" || (scope === "content" && diag.intent.includes("spelling")));

        groups.push({
            id: `group_${Date.now()}_${groups.length}`,
            title: currentGroup.length === 1 ? diag.intent : `${currentGroup.length} issues in ${scope}`, // Simple title for now, AI can improve later
            scope,
            origin,
            safe: isSafe,
            confidence: isSafe ? 0.9 : 0.5, // Placeholder/Derived
            edits: currentGroup
        });
    }

    // 3. Split into Safe vs Approval Required
    const safe_fixes = groups.filter(g => g.safe);
    const approval_required = groups.filter(g => !g.safe);

    // 4. Generate Summary
    // "Modifies X lines in [scope]"
    const totalEdits = groups.reduce((acc, g) => acc + g.edits.length, 0);
    const scopes = Array.from(new Set(groups.map(g => g.scope)));
    const summary = `Proposed plan addresses ${totalEdits} issues across ${scopes.join(", ")}.`;

    return {
        id: `plan_${Date.now()}`,
        status: "draft",
        summary,
        safe_fixes,
        approval_required,
        observations: [] // For now empty, can populate with explain_only items
    };
}
