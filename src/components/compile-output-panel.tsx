"use client";

import { AlertCircle, CheckCircle, Terminal, X, ChevronDown, ChevronUp, Wand2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProposedFix } from "@/lib/fix-engine";
import type { LatexError } from "@/lib/latex-parser";

interface CompileOutputPanelProps {
  errors: LatexError[];
  fixes: ProposedFix[];
  status: "idle" | "analyzing" | "complete";
  onImprove?: () => void;
  onApplyFix: (fix: ProposedFix) => void;
  isOpen: boolean;
  onToggle: () => void;
}

function FixCard({ fix, onApply }: { fix: ProposedFix; onApply: () => void }) {
  return (
    <div className="flex items-center justify-between p-3 rounded border border-blue-500/20 bg-blue-500/5 hover:bg-blue-500/10 transition-colors">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
            <Wand2 className="h-3 w-3 text-blue-400" />
            <span className="text-sm font-medium text-blue-100">{fix.description}</span>
        </div>
        <div className="pl-5 text-xs text-muted-foreground font-mono">
            {fix.type === "insert" ? "Insert" : "Replace"} at Line {fix.range.startLine}
        </div>
      </div>
      <button
          onClick={onApply}
          className="text-xs px-3 py-1.5 rounded bg-blue-600 text-white hover:bg-blue-500 transition-colors"
      >
          Apply Fix
      </button>
    </div>
  );
}

export function CompileOutputPanel({ errors, fixes, status, onApplyFix, isOpen, onToggle, onImprove }: CompileOutputPanelProps) {
  // Calculate summary counts
  const errorCount = errors.filter(e => e.type === 'error').length;
  const fixCount = fixes.length;
  
  const missingAssets = errors.filter(e => e.category === "missing_asset");
  const otherErrors = errors.filter(e => e.category !== "missing_asset");

  return (
    <div 
        className={cn(
            "flex flex-col border-t border-border bg-card transition-all duration-300 ease-in-out absolute bottom-0 left-0 right-0 z-10 shadow-[0_-5px_10px_rgba(0,0,0,0.2)]",
            isOpen ? "h-80" : "h-10"
        )}
    >
      {/* Header / Tab Bar */}
      <div 
        className="flex h-10 shrink-0 items-center justify-between px-4 bg-muted/30 cursor-pointer hover:bg-muted/50 border-b border-border"
        onClick={onToggle}
      >
        <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 font-medium text-sm">
                <Terminal className="h-4 w-4" />
                <span>Compile Output</span>
            </div>
            
            {status === "complete" && (
                <div className="flex items-center gap-3 text-xs">
                    <span className={cn(errorCount > 0 ? "text-red-400" : "text-muted-foreground")}>
                        {errorCount} Errors
                    </span>
                    {fixCount > 0 && (
                        <span className="flex items-center gap-1 text-blue-400 font-semibold bg-blue-500/10 px-2 py-0.5 rounded-full">
                            <Wand2 className="h-3 w-3" /> {fixCount} Suggested Fixes
                        </span>
                    )}
                     {errorCount === 0 && (
                        <div className="flex items-center gap-3">
                            <span className="text-green-400">Success</span>
                            {onImprove && (
                                <button 
                                    onClick={(e) => { e.stopPropagation(); onImprove(); }}
                                    className="flex items-center gap-1.5 text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 px-2 py-1 rounded transition-colors border border-indigo-500/20"
                                >
                                    <Wand2 className="h-3 w-3" />
                                    <span>Improve Quality</span>
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
        
        {isOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronUp className="h-4 w-4 text-muted-foreground" />}
      </div>

      {/* Content Area */}
      {isOpen && (
        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            {status === "idle" && (
                <div className="flex h-full items-center justify-center text-muted-foreground text-sm">
                    No compilation logs yet.
                </div>
            )}
             {status === "analyzing" && (
                <div className="flex h-full items-center justify-center text-muted-foreground text-sm gap-2">
                     <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                     Compiling document...
                </div>
            )}

            {status === "complete" && (
                <div className="space-y-6 max-w-4xl mx-auto">
                    
                    {/* Missing Assets Alert - NEW */}
                    {missingAssets.length > 0 && (
                        <div className="mb-4 p-4 rounded-lg bg-orange-900/10 border border-orange-500/20">
                            <h4 className="text-sm font-semibold text-orange-400 flex items-center gap-2 mb-2">
                                <AlertCircle className="h-4 w-4" />
                                Missing Files Detected
                            </h4>
                            <p className="text-xs text-muted-foreground mb-3">
                                The compiler cannot find the following files. Please upload them to your project via the sidebar or fix the paths in your code.
                                <br/><span className="opacity-70 italic">Auto-Repair cannot fix missing files.</span>
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {missingAssets.map((err, i) => (
                                    <span key={i} className="text-xs font-mono text-orange-300 bg-black/40 px-2 py-1 rounded border border-orange-500/10">
                                        {err.missingFile || "Unknown file"}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                     {/* Fixes Section */}
                    {fixes.length > 0 && (
                        <div className="space-y-3">
                            <h4 className="text-xs font-semibold uppercase tracking-wider text-blue-400">Recommended Actions</h4>
                            <div className="grid gap-2">
                                {fixes.map((fix) => (
                                    <FixCard key={fix.id} fix={fix} onApply={() => onApplyFix(fix)} />
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Errors List */}
                    {otherErrors.length > 0 ? (
                        <div className="space-y-2">
                            <h4 className="text-xs font-semibold uppercase tracking-wider text-red-400">Error Log</h4>
                            {otherErrors.map((err, idx) => (
                                <div key={idx} className="flex gap-3 p-2 rounded hover:bg-muted/50 text-sm font-mono text-red-300/90 break-all border border-transparent hover:border-border">
                                    <span className="shrink-0 w-16 text-muted-foreground">Line {err.line || "-"}</span>
                                    <span>{err.message}</span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        missingAssets.length === 0 && (
                            <div className="flex items-center gap-2 text-green-400 p-4 border border-green-500/20 bg-green-500/5 rounded">
                                <CheckCircle className="h-5 w-5" />
                                <span className="font-medium">Compilation successful! No issues found.</span>
                            </div>
                        )
                    )}
                </div>
            )}
        </div>
      )}
    </div>
  );
}
