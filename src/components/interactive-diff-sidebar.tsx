"use client";

import { useMemo } from "react";
import { diffLines, Change } from "diff";
import { Check, X, ArrowLeft, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface InteractiveDiffSidebarProps {
  originalCode: string;
  currentCode: string;
  onAcceptChunk: (chunkIndex: number) => void;
  onRejectChunk: (chunkIndex: number) => void;
  onAcceptAll: () => void;
}

// Helper to group raw diff changes into logical "Hunks"
// A "Hunk" is a contiguous set of changes (e.g. removed lines followed immediately by added lines = modifications)
interface DiffHunk {
    id: number;
    changes: Change[];
    startLineOriginal: number;
    startLineCurrent: number;
}

export function InteractiveDiffSidebar({ 
    originalCode, 
    currentCode, 
    onAcceptChunk, 
    onRejectChunk,
    onAcceptAll
}: InteractiveDiffSidebarProps) {
    
  const hunks = useMemo(() => {
    const rawChanges = diffLines(originalCode, currentCode);
    const hunks: DiffHunk[] = [];
    
    let currentHunk: Change[] = [];
    let hunkStartIndex = 0;
    
    // Simple grouping: Any non-neutral change starts or continues a hunk. 
    // Neutral changes break hunks.
    // We filter out purely neutral hunks.
    
    let changeIndex = 0;
    
    rawChanges.forEach((change, idx) => {
        if (change.added || change.removed) {
            currentHunk.push(change);
        } else {
            // Neutral change. detailed context?
            // If we have a pending hunk, verify if we should close it.
            // For simplicity, any neutral content splits hunks.
            if (currentHunk.length > 0) {
                hunks.push({
                    id: hunks.length,
                    changes: [...currentHunk],
                    startLineOriginal: 0, // Todo calculation if needed, but relative index is enough for ID
                    startLineCurrent: 0
                });
                currentHunk = [];
            }
        }
    });
    
    // Push last hunk
    if (currentHunk.length > 0) {
        hunks.push({
            id: hunks.length,
            changes: [...currentHunk],
            startLineOriginal: 0,
            startLineCurrent: 0
        });
    }
    
    return hunks;
  }, [originalCode, currentCode]);

  // If no hunks, we are done!
  if (hunks.length === 0) {
      return (
          <div className="w-64 border-r border-border bg-card h-full flex flex-col items-center justify-center p-6 text-center">
              <div className="h-12 w-12 rounded-full bg-green-500/10 flex items-center justify-center mb-4">
                  <CheckCheck className="h-6 w-6 text-green-500" />
              </div>
              <h3 className="text-sm font-semibold text-foreground mb-2">All Clear!</h3>
              <p className="text-xs text-muted-foreground">No pending changes to review.</p>
          </div>
      )
  }

  return (
    <div className="w-64 border-r border-border bg-card h-full flex flex-col font-sans">
        <div className="h-14 border-b border-border flex items-center justify-between px-4 shrink-0 bg-muted/30">
            <span className="font-semibold text-xs uppercase tracking-wide text-muted-foreground">Review Changes</span>
            <span className="bg-blue-500/10 text-blue-400 text-xs px-2 py-0.5 rounded-full font-mono">
                {hunks.length}
            </span>
        </div>
        
        <div className="flex-1 overflow-y-auto p-2 space-y-3 custom-scrollbar">
            {hunks.map((hunk, idx) => (
                <div key={idx} className="bg-background border border-white/10 rounded-lg overflow-hidden shadow-sm group hover:border-blue-500/30 transition-colors">
                    <div className="p-3 font-mono text-[10px] leading-relaxed border-b border-white/5">
                        {hunk.changes.map((change, cIdx) => (
                            <div key={cIdx} className={cn(
                                "break-all whitespace-pre-wrap",
                                change.added ? "text-green-400 bg-green-500/10 -mx-3 px-3 py-0.5" : 
                                change.removed ? "text-red-400 bg-red-500/10 -mx-3 px-3 py-0.5 line-through opacity-70" : "text-gray-500"
                            )}>
                                {change.value.replace(/\n$/, '')} 
                            </div>
                        ))}
                    </div>
                    
                    <div className="flex divide-x divide-white/10 bg-muted/5">
                        <button 
                            onClick={() => onRejectChunk(hunk.id)}
                            className="flex-1 py-2 hover:bg-red-500/20 text-muted-foreground hover:text-red-400 transition-colors flex items-center justify-center"
                            title="Reject (Revert)"
                        >
                            <X className="h-4 w-4" />
                        </button>
                        <button 
                             onClick={() => onAcceptChunk(hunk.id)}
                             className="flex-1 py-2 hover:bg-green-500/20 text-muted-foreground hover:text-green-400 transition-colors flex items-center justify-center"
                             title="Accept (Keep)"
                        >
                            <Check className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            ))}
        </div>

        <div className="p-3 border-t border-border bg-muted/10">
            <button 
                onClick={onAcceptAll}
                className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-500 text-white py-2 rounded text-xs font-semibold shadow-lg shadow-green-900/20 transition-all"
            >
                <CheckCheck className="h-3 w-3" />
                Accept All Remaining
            </button>
        </div>
    </div>
  );
}
