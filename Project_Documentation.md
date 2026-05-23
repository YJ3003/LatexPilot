# Project Documentation: LatexPilot

## Overview
**LatexPilot** is an AI-powered copilot for LaTeX documents. It is designed to help users create compilable LaTeX code from scratch ("Create Mode") and fix errors in existing LaTeX documents ("Repair Mode"). The application leverages Google's Gemini AI to provide intelligent, actionable fixes for compilation errors.

## Current Implementation Status

### 1. Repair Mode (`/repair`)
**Status:** Functional (v2 - Speculative Reasoning & Project Aware)

The Repair Mode has been completely re-architected (Jan 2026) to act as a **Speculative Reasoning Engine**. Instead of linear error patching, it now evaluates the *risk* and *context* of every potential fix before suggesting it to the user.

#### Core Capabilities
1.  **Project Awareness**: The engine is no longer file-isolated. It ingests the entire Virtual File System (VFS) to resolve "Missing File" errors by fuzzy-finding assets in other directories (e.g., detecting `images/cat.png` when `cat.png` is requested).
2.  **Semantic Zone Detection**: It parses the document structure to understand if a line is in the **Preamble**, **Body**, **Math Mode**, **Float**, or **Comments**.
    *   *Example*: A missing `$` in the preamble is treated differently (High Risk/Explain Only) vs. in the body (Medium Risk/Wrap Line).
3.  **Speculative Risk Assessment**: Every repair option is assigned a `semanticRisk` level:
    *   `"none"`: Purely structural fix (e.g., closing a brace). Safe to auto-apply.
    *   `"low"`: Minor content change (e.g., adding a missing `\item`).
    *   `"medium"`: Heuristic assumption (e.g., wrapping a line in `$`).
    *   `"high"`: Destructive or highly ambiguous change.
4.  **"Explain Only" Fallbacks**: If a fix is too risky or ambiguous (e.g., `\UnknownCommand`), the system generates an "Explain Only" option. This provides helpful context without offering a dangerous "Apply" button.

#### Technical Workflow
1.  **Input**:
    *   User clicks "Run Diagnostics".
    *   Client sends: `latex` (string), `errors` (LatexError[]), and `files` (Record<path, content>).
2.  **API Layer (`api/repair/route.ts`)**:
    *   Receives the payload (Fixed double-consumption bug).
    *   Passes full context to `fix-engine.ts`.
3.  **Heuristic Engine (`lib/fix-engine.ts`)**:
    *   **Context Analysis**: Instantiates `LatexContext`.
    *   **Rule Execution**: Iterates through errors with specific handlers:
        *   **Missing Asset**: Scans `files` keys. If found, generates an `apply` fix with the corrected path. If not found, generates `explain_only`. *Fix:* Now scans file content for the line number if the compiler omits it.
        *   **Math Mode**: Checks `LatexContext`. If in Preamble, suggests "Explain". If in Body, suggests "Wrap".
        *   **Unclosed Environments**: Suggests closing tags.
    *   **Output**: Returns `DiagnosticItem[]` with rich metadata.
4.  **AI Layer (Gemini)**:
    *   Triggered if heuristics are weak or specific complex errors exist ("Missing $").
    *   **Prompt**: Updated to strictly output JSON conforming to the new `RepairOption` interface (including risk fields).
5.  **Frontend (`DiagnosticsPanel`)**:
    *   **Visualization**: Renders "Safe" (Green), "Caution" (Yellow), "Risky" (Red) badges.
    *   **Interaction**: "Explain Only" items are unclickable (informational). `apply` items trigger a `diffLines` preview in the editor.

### 2. Create Mode (`/create`)
**Status:** Placeholder / "Coming Soon"

*   The route exists at `/create` but currently displays a placeholder page.
*   **Planned functionality:** Generating clean, compilable LaTeX code from scratch using natural language prompts.

### 3. Quality Analysis (New)
**Status:** Functional (v1 - Text & Vision Support)

This feature extends the system's capabilities beyond compilation errors, offering suggestions to improve the document's language, style, and visual layout.

#### Core Capabilities
1.  **Multi-Modal Analysis**:
    *   **Text Analysis**: Uses LLMs (`gemini-2.5-flash`) to detect spelling, grammar, and phrasing issues.
    *   **Vision Analysis**: Rasterizes PDF pages to images (using Ghostscript) and uses Vision LLMs to detect layout issues (e.g., bad whitespace, overflowing floats).
