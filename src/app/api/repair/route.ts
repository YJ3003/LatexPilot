import { NextResponse } from "next/server";
import { generateDiagnostics } from "@/lib/fix-engine";
import { generateChangePlan } from "@/lib/change-plan-engine";
import { LatexError } from "@/lib/latex-parser";

export async function POST(request: Request) {
  try {
    const { latex, errors, files } = await request.json();

    if (!latex || !errors || !Array.isArray(errors)) {
      return NextResponse.json({ diagnostics: [] }, { status: 400 });
    }

    // 1. Run Heuristic Engine (Fast, Deterministic)
    const filesMap = files || {};
    const heuristicDiagnostics = generateDiagnostics(latex, errors, filesMap);

    // 2. Determine if AI is needed 
    const hasMissingDollar = errors.some((e: LatexError) => e.message.includes("Missing $ inserted"));
    
    // Check for "Unknown" or weak heuristics
    const hasWeakHeuristics = heuristicDiagnostics.some(d => 
        d.intent === "Unknown Error" || 
        d.options.length === 0 ||
        d.options.every(o => o.type === "explain_only")
    );

    let plan;

    if (hasMissingDollar || hasWeakHeuristics) {
       console.log("Triggering AI Repair Plan...", { hasMissingDollar, hasWeakHeuristics });
       // Use generateChangePlan which handles AI and grouping
       plan = await generateChangePlan(latex, errors, "repair");
    } else {
        // Wrap heuristics in a basic plan
        // We can reuse generateChangePlan logic but we need to pass heuristics...
        // Actually generateChangePlan *calls* generateAiDiagnostics internally.
        // If we want to use heuristics, we should probably refactor generateChangePlan to accept them 
        // OR just pass the errors to it and let it decide?
        // For now, let's just use the AI engine if triggered, otherwise return heuristics disguised as plan?
        
        // MVP: If NO AI needed, we still want a Plan structure for the UI.
        // Let's create a "Heuristic Plan" manually here or make generateChangePlan support it.
        // Implementing "Heuristic to Plan" here for simplicity.
        
        // TODO: Move this into change-plan-engine for unification
        plan = {
            id: `plan_${Date.now()}`,
            status: "draft",
            summary: `Found ${heuristicDiagnostics.length} potential issues (Fast Analysis).`,
            safe_fixes: [],
            approval_required: heuristicDiagnostics.map(d => ({
                 id: `group_${d.id}`,
                 title: d.intent,
                 scope: "syntax", // default
                 origin: "heuristic",
                 safe: false, // heuristics are safer but let's require approval for consistency first
                 confidence: 0.8,
                 edits: [d]
            })),
            observations: []
        };
    }

    return NextResponse.json({ plan });

  } catch (error) {
    console.error("Repair API Error:", error);
    return NextResponse.json(
      { error: "Failed to generate repair plan" },
      { status: 500 }
    );
  }
}
