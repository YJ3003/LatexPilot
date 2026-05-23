"use client";

import { AlertCircle, CheckCircle, Terminal, Wand2, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProposedFix } from "@/lib/fix-engine";

export interface LatexError {
  line?: number;
  message: string;
  type: "error" | "warning";
}

interface MissionPanelProps {
  errors: LatexError[];
  fixes: ProposedFix[];
  status: "idle" | "analyzing" | "complete";
  pdf?: string | null;
  onApplyFix: (fix: ProposedFix) => void;
}

function FixCard({ fix, onApply }: { fix: ProposedFix; onApply: () => void }) {
  return (
    <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-4 transition-all animate-in fade-in zoom-in-95">
      <div className="mb-3 flex items-start gap-3">
        <Wand2 className="h-4 w-4 text-blue-400 mt-1 shrink-0" />
        <div>
          <h4 className="text-sm font-medium text-blue-100">{fix.description}</h4>
          <p className="text-xs text-blue-300/70 mt-0.5">
             {fix.range.startLine > fix.range.endLine 
                ? `Insert at Line ${fix.range.startLine}` 
                : `Line ${fix.range.startLine} - ${fix.range.endLine}`}
          </p>
        </div>
      </div>
      
      <div className="mb-4 rounded bg-black/50 p-3 font-mono text-xs">
        {/* Simple Diff View */}
        {fix.type === "replace" && (
            <div className="text-red-400 line-through opacity-70 mb-1">
                {/* We don't have original text easily available here for display without passing it, 
                    but verifying user intent via description is usually enough for MVP. 
                    Ideally we pass original snippet. */}
                {/* [Original Line] */} 
            </div>
        )}
        <div className="text-green-400 flex gap-2">
            <span className="select-none opacity-50">+</span>
            <pre className="whitespace-pre-wrap">{fix.replacementText}</pre>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          onClick={onApply}
          className="flex-1 rounded bg-blue-600/20 px-3 py-2 text-xs font-medium text-blue-400 hover:bg-blue-600/30 transition-colors"
        >
          Accept Fix
        </button>
      </div>
    </div>
  );
}

export function MissionPanel({ errors, fixes, status, onApplyFix }: MissionPanelProps) {
  return (
    <div className="w-full rounded-xl border border-white/10 bg-card p-6 shadow-2xl">
      <div className="mb-4 flex items-center space-x-2 border-b border-white/5 pb-4">
        <Terminal className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold text-foreground">Mission Control</h2>
      </div>

      <div className="min-h-[200px] space-y-4 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
        {status === "idle" && (
          <div className="flex h-full flex-col items-center justify-center pt-8 text-muted-foreground">
            <p>Ready to analyze. Paste your code and hit the button.</p>
          </div>
        )}

        {status === "analyzing" && (
          <div className="flex h-full flex-col items-center justify-center pt-8 space-y-3">
             <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
             <p className="text-sm text-muted-foreground">Compiling in sandbox...</p>
          </div>
        )}

        {status === "complete" && errors.length === 0 && (
          <div className="flex items-start space-x-3 rounded-lg border border-green-500/20 bg-green-500/10 p-4 text-green-400">
            <CheckCircle className="h-5 w-5 mt-0.5" />
            <div>
              <p className="font-medium">All systems operational.</p>
              <p className="text-sm opacity-80">No compilation errors detected.</p>
            </div>
          </div>
        )}

        {status === "complete" && (
            <div className="space-y-6">
                {/* Fixes Section */}
                {fixes.length > 0 && (
                    <div className="space-y-3">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Proposed Fixes</h3>
                        {fixes.map((fix) => (
                            <FixCard key={fix.id} fix={fix} onApply={() => onApplyFix(fix)} />
                        ))}
                    </div>
                )}
                
                {/* Errors Section */}
                {(errors.length > 0) && (
                    <div className="space-y-3">
                         <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Detected Issues</h3>
                         {errors.map((err, idx) => (
                          <div
                            key={idx}
                            className={cn(
                              "flex items-start space-x-3 rounded-lg border p-4 transition-all",
                              err.type === "error"
                                ? "border-red-500/20 bg-red-500/10 text-red-400"
                                : "border-yellow-500/20 bg-yellow-500/10 text-yellow-400"
                            )}
                          >
                            <AlertCircle className="h-5 w-5 mt-0.5 shrink-0" />
                            <div>
                              <p className="font-medium">
                                {err.line ? `Line ${err.line}: ` : "General Error: "}
                                {err.message}
                              </p>
                            </div>
                          </div>
                        ))}
                    </div>
                )}
            </div>
        )}
      </div>
    </div>
  );
}