2.  **Graceful Degradation**: If visual tools (`gs`) are missing, the system falls back to text-only analysis without crashing.
3.  **Unified Diagnostics**: Quality suggestions appear in the same Diagnostics Panel as errors, tagged with their source ("Text" or "Vision").

#### Technical Workflow
1.  **Trigger**: "Improve Quality" button in Repair Mode (only available after successful compilation).
2.  **API Layer (`api/quality/route.ts`)**:
    *   **Orchestration**: Compiles PDF -> Rasterizes to Images -> calls AI.
    *   **Rasterization**: Replaced `pdftoppm` with `gs` (Ghostscript) for Docker compatibility (`texlive/texlive` image).
3.  **AI Engine**:
    *   **Parallel Execution**: Runs Text and Vision analysis prompts concurrently.
    *   **Prompts**: Dedicated `QUALITY_TEXT_PROMPT` and `QUALITY_VISION_PROMPT` in `ai-fix-engine.ts`.

## Architecture & Tech Stack

*   **Frontend Framework:** Next.js 16.1.4 (App Router)
*   **Language:** TypeScript
*   **Styling:** Tailwind CSS, `lucide-react`.
*   **Editor:** `@monaco-editor/react` (Supports multi-file switching).
*   **AI Integration:** `@google/generative-ai` SDK (Gemini 2.0 Flash).
*   **Compilation Infrastructure:** Docker (`texlive/texlive`).
*   **State Management:** React `useState` + `localStorage` for VFS.

## Key Components & Files

### Core Logic (`src/lib/`)
*   **`fix-engine.ts`** *(Significantly Refactored)*:
    *   The brain of the operation. Contains the heuristic rules database.
    *   **Key Function**: `generateDiagnostics(code, errors, files)`.
*   **`latex-context.ts`** *(New)*:
    *   Provides `getSemanticZone(line)` and `isUserContent(line)`.
    *   Used to gate risky fixes.
*   **`repair-types.ts`** *(Updated)*:
    *   **Interface**:
        ```typescript
        interface RepairOption {
          id: string;
          type: "apply" | "explain_only";
          semanticRisk: "none" | "low" | "medium" | "high";
          resolves?: string[];
          mayIntroduce?: string[];
          changes?: { range: FixRange, text: string }[];
        }
        ```
*   **`ai-fix-engine.ts`**:
    *   Prompt engineering for Gemini. Updated to support the new JSON schema.

### UI Components (`src/components/`)
*   **`diagnostics-panel.tsx`**:
    *   Displays the "Cluster Cards" and "Diagnostic Cards".
    *   Logic for rendering Risk Badges and handling "Explain Only" interactions.
*   **`file-explorer.tsx`**: 
    *   Full-featured file tree with drag-and-drop, context menus, and inline editing.
*   **`editor-diff-view.tsx`**: Wraps Monaco Diff Editor for safe previews.

## Recent Refactoring Log (Jan 29-Feb 01, 2026)

### Features Added
*   **Reasoning Engine**: Switched from simple regex-fix to Context+Risk architecture.
*   **Project Awareness**: Added ability to resolve missing files by searching the VFS.
*   **Semantic Safety**: Added `LatexContext` to prevent risky fixes in the Preamble.
*   **UI Overhaul**: Added Risk Badges, Reasoning text ("Safe because..."), and "Explain Only" support.
*   **Quality Analysis**: Implemented full stack flow for "Improve Quality" (Backend, AI, Frontend). Included Vision analysis via generic PDF rasterization.

### Bugs Fixed
*   **API Crash**: Fixed `api/repair/route.ts` failing due to reading `request.json()` twice.
*   **Invisible Previews**: Fixed `fix-engine.ts` generating invalid ranges for "File not found" errors (missing line numbers). Added logic to scan file content to locate the `\includegraphics` call.
*   **AI Protocol mismatch**: Updated Gemini system prompts to match the new `RepairOption` TypeScript interface.
*   **Docker Dependency**: Switched PDF rasterizer from `pdftoppm` to `ghostscript` (`gs`) to resolve "command not found" errors in the `texlive` container.
*   **Syntax Fixes**: Resolved template literal escaping issues in `ai-fix-engine.ts`.

## Dependencies
*   **Docker**: Required for compilation.
*   **Google API Key**: Required for AI features (`GOOGLE_API_KEY` in `.env`).

## Future Work / Known Limitations
1.  **Streaming**: Currently, the process is synchronous.
2.  **AI Latency**: Full AI analysis can take a few seconds; we currently use a loading spinner.
3.  **Complex Projects**: Fully supported with virtual file system (VFS has been tested).
