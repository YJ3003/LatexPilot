import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import fs from "fs/promises";
import path from "path";
import os from "os";
import util from "util";
import { generateQualityDiagnostics } from "@/lib/ai-fix-engine";

const execPromise = util.promisify(exec);
const MAX_VISION_PAGES = 3;

export async function POST(req: NextRequest) {
  const { latex, files, rootFile = "main.tex" } = await req.json();

  if (!latex) {
    return NextResponse.json({ error: "No LaTeX code provided" }, { status: 400 });
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "latex-quality-"));
  
  try {
     // 1. Write files (similar to compile route)
     // Reuse file writing logic or import if refactored. Copy-pasting for safety/isolation now.
     if (files) {
        for (const [filePath, content] of Object.entries(files)) {
            const fullPath = path.join(tempDir, filePath);
            try {
                await fs.mkdir(path.dirname(fullPath), { recursive: true });
            } catch (err: any) {
                if (err.code === 'EEXIST') {
                    // Check if it's a file
                    const dirName = path.dirname(fullPath);
                    const stats = await fs.stat(dirName);
                     if (stats.isFile()) {
                        console.warn(`[Quality API] Conflict: Removing file '${dirName}' to create directory.`);
                        await fs.unlink(dirName);
                        await fs.mkdir(dirName, { recursive: true });
                     }
                } else {
                    throw err;
                }
            }
            
            if (typeof content === 'string' && content.startsWith('data:')) {
                const matches = content.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
                if (matches?.[2]) {
                    await fs.writeFile(fullPath, Buffer.from(matches[2], 'base64'));
                }
            } else {
                await fs.writeFile(fullPath, content as string);
            }
        }
    }
    await fs.writeFile(path.join(tempDir, rootFile), latex);

    // 2. Compile PDF
    // We strictly need success here.
    const compileCmd = `docker run --rm --network none -v "${tempDir}:/data" -w /data texlive/texlive pdflatex -interaction=nonstopmode "${rootFile}"`;
    try {
        await execPromise(compileCmd, { timeout: 30000 });
    } catch (e) {
        // If compilation fails, we can't do vision analysis.
        // We COULD do text analysis, but requirements say "runs when compilation status = SUCCESS".
        // Although the user might want "Improve" even if failed? No, req says: "Introduce a new analysis flow that runs when compilation status = SUCCESS."
        return NextResponse.json({ 
            status: "error", 
            message: "Compilation failed. Fix errors before running Quality Analysis." 
        });
    }

    // 3. Rasterize (PDF -> Images)
    const images: { page: number, base64: string }[] = [];
    try {
        // pdftoppm might be missing in texlive/texlive. Using Ghostscript (gs) instead.
        // gs -dSAFER -dBATCH -dNOPAUSE -sDEVICE=png16m -r100 -dFirstPage=1 -dLastPage=${MAX_VISION_PAGES} -sOutputFile=page-%d.png main.pdf
        const rasterCmd = `docker run --rm --network none -v "${tempDir}:/data" -w /data texlive/texlive gs -dSAFER -dBATCH -dNOPAUSE -sDEVICE=png16m -r100 -dFirstPage=1 -dLastPage=${MAX_VISION_PAGES} -sOutputFile=page-%d.png main.pdf`;
        await execPromise(rasterCmd, { timeout: 15000 });

        // Read back images
        const generatedFiles = await fs.readdir(tempDir);
        const pageImages = generatedFiles.filter(f => f.startsWith("page-") && f.endsWith(".png"));
        
        // Sort by page number (page-1.png, page-2.png...)
        pageImages.sort((a, b) => {
            const nA = parseInt(a.replace(/[^0-9]/g, ""));
            const nB = parseInt(b.replace(/[^0-9]/g, ""));
            return nA - nB;
        });

        for (const imgFile of pageImages) {
            const pageNum = parseInt(imgFile.replace(/[^0-9]/g, ""));
            const imgData = await fs.readFile(path.join(tempDir, imgFile));
            images.push({
                page: pageNum,
                base64: imgData.toString("base64")
            });
        }

    } catch (e) {
        console.warn("Vision rasterization failed (pdftoppm missing?):", e);
        // Proceed without vision
    }

    // 4. AI Analysis
    const diagnostics = await generateQualityDiagnostics(latex, images);

    return NextResponse.json({
        status: diagnostics.length > 0 ? "issues_found" : "clean",
        diagnostics: diagnostics
    });

  } catch (err: any) {
    console.error("Quality Analysis Error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}
