"use client";

import { useState, useEffect, useMemo, useRef } from "react";
// import { CompileOutputPanel } from "@/components/compile-output-panel";
import type { LatexError } from "@/lib/latex-parser";
import { FileExplorer } from "@/components/file-explorer";
// import type { ProposedFix } from "@/lib/fix-engine"; 
import { cn } from "@/lib/utils";
import { Loader2, Play, Download, ZoomIn, ZoomOut, ArrowLeft, Wand2, CheckCheck, Columns, Columns2, XCircle, Sparkles } from "lucide-react";
import Link from "next/link";
// import { RepairProgress, type RepairStep } from "@/components/repair-progress";
import { InteractiveDiffSidebar } from "@/components/interactive-diff-sidebar";
import { EditorDiffView } from "@/components/editor-diff-view";
import Editor, { useMonaco, DiffEditor } from "@monaco-editor/react";
import { diffLines, Change } from "diff";
import { DiagnosticsPanel } from "@/components/diagnostics-panel";
import type { DiagnosticItem, DiagnosticCluster, ChangePlan, FixGroup } from "@/lib/repair-types";
import { clusterDiagnostics } from "@/lib/clustering-engine";
import { useVirtualFileSystem, type FileNode, type VirtualFile } from "@/hooks/use-virtual-fs";
import { useShortcuts } from "@/hooks/use-shortcuts";
import { QuickSwitcher } from "@/components/quick-switcher";
import { Panel, Group as PanelGroup, Separator as PanelResizeHandle } from "react-resizable-panels";

