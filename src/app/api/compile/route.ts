import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import fs from "fs/promises";
import path from "path";
import os from "os";
import util from "util";
import { parseLatexLog } from "@/lib/latex-parser";
import { generateFixes } from "@/lib/fix-engine";


const execPromise = util.promisify(exec);

export async function POST(req: NextRequest) {
  try {
    const { latex, files, rootFile = "main.tex" } = await req.json();

    if (!latex && (!files || Object.keys(files).length === 0)) {
      return NextResponse.json({ error: "No LaTeX code or files provided" }, { status: 400 });
    }

    // Create a temp directory
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "latex-session-"));
    const mainTexPath = path.join(tempDir, "main.tex");

    // 1. Write auxiliary files first
    if (files) {
        for (const [filePath, content] of Object.entries(files)) {
            const fullPath = path.join(tempDir, filePath);
            const dirName = path.dirname(fullPath);

            // Security: Prevent directory traversal
            if (!fullPath.startsWith(tempDir)) continue;

            // Handle directory creation with conflict resolution
            try {
                await fs.mkdir(dirName, { recursive: true });
            } catch (err: any) {
                if (err.code === 'EEXIST') {
                    // Check if it's a file
                    const stats = await fs.stat(dirName);
                    if (stats.isFile()) {
                        console.warn(`[Compile API] Conflict: Removing file '${dirName}' to create directory.`);
                        await fs.unlink(dirName);
                        await fs.mkdir(dirName, { recursive: true });
                    }
                } else {
                    throw err;
                }
            }

            if (typeof content === 'string' && content.startsWith('data:')) {
                // Regex to robustly capture mime type and data
                const matches = content.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
                
                if (matches && matches.length === 3) {
                    const base64Data = matches[2];
                    await fs.writeFile(fullPath, Buffer.from(base64Data, 'base64'));
                    console.log(`[Compile API] Wrote binary file: ${filePath} (${base64Data.length} chars)`);
                } else {
                    console.warn(`[Compile API] Invalid data URI for file: ${filePath}`);
                }
            } else {
                // Text file
                await fs.writeFile(fullPath, content as string);
            }
        }
    }

    // 2. Write active content (overrides file tree content for the active file)
    if (latex) {
        const targetPath = path.join(tempDir, rootFile);
        if (targetPath.startsWith(tempDir)) { // Security check
            await fs.writeFile(targetPath, latex);
        }
    }

    // Docker command
    // Mount the temp dir to /data in container
    // Run pdflatex on the rootFile
    // Timeout 30s
    const dockerCmd = `docker run --rm --network none -v "${tempDir}:/data" -w /data texlive/texlive pdflatex -interaction=nonstopmode "${rootFile}"`;

    try {
      await execPromise(dockerCmd, { timeout: 30000 });
    } catch (e: any) {
      // Docker command might fail (exit code 1) if compilation fails
      // We still want to parse logs, so we ignore the error here if it's just compilation error
      // But if it's timeout or other system error, log it
      console.log("Compilation process exited with code:", e.code);
    }

    // Read log file
    let logContent = "";
    try {
      logContent = await fs.readFile(path.join(tempDir, "main.log"), "utf-8");
    } catch (e) {
      return NextResponse.json({ errors: [{ message: "Compilation failed silently (no log generated).", type: "error" }] });
    }

    // Parse logs
    const errors = parseLatexLog(logContent);
    
    // Heuristic Fixes Only (AI is now handled by /api/repair)
    const fixes = generateFixes(latex, errors);

    // Check for PDF output
    let pdfBase64: string | null = null;
    try {
        const pdfData = await fs.readFile(path.join(tempDir, "main.pdf"));
        pdfBase64 = `data:application/pdf;base64,${pdfData.toString("base64")}`;
    } catch (e) {
        // No PDF generated (expected on error)
    }

    // Cleanup
    await fs.rm(tempDir, { recursive: true, force: true });

    return NextResponse.json({ 
      success: errors.length === 0,
      errors: errors,
      fixes: fixes,
      pdf: pdfBase64
    });

  } catch (err: any) {
    console.error("API Error:", err);
    return NextResponse.json({ error: err.message || "Internal Server Error" }, { status: 500 });
  }
}
