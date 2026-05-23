export type SemanticZone = "preamble" | "body" | "math" | "float" | "bib" | "comment";

export class LatexContext {
  private lines: string[];

  constructor(code: string) {
    this.lines = code.split('\n');
  }

  /**
   * heuristic to determine the semantic zone of a line.
   * This is a simple state machine simulation.
   * For production, this should ideally run a full parser, but for repair heuristics,
   * a robust localized check is often sufficient and faster.
   */
  getSemanticZone(lineIndex: number): SemanticZone {
    if (lineIndex < 0 || lineIndex >= this.lines.length) return "body";
    
    // 1. Check for Preamble
    // If line is before \begin{document}, it is preamble.
    const beginDocLine = this.lines.findIndex(l => l.includes("\\begin{document}"));
    if (beginDocLine !== -1 && lineIndex < beginDocLine) {
        return "preamble";
    }

    const currentLine = this.lines[lineIndex];

    // 2. Check for Comments (Simple line check)
    if (currentLine.trim().startsWith("%")) {
        return "comment";
    }

    // 3. Check for Math Mode (Simple Check)
    // This is hard to do purely line-by-line without full state, 
    // but we can check if the line looks like it belongs to an environment.
    // For now, let's treat "math" as explicit environments or $...$.
    // A robust check would need to scan backwards for unclosed $ or \begin{equation}.
    // We will do a local scan.
    if (this.isInMathEnvironment(lineIndex)) {
        return "math";
    }

    // 4. Float
    if (this.isInEnvironment(lineIndex, ["figure", "table"])) {
        return "float";
    }

    return "body";
  }

  /**
   * Checks if a line is likely within a specific environment (scanning backwards).
   */
  private isInEnvironment(lineIndex: number, envNames: string[]): boolean {
    let depth = 0;
    // Scan backwards from current line
    for (let i = lineIndex; i >= 0; i--) {
        const line = this.lines[i];
        // Check for end tags first (nested)
        for (const env of envNames) {
            if (line.includes(`\\end{${env}}`)) depth--;
            if (line.includes(`\\begin{${env}}`)) {
                depth++;
                if (depth > 0) return true;
            }
        }
    }
    return false;
  }

  private isInMathEnvironment(lineIndex: number): boolean {
      return this.isInEnvironment(lineIndex, ["equation", "align", "math", "displaymath"]);
  }

  /**
   * Uses heuristics to guess if a line is effectively user content vs structural boilerplate.
   */
  isUserContent(lineIndex: number): boolean {
      const zone = this.getSemanticZone(lineIndex);
      const line = this.lines[lineIndex].trim();
      
      if (zone === "preamble") return false; // Usually config
      if (line.startsWith("\\") || line.startsWith("%")) return false; // Commands/Comments
      
      // If it has text characters, it's likely user content
      return /[a-zA-Z]/.test(line);
  }
}