export default function RepairPage() {
  const { files, fileTree, actions, getApiPayload } = useVirtualFileSystem([
      {
          path: "main.tex",
          type: "file",
          content: `\\documentclass{article}
\\begin{document}
Let's do $\\alpha$ and then $\\beta$. % This breaks
\\end{document}`
      }
  ]);
  
  // States
  const [status, setStatus] = useState<"idle" | "compiling" | "analyzing" | "complete" >("idle");
  // const [diagnostics, setDiagnostics] = useState<(DiagnosticItem | DiagnosticCluster)[]>([]); // OLD
  const [changePlan, setChangePlan] = useState<ChangePlan | null>(null); // NEW

  const [pdf, setPdf] = useState<string | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  
  const [activeFileId, setActiveFileId] = useState<string>("main.tex");
  // Independent selection state for the explorer (highlighting)
  const [explorerSelection, setExplorerSelection] = useState<Set<string>>(new Set(["main.tex"]));
  const [showSwitcher, setShowSwitcher] = useState(false);
  const [pdfZoom, setPdfZoom] = useState(100); // Percentage for simple iframe zoom
  const [isSafari, setIsSafari] = useState(false);
  const [selectedReviewIds, setSelectedReviewIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes('safari') && !ua.includes('chrome') && !ua.includes('chromium')) {
        setIsSafari(true);
    }
  }, []);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Undo Snapshot
  const [undoSnapshot, setUndoSnapshot] = useState<Record<string, VirtualFile> | null>(null);

  const editorRef = useRef<any>(null);
  const fileExplorerRef = useRef<any>(null); // For imperative shortcuts
  const monaco = useMonaco();

  // Computed: Current File Content & Language
  const activeFile = files[activeFileId];
  const isImage = activeFileId.endsWith(".png") || activeFileId.endsWith(".jpg") || activeFileId.endsWith(".jpeg") || activeFileId.endsWith(".gif");
  
  const currentContent = activeFile?.content || "";
  
  // Update VFS when editing auxiliary files
  // Update VFS when editing
  const handleEditorChange = (value: string | undefined) => {
      if (value !== undefined) {
          actions.addFile(activeFileId, value);
      }
  };

  // Sync Diagnostics to Editor Markers (derived from Plan)
  useEffect(() => {
      if (!monaco || !editorRef.current) return;
      
      const model = editorRef.current.getModel();
      if (!model) return;

      const markers: any[] = [];
      
      // Flatten plan into diagnostics for markers
      if (changePlan) {
          const allGroups = [...changePlan.safe_fixes, ...changePlan.approval_required];
          allGroups.forEach(group => {
              group.edits.forEach(item => {
                  const line = item.error.line || 1;
                  markers.push({
                      startLineNumber: line,
                      startColumn: 1,
                      endLineNumber: line,
                      endColumn: model.getLineContent(line).length + 1,
                      message: group.title + ": " + item.error.message,
                      severity: item.error.type === "error" ? 8 : 4, 
                      source: "LatexPilot"
                  });
              });
          });
          
          // Also observations
          changePlan.observations.forEach(item => {
               // Vision observations might not have lines, check
               if (item.source === "vision") return;
               const line = item.error.line || 1;
                markers.push({
                      startLineNumber: line,
                      startColumn: 1,
                      endLineNumber: line,
                      endColumn: model.getLineContent(line).length + 1,
                      message: "[Observation] " + item.intent,
                      severity: 2, // Info
                      source: "LatexPilot"
                  });
          });
      }

      monaco.editor.setModelMarkers(model, "owner", markers);

  }, [changePlan, monaco]);

  // 1. Simple Compile (PDF Only)
  const handleCompile = async () => {
    if (!currentContent.trim()) return;
    setStatus("compiling");
    setPdf(null);
    
    // Ensure main.tex is in the payload if we are compiling an auxiliary file
    // Now that keys are just file paths, getApiPayload returns everything including main.tex
    // But we might need to ensure main.tex exists if users deleted it?
    // The VFS logic handles existence.
    const payloadFiles = getApiPayload();

    try {
      const response = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
            latex: currentContent,
            files: payloadFiles,
            rootFile: activeFileId 
        }),
      });
      const data = await response.json();
      
      if (data.pdf) setPdf(data.pdf);
      
      // We still update diagnostics (basic ones) so user knows if compile failed
      // but we don't open the panel or run AI
      if (data.errors && data.errors.length > 0) {
         // Create a synthetic plan for basic compile errors
         const basicDiagnostics: DiagnosticItem[] = data.errors.map((e: LatexError, i: number) => ({
             id: `basic_${i}`,
             error: e,
             intent: "Compilation Error",
             options: []
         }));
         
         // Minimal plan wrapper
         setChangePlan({
             id: "compile_err_plan",
             status: "draft",
             summary: "Compilation failed. See editor markers.",
             safe_fixes: [],
             approval_required: basicDiagnostics.map(d => ({
                 id: `group_${d.id}`,
                 title: "Compilation Error",
                 scope: "syntax",
                 origin: "heuristic",
                 safe: false,
                 confidence: 1,
                 edits: [d]
             })),
             observations: []
         });
         setIsPanelOpen(true);
      } else {
         setChangePlan(null);
         setIsPanelOpen(false);
      }
    } catch (e) {
        console.error(e);
    } finally {
        setStatus("complete");
    }
  };

  // 2. Full Analyze (Diagnostics + AI)
  const handleAnalyze = async () => {
    if (!currentContent.trim()) return;
    
    setStatus("analyzing"); // Keeps loading state active
    setIsPanelOpen(true);
    setChangePlan(null); 
    // We don't reset PDF here, preserving context if they just compiled

    const payloadFiles = getApiPayload();

    try {
      // Step A: Compile to get errors
      const response = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
            latex: currentContent, 
            files: payloadFiles,
            rootFile: activeFileId 
        }),
      });
      const data = await response.json();
      
      // Update PDF if available (nice side effect)
      if (data.pdf) setPdf(data.pdf);
      
      // Step B: AI Repair (if errors exist)
      if (data.errors && data.errors.length > 0) {
        try {
            const repairRes = await fetch("/api/repair", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ latex: currentContent, errors: data.errors, files: payloadFiles }),
            });
            const repairData = await repairRes.json();
            
            if (repairData.plan) {
                setChangePlan(repairData.plan);
            } else {
                // Fallback or empty
                 setChangePlan(null);
            }
            
        } catch (repairErr) {
            console.error("Repair API failed", repairErr);
            setChangePlan({
                id: "repair_err",
                status: "draft",
                summary: "Repair service unavailable.",
                safe_fixes: [],
                approval_required: [],
                observations: [{
                    id: "sys_err", intent: "System Error", 
                    error: { message: "Repair service unavailable", type: "error" },
                    options: []
                }]
            });
        }
      } else {
        setChangePlan(null);
      }
    } catch (e) {
      console.error(e);
      setChangePlan({
          id: "conn_err",
          status: "draft",
          summary: "Connection failed.",
          safe_fixes: [],
          approval_required: [],
          observations: [{ id: "conn_err_item", intent: "Connection Error", error: { message: "Network error", type: "error" }, options: [] }]
      });
    } finally {
        // ONLY now set complete, ensuring buffer stays during both steps
        setStatus("complete");
    }
  };

  // 3. Quality Analysis (New)
  const handleQualityAnalysis = async () => {
    if (!currentContent.trim()) return;

    setStatus("analyzing");
    setIsPanelOpen(true);
    setChangePlan(null);

    const payloadFiles = getApiPayload();

    try {
        const response = await fetch("/api/quality", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
                latex: currentContent,
                files: payloadFiles,
                rootFile: activeFileId
            }),
        });
        const data = await response.json();

        if (data.status === "issues_found" && data.diagnostics) {
             // Wrap quality diagnostics in a simple Plan
             // TODO: Move this to a "generateQualityPlan" function later
             const items = data.diagnostics as DiagnosticItem[];
             setChangePlan({
                id: "quality_plan",
                status: "draft",
                summary: "Quality analysis found potential improvements.",
                safe_fixes: [],
                approval_required: items.map((d: DiagnosticItem) => ({
                    id: `q_group_${d.id}`,
                    title: d.intent,
                    scope: d.source === "vision" ? "layout" : "style",
                    origin: d.source === "vision" ? "ai-vision" : "ai-text",
                    safe: false, 
                    confidence: 0.7,
                    edits: [d]
                })),
                observations: []
             });
        } else if (data.status === "clean") {
             setChangePlan(null);
        }

    } catch (e: any) {
        console.error("Quality Analysis failed", e);
        setChangePlan({
             id: "quality_plan_error",
             status: "draft",
             summary: "Quality analysis unavailable: API limits reached.",
             safe_fixes: [],
             approval_required: [],
             observations: [{ 
                 id: "sys_err", 
                 intent: "Service Error", 
                 error: { message: "The Gemini AI model is currently experiencing high demand (503 Service Unavailable). Please try again in a moment.", type: "error" }, 
                 options: [] 
             }]
        });
    } finally {
        setStatus("complete");
    }
  };

  // ... (selection handlers unchanged) ...

  // --- Plan Application Logic ---

  const handleApplyPlan = (selectedReviewIds: string[]) => {
      if (!changePlan) return;

      // 1. Snapshot current state for Undo
      const contentSnapshot: Record<string, VirtualFile> = {};
      Object.keys(files).forEach(k => {
          contentSnapshot[k] = files[k];
      });
      setUndoSnapshot(contentSnapshot);

      // 2. Gather All Changes
      const changesToApply: { range: {startLine: number, endLine: number}, text: string, type: string, file?: string }[] = [];
      
      // Auto-include Safe Fixes
      changePlan.safe_fixes.forEach(group => {
          // Flatten edits. For MVP assume edits are for active file or handled by VFS if multi-file support added later.
          // Currently our diagnostics (heuristic/AI) are mostly single-file or contextual.
          // AI fix engine returns line numbers. 
          // We assume they apply to `activeFileId` unless we track file in diagnostic.
          // The current `DiagnosticItem` doesn't strictly have `file` field, it assumes context.
          // RepairPage passes `currentContent` (active file). So repairs are for active file.
          
          group.edits.forEach(edit => {
             const opt = edit.options[0]; // Take recommended/first option for safe fixes
             if (opt?.changes) {
                 changesToApply.push(...opt.changes.map(c => ({...c, file: activeFileId})));
             }
          });
      });

      // Include Selected Review Items
      const reviewSet = new Set(selectedReviewIds);
      changePlan.approval_required.forEach(group => {
           if (reviewSet.has(group.id)) {
                group.edits.forEach(edit => {
                    const opt = edit.options[0]; 
                    if (opt?.changes) {
                        changesToApply.push(...opt.changes.map(c => ({...c, file: activeFileId})));
                    }
                });
           }
      });

      // Helper function to apply changes (shared with preview)
      const newContent = applyChangesToContent(currentContent, changesToApply);

      actions.addFile(activeFileId, newContent);

      // 4. Update Plan Status
      setChangePlan({ ...changePlan, status: "applied" });
  };

  const applyChangesToContent = (content: string, changes: any[]) => {
      const lines = content.split('\n');
      const validChanges = changes.filter(c => c && c.range && typeof c.range.startLine === 'number');
      const sorted = validChanges.sort((a, b) => b.range.startLine - a.range.startLine);

      sorted.forEach(change => {
          const start = Math.max(0, change.range.startLine - 1);
          if (change.type === "insert") {
              lines.splice(start, 0, change.text);
          } else if (change.type === "replace") {
              const count = change.range.endLine - change.range.startLine + 1;
              lines.splice(start, count, change.text);
          } else if (change.type === "delete") {
              const count = change.range.endLine - change.range.startLine + 1;
              lines.splice(start, count);
          }
      });
      return lines.join('\n');
  };

  const previewContent = useMemo(() => {
      if (!changePlan || changePlan.status === "applied") return currentContent;

      const changesToApply: any[] = [];
      
      changePlan.safe_fixes.forEach(group => {
          group.edits.forEach(edit => {
             const opt = edit.options[0];
             if (opt?.changes) changesToApply.push(...opt.changes);
          });
      });

      selectedReviewIds.forEach(id => {
          const group = changePlan.approval_required.find(g => g.id === id);
          if (group) {
              group.edits.forEach(edit => {
                  const opt = edit.options[0];
                  if (opt?.changes) changesToApply.push(...opt.changes);
              });
          }
      });

      if (changesToApply.length === 0) return currentContent;
      return applyChangesToContent(currentContent, changesToApply);
  }, [changePlan, currentContent, selectedReviewIds]);

  const handleUndoPlan = () => {
      if (!undoSnapshot) return;

      // Restore all files with correct types
      Object.keys(undoSnapshot).forEach(path => {
          const item = undoSnapshot[path];
          if (item.type === 'file') {
              actions.addFile(path, item.content || "");
          } else {
              actions.createFolder(path);
          }
      });

      setUndoSnapshot(null);
      
      if (changePlan) {
          setChangePlan({ ...changePlan, status: "approved" }); // Revert status so they can try again
      }
  };


  // File Upload Handler
  const handleFiles = (fileList: FileList) => {
      if (!fileList.length) return;
      
      Array.from(fileList).forEach(file => {
          const reader = new FileReader();
          const isText = file.name.endsWith(".tex") || file.name.endsWith(".bib") || file.name.endsWith(".sty") || file.name.endsWith(".cls") || file.name.endsWith(".txt");
          
          const relPath = file.webkitRelativePath || file.name;
          const path = relPath.startsWith("/") ? relPath.slice(1) : relPath;

          if (files[path] && !window.confirm(`File "${path}" already exists. Overwrite?`)) {
              return;
          }

          reader.onload = (ev) => {
              const content = ev.target?.result as string;
              actions.addFile(path, content);
          };

          if (isText) {
              reader.readAsText(file);
          } else {
              reader.readAsDataURL(file);
          }
      });
  };


  // --- Keyboard Shortcuts ---
  const allFilesList = useMemo(() => {
     const list: FileNode[] = [];
     const traverse = (nodes: FileNode[]) => {
            nodes.forEach(n => {
                list.push(n);
                if (n.children) traverse(n.children);
            });
     };
     traverse(fileTree);
     return list;
  }, [fileTree]);

  useShortcuts({
      onCompile: () => {
          if (status === 'idle' || status === 'complete') {
             setToastMessage("Compiling...");
             setTimeout(() => setToastMessage(null), 2000);
             handleCompile();
          } else {
             setToastMessage("Already compiling...");
             setTimeout(() => setToastMessage(null), 2000);
          }
      },
      onQuickSwitcher: () => setShowSwitcher(prev => !prev),
      onNewFile: () => {
           // For now, just focus the existing explorer input logic? 
           // Or we need a way to trigger "create new file" action from here.
           // Since creating state is internal to FileExplorer, we can't easily trigger it externally 
           // WITHOUT lifting that state up or using a ref/imperative handle.
           // Given time constraints, I will skip imperative trigger for now or rely on user using UI for creation,
           // OR add a ref to FileExplorer to expose startCreate?
           // Let's rely on standard UI or just basic alert "Use sidebar to create".
           // Ideally: Refactor FileExplorer to expose `startCreate`.
           if (fileExplorerRef.current) {
               fileExplorerRef.current.triggerNewFile();
           }
      },
      onCloseFile: () => {
           // "Close Tab" visual. We don't really close files, just clear active?
           // Or switch to main.tex?
           setActiveFileId(""); // Clears editor?
      },
      onZoomIn: () => setPdfZoom(z => Math.min(z + 10, 200)),
      onZoomOut: () => setPdfZoom(z => Math.max(z - 10, 50)),
      onZoomReset: () => setPdfZoom(100)
  });


  return (
    <div className="flex h-screen w-full bg-background overflow-hidden font-sans relative">
      <QuickSwitcher 
         isOpen={showSwitcher} 
         onClose={() => setShowSwitcher(false)} 
         files={allFilesList}
         onSelect={setActiveFileId}
      />
      {toastMessage && (
          <div className="fixed top-4 right-4 z-[100] bg-zinc-800 text-white px-4 py-2 rounded shadow-lg border border-white/10 animate-in fade-in slide-in-from-top-2">
              {toastMessage}
          </div>
      )}

      <PanelGroup orientation="horizontal">
          <Panel defaultSize="20" minSize="10" maxSize="30" className="bg-[#0b0c0f]">
            <FileExplorer 
                ref={fileExplorerRef}
                fileTree={fileTree}
                selectedFileIds={explorerSelection}
                onSelect={setExplorerSelection}
                onOpenFile={setActiveFileId}
                onToggleFolder={actions.toggleFolder}
                onUpload={handleFiles}
                onCreateFile={(path) => {
                    actions.addFile(path);
                    setExplorerSelection(new Set([path]));
                    setActiveFileId(path);
                }}
                onCreateFolder={actions.createFolder}
                onRename={actions.renameNode}
                onDelete={(paths) => {
                    paths.forEach(p => actions.deleteNode(p));
                    if (paths.includes(activeFileId)) setActiveFileId("main.tex");
                    const newSel = new Set(explorerSelection);
                    paths.forEach(p => newSel.delete(p));
                    setExplorerSelection(newSel);
                }}
            />
          </Panel>

          <PanelResizeHandle className="w-1 bg-border/50 hover:bg-indigo-500/50 active:bg-indigo-500 transition-colors cursor-col-resize z-50 relative" />

          <Panel defaultSize="80">
              <div className="flex flex-col relative h-full min-w-0 bg-[#0f1115]">
                <header className="h-14 border-b border-border flex items-center justify-between px-4 bg-muted/10 shrink-0">
                    <div className="flex items-center gap-4">
                         <Link href="/" className="text-muted-foreground hover:text-foreground transition-colors mr-2">
                            <ArrowLeft className="h-4 w-4" />
                         </Link>
                         <span className="font-semibold text-sm">
                            {activeFileId}
                         </span>
                    </div>
                    
                     <div className="flex items-center gap-2">
                        <button
                            onClick={handleCompile}
                            disabled={status === "compiling" || status === "analyzing"}
                            className="flex items-center gap-2 px-3 py-1.5 bg-[#1c1c1c] hover:bg-[#2a2a2a] active:scale-95 text-white text-xs font-medium rounded border border-white/10 transition-all disabled:opacity-50"
                        >
                          {status === "compiling" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                          Compile PDF ({activeFileId})
                        </button>

                        <button
                            onClick={handleAnalyze}
                            disabled={status === "compiling" || status === "analyzing"}
                            className="flex items-center gap-2 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white text-xs font-medium rounded transition-all shadow-lg shadow-indigo-500/20 disabled:opacity-50"
                        >
                           {status === "analyzing" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                           Run Diagnostics
                        </button>

                        <button
                            onClick={handleQualityAnalysis}
                            disabled={status === "compiling" || status === "analyzing"}
                            className="flex items-center gap-2 px-3 py-1.5 bg-gradient-to-r from-amber-500/10 to-orange-500/10 hover:from-amber-500/20 hover:to-orange-500/20 active:scale-95 text-amber-200 text-xs font-medium rounded border border-amber-500/20 transition-all disabled:opacity-50"
                        >
                            {status === "analyzing" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-amber-400" />}
                            Improve Quality
                        </button>
                     </div>

                    <div className="flex items-center gap-2 text-muted-foreground">
                         {!isSafari && (
                             <>
                                 <button className="p-2 hover:bg-accent rounded transition-colors" onClick={() => setPdfZoom(z => Math.max(z - 10, 50))} title="Zoom Out"><ZoomOut className="h-4 w-4" /></button>
                                 <button className="p-2 hover:bg-accent rounded transition-colors" onClick={() => setPdfZoom(z => Math.min(z + 10, 200))} title="Zoom In"><ZoomIn className="h-4 w-4" /></button>
                             </>
                         )}
                         <button className="p-2 hover:bg-accent rounded transition-colors" onClick={() => {
                             if (pdf) {
                                 const link = document.createElement("a");
                                 link.href = pdf;
                                 link.download = activeFileId.endsWith(".tex") ? activeFileId.replace(".tex", ".pdf") : "document.pdf";
                                 link.click();
                             }
                         }} title="Download PDF"><Download className="h-4 w-4" /></button>
                    </div>
                </header>

                <PanelGroup orientation="vertical" className="flex-1">
                    <Panel defaultSize={isPanelOpen ? "70" : "100"} className="flex overflow-hidden">
                        <PanelGroup orientation="horizontal">
                            <Panel defaultSize="50" minSize="20" className="relative flex flex-col border-r border-border bg-[#0f1115]">
                                 {isImage ? (
                                     <div className="flex-1 flex flex-col items-center justify-center bg-[#0d0e11] p-8">
                                         <div className="max-w-full max-h-full border border-white/10 bg-[url('/grid-pixel.png')] p-1 rounded">
                                             {/* eslint-disable-next-line @next/next/no-img-element */}
                                             <img src={currentContent} alt={activeFileId} className="max-w-full max-h-[60vh] object-contain" />
                                         </div>
                                         <p className="mt-4 text-xs text-muted-foreground">{activeFileId}</p>
                                     </div>
                                 ) : previewContent !== currentContent ? (
                                    <DiffEditor
                                        height="100%"
                                        original={currentContent}
                                        modified={previewContent}
                                        language={activeFileId.endsWith(".bib") ? "bibtex" : "latex"}
                                        theme="vs-dark"
                                        onMount={(editor) => { editorRef.current = editor.getModifiedEditor(); }}
                                        options={{
                                            minimap: { enabled: false },
                                            fontSize: 13,
                                            padding: { top: 16 },
                                            lineNumbers: "on",
                                            scrollBeyondLastLine: false,
                                            automaticLayout: true,
                                            fontFamily: "JetBrains Mono, monospace",
                                            renderSideBySide: false, // Inline diff
                                            readOnly: true
                                        }}
                                    />
                                 ) : (
                                    <Editor
                                        height="100%"
                                        defaultLanguage="latex"
                                        path={activeFileId}
                                        language={activeFileId.endsWith(".bib") ? "bibtex" : "latex"}
                                        theme="vs-dark"
                                        value={currentContent}
                                        onChange={handleEditorChange}
                                        onMount={(editor) => { editorRef.current = editor; }}
                                        options={{
                                            minimap: { enabled: false },
                                            fontSize: 13,
                                            padding: { top: 16 },
                                            lineNumbers: "on",
                                            scrollBeyondLastLine: false,
                                            automaticLayout: true,
                                            fontFamily: "JetBrains Mono, monospace"
                                        }}
                                    />
                                 )}
                            </Panel>
                            
                            <PanelResizeHandle className="w-1 bg-border/50 hover:bg-indigo-500/50 active:bg-indigo-500 transition-colors cursor-col-resize z-50 relative" />

                            <Panel defaultSize="50" minSize="20" className="bg-black/40 relative flex items-center justify-center overflow-auto">
                                 {pdf ? (
                                     <div className="h-full w-full flex justify-center bg-white relative">
                                        <iframe 
                                            key={pdfZoom} 
                                            src={`${pdf}#toolbar=0&zoom=${pdfZoom}`} 
                                            className="w-full h-full border-none absolute inset-0" 
                                            title="PDF Preview" 
                                        />
                                    </div>
                                 ) : (
                                    <div className="text-center text-muted-foreground/40 flex flex-col items-center gap-3">
                                        <Download className="w-12 h-12 opacity-20" />
                                        <p className="text-sm font-medium">No PDF available. Compile to view.</p>
                                    </div>
                                 )}
                            </Panel>
                        </PanelGroup>
                    </Panel>

                    {isPanelOpen && (
                        <>
                            <PanelResizeHandle className="h-1 bg-border/50 hover:bg-indigo-500/50 active:bg-indigo-500 transition-colors cursor-row-resize z-50 relative" />
                            <Panel defaultSize="30" minSize="15" maxSize="60" className="bg-[#0f1115] shadow-[0_-8px_30px_rgb(0,0,0,0.12)]">
                                <DiagnosticsPanel 
                                     plan={changePlan}
                                     onApplyPlan={handleApplyPlan}
                                     onUndoPlan={handleUndoPlan}
                                     onToggle={() => setIsPanelOpen(!isPanelOpen)}
                                     isOpen={isPanelOpen}
                                     isLoading={status === "analyzing"}
                                     selectedReviewIds={selectedReviewIds}
                                     onSelectionChange={setSelectedReviewIds}
                                />
                            </Panel>
                        </>
                    )}
                </PanelGroup>

                {!isPanelOpen && (
                    <div className="h-12 shrink-0 border-t border-white/5 relative z-40 bg-[#0f1115]">
                        <DiagnosticsPanel 
                             plan={changePlan}
                             onApplyPlan={handleApplyPlan}
                             onUndoPlan={handleUndoPlan}
                             onToggle={() => setIsPanelOpen(!isPanelOpen)}
                             isOpen={isPanelOpen}
                             isLoading={status === "analyzing"}
                             selectedReviewIds={selectedReviewIds}
                             onSelectionChange={setSelectedReviewIds}
                        />
                    </div>
                )}
              </div>
          </Panel>
      </PanelGroup>
    </div>
  );
}
