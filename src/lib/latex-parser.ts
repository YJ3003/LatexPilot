// Removed unused import
// import { latexLogParser } from "latex-log-parser";

export interface LatexError {
  line?: number;
  message: string;
  type: "error" | "warning";
  category?: "missing_asset" | "syntax" | "other";
  missingFile?: string;
}

export function parseLatexLog(logContent: string): LatexError[] {
  const errors: LatexError[] = [];
  const lines = logContent.split('\n');
  
  // Regex to catch standard LaTeX errors
  // Example: ./output.tex:6: Undefined control sequence.
  // Example: ! Undefined control sequence.
  //          l.6 \err
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 1. Check for Missing File Errors (explicitly)
    // "Package pdftex.def Error: File `figures/foo.png' not found"
    // "LaTeX Error: File `foo.sty' not found"
    const missingFileMatch = line.match(/File `([^']+)' not found/) || line.match(/File '([^']+)' not found/);
    if (missingFileMatch) {
         errors.push({
             message: `Missing Asset: ${missingFileMatch[1]}`,
             type: "error",
             category: "missing_asset",
             missingFile: missingFileMatch[1]
         });
         continue; 
    }

    // Check for standard error pattern "! Error message"
    if (line.startsWith("! ")) {
      const message = line.substring(2).trim();
      let lineNum: number | undefined;

      // Look ahead for line number info "l.6 ..."
      for (let j = 1; j < 5; j++) {
        if (i + j < lines.length) {
            const nextLine = lines[i + j];
            const lineMatch = nextLine.match(/^l\.(\d+)/);
            if (lineMatch) {
                lineNum = parseInt(lineMatch[1], 10);
                break;
            }
        }
      }
      
      // Categorize other errors if needed, but default to 'syntax' or undefined
      errors.push({
        message: message,
        line: lineNum,
        type: "error",
        category: "syntax"
      });
    }
    
    // Catch "Generic" errors often found in logs like "Emergency stop"
    if (line.includes("Emergency stop")) {
        errors.push({
            message: "Emergency stop. The compiler halted unexpectedly.",
            type: "error",
            category: "other"
        });
    }
  }

  return errors;
}
