import { LatexError } from "./latex-parser";
import { DiagnosticItem, RepairOption } from "./repair-types";
import { LatexContext } from "./latex-context";

export interface FixRange {
  startLine: number; // 1-indexed (inclusive)
  endLine: number;   // 1-indexed (inclusive)
}

// Check if file exists in the provided file list (keys are paths)
function findFileInProject(filename: string, files: Record<string, any>): string | null {
    // Exact match
    if (files[filename]) return filename;
    
    // Basename match (e.g. "image.png" matches "images/image.png")
    const basename = filename.split('/').pop();
    if (!basename) return null;

    for (const path of Object.keys(files)) {
        if (path.endsWith(basename)) {
            return path;
        }
    }
    return null;
}

export function generateDiagnostics(
    code: string, 
    errors: LatexError[], 
    files: Record<string, any> = {} // New: Project Context
): DiagnosticItem[] {
  const diagnostics: DiagnosticItem[] = [];
  const context = new LatexContext(code);
  const lines = code.split('\n');
  const totalLines = lines.length;

  errors.forEach((err, idx) => {
    const diagnosticId = `diag_${idx}`;
    let intent = "The compiler encountered an error.";
    const options: RepairOption[] = [];
    
    const contextZone = err.line ? context.getSemanticZone(err.line - 1) : "body";

    // --- Rule 1: Emergency Stop / Missing \end{document} ---
    if (err.message.includes("Emergency stop") || err.message.includes("Fatal error occurred")) {
      const hasEndDocument = code.includes("\\end{document}");
      if (!hasEndDocument) {
        intent = "The document environment was opened but never closed.";
        const fixId = `fix_end_doc_${idx}`;
        
        options.push({
            id: fixId,
            type: "apply",
            label: "Append missing \\end{document}",
            description: "Adds the closing tag at the end of the file.",
            reason: "Safe: Simply closes the open environment. No content is lost.",
            semanticRisk: "none",
            confidence: "safe",
            isRecommended: true,
            resolves: [diagnosticId],
            changes: [{
                type: "insert",
                range: { startLine: totalLines + 1, endLine: totalLines },
                text: "\n\\end{document}"
            }]
        });

      } else {
          // Emergency stop but \end{document} is usually ambiguous
          options.push({
              id: `explain_stop_${idx}`,
              type: "explain_only",
              label: "Check for unclosed braces or environments",
              reason: "The cause is ambiguous. Manually review recent changes for unclosed '{' or '\\begin'.",
              semanticRisk: "none",
              confidence: "safe",
              isRecommended: true
          });
      }
    }

    // --- Rule 2: Mismatched Begin/End ---
    else if (err.message.match(/\\begin\{(\w+)\}.*?ended by \\end\{(\w+)\}/)) {
        const mismatchMatch = err.message.match(/\\begin\{(\w+)\}.*?ended by \\end\{(\w+)\}/);
        if (mismatchMatch) {
            const [_, openTag, closeTag] = mismatchMatch;
            
            if (openTag && err.line) {
                 intent = `Environment '${openTag}' was not closed properly (found '${closeTag}').`;
                 
                 options.push({
                    id: `fix_close_${openTag}_${err.line}`,
                    type: "apply",
                    label: `Close '\\begin{${openTag}}'`,
                    description: `Inserts \\end{${openTag}} before the error.`,
                    reason: "Safe: Restores balanced structure.",
                    semanticRisk: "low",
                    confidence: "safe",
                    isRecommended: true,
                    resolves: [diagnosticId],
                    changes: [{
                        type: "insert",
                        range: { startLine: err.line, endLine: err.line - 1 },
                        text: `\\end{${openTag}}\n`
                    }]
                 });
            }
        }
    }

    // --- Rule 3: Missing \item ---
    else if (err.message.includes("missing \\item")) {
        if (err.line) {
             intent = "Text appeared in a list environment without an \\item tag.";
             const lineContent = lines[err.line - 1] || "";
             
             options.push({
                id: `fix_missing_item_${err.line}`,
                type: "apply",
                label: "Add \\item to line",
                description: "Prefixes the line with a bullet point.",
                reason: "Caution: This changes the visual layout of the text.",
                semanticRisk: "low",
                confidence: "caution",
                isRecommended: true,
                resolves: [diagnosticId],
                changes: [{
                    type: "replace",
                    range: { startLine: err.line, endLine: err.line },
                    text: `\\item ${lineContent}`
                }]
             });
        }
    }

    // --- Rule 4: Missing $ inserted (Math Mode) ---
    else if (err.message.includes("Missing $ inserted")) {
        if (err.line) {
             intent = "A math symbol (e.g., _, ^, \\alpha) was used outside math mode.";
             const lineContent = lines[err.line - 1] || "";
             const isProbablyHeader = contextZone === "preamble";

             // Speculative Reasoning
             const risk = isProbablyHeader ? "high" : "medium";
             
             // Option 1: Wrap line (Aggressive)
             options.push({
                id: `fix_math_mode_wrap_${err.line}`,
                type: "apply",
                label: "Wrap line in $...$",
                description: "Converts the entire line into inline math.",
                reason: "Risky: May italicize text that shouldn't be math.",
                semanticRisk: risk,
                confidence: risk === "high" ? "risky" : "caution",
                isRecommended: !isProbablyHeader,
                resolves: [diagnosticId],
                changes: [{
                    type: "replace",
                    range: { startLine: err.line, endLine: err.line },
                    text: `$${lineContent}$`
                }]
             });

             // Option 2: Explain Only (Safe)
             options.push({
                id: `explain_math_mode_${err.line}`,
                type: "explain_only",
                label: "Manually fix symbol",
                reason: "It's safer to wrap just the symbol (e.g. $\\alpha$) than the whole line.",
                semanticRisk: "none",
                confidence: "safe",
                isRecommended: isProbablyHeader
             });
        }
    }

    // --- Rule 5: Missing File / Check Project Structure ---
    else if (err.category === "missing_asset" || err.message.includes("File `") || err.message.includes("File '")) {
        const missingFile = err.missingFile;
        if (missingFile) {
            intent = `The file '${missingFile}' could not be found.`;
            
            // 1. Check if it exists elsewhere
            const foundPath = findFileInProject(missingFile, files);
            
            if (foundPath && foundPath !== missingFile) {
                // FOUND elsewhere! Suggest path correction.
                const newPathNoExt = foundPath.replace(/\.[^/.]+$/, ""); // LaTeX often omits ext
                const originalNoExt = missingFile.replace(/\.[^/.]+$/, "");

                options.push({
                    id: `fix_path_${idx}`,
                    type: "apply",
                    label: `Update path to '${foundPath}'`,
                    description: `The file was found at a different location.`,
                    reason: `Safe: Corrects the path to the existing file.`,
                    semanticRisk: "none",
                    confidence: "safe",
                    isRecommended: true,
                    resolves: [diagnosticId],
                    // We can't auto-replace easily without parsing the exact \includegraphics line.
                    // For now, we'll offer "Explain Only" if we can't robustly replace, 
                    // OR if we assume the error line contains the path string.
                    // safer to Explain Only for now unless we do string replacement.
                });
                
                // Let's actually try a simplistic replace if the line contains the filename
                let targetLine = err.line;

                // If line missing, scanning for usage:
                if (!targetLine || targetLine <= 0) {
                    for (let i = 0; i < lines.length; i++) {
                        if (lines[i].includes(missingFile)) {
                            targetLine = i + 1;
                            break;
                        }
                    }
                }

                if (targetLine) {
                    const lineContent = lines[targetLine - 1];
                    if (lineContent.includes(missingFile) || lineContent.includes(originalNoExt)) {
                        // We can try to replace.
                        const newContent = lineContent.replace(missingFile, foundPath).replace(originalNoExt, newPathNoExt);
                        // Upgrade previous option to APPLY
                        options[0].changes = [{
                            type: "replace",
                            range: { startLine: targetLine, endLine: targetLine },
                            text: newContent
                        }];
                    } else {
                        // Fallback to explain
                        options[0].type = "explain_only";
                        options[0].label = `File found at '${foundPath}'`;
                        options[0].description = "Update the path in your \\includegraphics or \\input command.";
                    }
                } else {
                     // Could not locate line -> Explain Only
                     options[0].type = "explain_only";
                     options[0].label = `File found at '${foundPath}'`;
                     options[0].description = "Update the path manually (could not locate usage line).";
                }
            } else {
                // Truly missing
                options.push({
                    id: `explain_missing_${idx}`,
                    type: "explain_only",
                    label: "Upload missing file",
                    description: `File '${missingFile}' is not in the project.`,
                    reason: "You need to upload this file to the files panel.",
                    semanticRisk: "none",
                    confidence: "safe",
                    isRecommended: true
                });
            }
        }
    }
    
    // Fallback
    if (options.length === 0) {
        options.push({
            id: `generic_explain_${idx}`,
            type: "explain_only",
            label: "Manual fix required",
            reason: "This error is complex or ambiguous.",
            semanticRisk: "none",
            confidence: "safe",
            isRecommended: false,
        });
    }

    diagnostics.push({
        id: diagnosticId,
        error: err,
        intent: intent,
        options: options
    });
  });

  return diagnostics;
}

// --- Adapter for Backward Compatibility ---
export interface ProposedFix {
  id: string;
  description: string;
  range: FixRange;
  replacementText: string;
  type: "insert" | "replace" | "delete";
}

export function generateFixes(code: string, errors: LatexError[]): ProposedFix[] {
    // Generate diagnostics with empty context check if not available
    const diagnostics = generateDiagnostics(code, errors, {});
    const fixes: ProposedFix[] = [];
    
    for (const diag of diagnostics) {
        const bestOption = diag.options.find(opt => opt.isRecommended && opt.type === "apply");
        if (bestOption && bestOption.changes) {
            const change = bestOption.changes[0];
            if (change) {
                fixes.push({
                    id: bestOption.id,
                    description: bestOption.description || bestOption.label,
                    range: change.range,
                    replacementText: change.text,
                    type: change.type
                });
            }
        }
    }
    return fixes;
}
