# LatexPilot Codebase Reference

This document serves as a comprehensive technical reference for the current version of the **LatexPilot** project, an AI-powered copilot for LaTeX documents.

## 1. Project Architecture
The project is built using:
- **Frontend/Backend**: Next.js 16.1.4 (App Router) with React 19.
- **Styling**: Tailwind CSS & Lucide React.
- **Code Editor**: `@monaco-editor/react` for the main LaTeX editor with a custom Virtual File System mapping.
- **LaTeX Compilation**: Handled securely in the backend using Docker (`texlive/texlive`) to sandbox the `pdflatex` execution.
- **AI Integration**: `@google/generative-ai` SDK using `gemini-2.5-flash` model directly in the backend APIs.

## 2. Core Workflows
### LaTeX Compilation Flow (`/api/compile/route.ts`)
1. Receives the LaTeX code and the virtual file system.
2. Creates a temporary directory and writes the LaTeX file and any auxiliary files (images, .bib files, etc.) to it.
3. Executes a Docker container (`texlive/texlive`) to compile the `.tex` file using `pdflatex`.
4. Parses the generated `main.log` file using `parseLatexLog` (`src/lib/latex-parser.ts`) to extract structured LaTeX errors.
5. Returns the compilation status, errors, and base64-encoded PDF to the client.

### AI Repair Flow (`/api/repair/route.ts`)
1. Receives LaTeX code, the Virtual File System, and parsed errors.
2. Runs a fast **Heuristic Engine** (`generateDiagnostics` in `src/lib/fix-engine.ts`) to resolve simple, deterministic errors (e.g., missing closed brackets).
3. Evaluates if AI is needed (e.g., if there are "Missing $" or weak heuristic fixes).
4. If AI is needed, calls `generateChangePlan` (`src/lib/change-plan-engine.ts`) which interfaces with the Gemini model (`src/lib/ai-fix-engine.ts`) via a carefully crafted JSON schema to perform **Speculative Risk Assessment**.
5. Returns a structured `RepairOption` plan detailing exactly what will be changed, and classifying fixes into "Apply" or "Explain Only" based on the assessed risk.

### Quality Analysis Flow (`/api/quality/route.ts`)
1. Converts compiled PDF pages to images.
2. Sends the LaTeX text and rendered images to the Gemini `2.5-flash` model.
3. Concurrently uses two major prompts (`QUALITY_TEXT_PROMPT` and `QUALITY_VISION_PROMPT`) to detect spelling, grammar, tone, and visual layout issues (like overflowing tables or awkward whitespace).

## 3. Directory Structure
- **`src/app/`**: Next.js App Router endpoints.
  - `page.tsx`: The main page with the editor.
  - `api/compile`: The Docker container management and LaTeX compiler.
  - `api/repair`: Error diagnostics and AI intent generation.
  - `api/quality`: The multimodal grammar and layout review endpoint.
  - `create/`: A placeholder path for future "Create Mode" functionality.
- **`src/components/`**: UI implementations including the `file-explorer`, `diagnostics-panel`, `interactive-diff-sidebar`, and `editor-diff-view` for applying AI fixes inline cleanly.
- **`src/lib/`**: The core engines (AI Prompts, Fix Engine, Clustering Engine, Context parsing).
- **`src/hooks/`**: Custom hooks like `use-virtual-fs.ts` to manage the in-browser VFS for multi-file LaTeX projects.

## 4. Current State & Known Limitations
- **Repair Mode**: Functional with speculative reasoning, but **currently only triggers when there are compilation errors**. Safe fixes can be applied directly via diffs; risky fixes are marked "Explain Only". However, it lacks proactive AI support for logical or semantic edits when the document compiles successfully.
- **Quality Mode**: Fully functional (v1) with text and basic visual PDF layout checks.
- **Create Mode**: Currently just a placeholder to be built in the future.
- **Docker Requirement**: The repository relies heavily on Docker (`texlive` image) to enable sandbox LaTeX compilations. Without Docker running locally, compilations will fail.

## 5. Future Vision & Roadmap ("Cursor for LaTeX")

To evolve LatexPilot into a top-tier, "Cursor-level" product tailored specifically for researchers, academics, and professionals, the following features should be implemented:

### Core Editor Intelligence
- **Cmd+K (Inline Edit/Generate)**: Allow users to highlight LaTeX code and type natural language prompts to transform it (e.g., "turn this bulleted list into a formatted table", "rewrite this paragraph to sound more academic", or "convert this equation to align environment").
- **Proactive AI Copilot (Ghost Text)**: Inline autocomplete that predicts the next few words or LaTeX commands based on the surrounding context, similar to GitHub Copilot or Cursor.
- **Always-on AI Assistant (Cmd+L)**: A dedicated chat sidebar that has deep context of the entire project (including all `.tex` files, `.bib` files, and included figures). Users can ask questions like "Where did I define the mass equation?" or "Summarize my introduction paragraph."
- **AI Support Beyond Compilation Errors**: The AI should be able to suggest improvements, refactor code, and fix logic bugs *even when the document compiles perfectly*.

### Purpose-Driven Academic Features
- **Smart Citations & Bibliography Generation**: 
  - Natural language citation generation: Users type `@` followed by a paper title or author, and the AI automatically fetches the BibTeX entry from arXiv, Crossref, or Semantic Scholar, adds it to the `.bib` file, and inserts the proper `\cite{}` command.
- **Targeted Templates & Publishers**: 
  - 1-click templates for major journals and conferences (IEEE, Nature, ACM, Springer, arXiv).
  - AI-assisted formatting checks to ensure the document meets the specific publisher's margin, font, and layout guidelines.
- **Math & Equation Copilot**: 
  - Ability to convert images of equations or handwritten math directly into LaTeX code.
  - Explain complex equations in plain English to help users verify they've written the math correctly.

### IDE Workflow & UI
- **SyncTeX Integration**: Two-way synchronization between the source code and the PDF preview. Clicking on a paragraph in the PDF should jump the cursor to the exact line in the LaTeX code, and vice versa.
- **Multi-File Refactoring**: Seamlessly rename labels, commands, and section headers across multiple included `.tex` files in a large project (like a thesis or book).
- **Proactive Linting (No-Compile Diagnostics)**: Fast, local static analysis that highlights syntax errors (like missing brackets or unclosed environments) in real-time as the user types, without requiring a full Docker trip to compile everything.
