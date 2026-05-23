import { generateDiagnostics, generateFixes } from "./fix-engine";
import { LatexError } from "./latex-parser";

// Mock Suite
function describe(name: string, fn: () => void) { console.log(`\n--- ${name} ---`); fn(); }
function it(name: string, fn: () => void) { 
    try { 
        fn(); 
        console.log(`PASS: ${name}`); 
    } catch (e) { 
        console.error(`FAIL: ${name}`, e); 
        process.exit(1);
    } 
}
function expect(actual: any) {
    return {
        toBe: (expected: any) => { if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`); },
        toBeTruthy: () => { if (!actual) throw new Error(`Expected truthy`); },
        toContain: (str: string) => { if (!JSON.stringify(actual).includes(str)) throw new Error(`Expected to contain ${str}`); },
        toHaveLength: (len: number) => { if (actual.length !== len) throw new Error(`Expected length ${len}, got ${actual.length}`); }
    };
}

describe("Fix Engine Tests", () => {
    
    it("Should generate intent-aware diagnostics for mismatched tags", () => {
        const code = "\\documentclass{article}\n\\begin{itemize}\n\\item Item 1\n\\end{document}";
        const errors: LatexError[] = [{
            message: "! LaTeX Error: \\begin{itemize} on input line 2 ended by \\end{document}.",
            line: 4,
            type: "error"
        }];

        const diagnostics = generateDiagnostics(code, errors);
        expect(diagnostics).toHaveLength(1);
        
        const diag = diagnostics[0];
        expect(diag.intent).toContain("closed it with 'document'");
        expect(diag.options.length).toBe(2); // Fix + Explain Only
        
        const fixOption = diag.options.find(o => o.type === "apply");
        expect(fixOption).toBeTruthy();
        expect(fixOption?.reason).toContain("Restores the balanced");
    });

    it("Should provide 'Explain Only' fallback for missing end doc", () => {
        const code = "\\documentclass{article}";
        const errors: LatexError[] = [{
            message: "Fatal error occurred, no output PDF file produced!",
            type: "error"
        }];

        const diagnostics = generateDiagnostics(code, errors);
        const diag = diagnostics[0];
        const explainOption = diag.options.find(o => o.type === "explain_only");
        
        expect(explainOption).toBeTruthy();
        expect(explainOption?.label).toContain("Do not fix automatically");
    });

    it("Should provide specific explanation for ambiguous stops", () => {
        // Case where \end{document} exists but we still crash
        const code = "\\documentclass{article}\\begin{document}\\end{document}";
        const errors: LatexError[] = [{
            message: "Fatal error occurred, no output PDF file produced!",
            type: "error"
        }];

        const diagnostics = generateDiagnostics(code, errors);
        const diag = diagnostics[0];
        const explainOption = diag.options.find(o => o.type === "explain_only");
        
        expect(explainOption).toBeTruthy();
        expect(explainOption?.label).toContain("Check for unclosed");
    });
    
    it("Should offer fix for Missing $ inserted", () => {
        const code = "Let's do \\alpha and then \\beta.";
        const errors: LatexError[] = [{
            message: "! Missing $ inserted.",
            line: 1,
            type: "error"
        }];
        
        const diagnostics = generateDiagnostics(code, errors);
        const diag = diagnostics[0];
        
        expect(diag.intent).toContain("math symbol");
        
        // Check for Apply Fix
        const fixOption = diag.options.find(o => o.type === "apply");
        expect(fixOption).toBeTruthy();
        expect(fixOption?.label).toContain("Wrap line in $...$");
        expect(fixOption?.changes![0].text).toBe("$Let's do \\alpha and then \\beta.$");
    });
    
    it("legacy: generateFixes should still work", () => {
         const code = "\\documentclass{article}\n\\begin{itemize}\n\\item Item 1\n\\end{document}";
         const errors: LatexError[] = [{
            message: "! LaTeX Error: \\begin{itemize} on input line 2 ended by \\end{document}.",
            line: 4,
            type: "error"
        }];
        
        const legacyFixes = generateFixes(code, errors);
        expect(legacyFixes).toHaveLength(1);
        expect(legacyFixes[0].replacementText).toContain("\\end{itemize}");
    });
});
