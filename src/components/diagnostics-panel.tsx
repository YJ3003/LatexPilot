import { ChangePlan, FixGroup, DiagnosticItem } from "@/lib/repair-types";
import { cn } from "@/lib/utils";
import { AlertTriangle, CheckCircle2, Info, ShieldCheck, XCircle, Loader2, Layers, AlertOctagon, Undo2, Play, ChevronDown, ChevronRight } from "lucide-react";
import { useState, useMemo } from "react";

interface DiagnosticsPanelProps {
  plan: ChangePlan | null;
  onApplyPlan: (selectedGroupIds: string[]) => void;
  onUndoPlan: () => void;
  isOpen: boolean;
  isLoading?: boolean;
  onToggle: () => void;
  selectedReviewIds: Set<string>;
  onSelectionChange: (newSet: Set<string>) => void;
}

export function DiagnosticsPanel({
  plan,
  onApplyPlan,
  onUndoPlan,
  isOpen,
  isLoading,
  onToggle,
  selectedReviewIds,
  onSelectionChange,
}: DiagnosticsPanelProps) {
  const [expandedZones, setExpandedZones] = useState({ safe: true, review: true, obs: false });

  // Toggle review item
  const toggleReviewItem = (id: string) => {
      const newSet = new Set(selectedReviewIds);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      onSelectionChange(newSet);
  };

  // if (!isOpen) return null; // FIX: Do not unmount, just collapse

  return (
    <div className={cn(
        "bg-[#0f1115] border-t border-white/10 flex flex-col z-20 shadow-2xl font-sans w-full",
        isOpen ? "h-full" : "h-12"
    )}>
      {/* Header */}
      <div
        className="h-12 shrink-0 flex items-center justify-between px-4 bg-muted/10 border-b border-white/5"
      >
        <div className="flex items-center gap-3 cursor-pointer" onClick={onToggle}>
          <span className="font-semibold text-sm text-gray-200">Diagnostics & Repair Plan</span>
          {!isLoading && plan && (
              <span className="text-xs text-muted-foreground border-l border-white/10 pl-3">
                  {plan.summary}
              </span>
          )}
        </div>
        
        {/* Actions Toolbar */}
        {!isLoading && plan && plan.status !== "applied" && (
             <div className="flex items-center gap-2">
                 <button 
                    onClick={() => onApplyPlan(Array.from(selectedReviewIds))}
                    className="flex items-center gap-2 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded transition-colors"
                 >
                     <Play className="w-3.5 h-3.5 fill-current" />
                     Apply Plan
                 </button>
             </div>
        )}
        
        {!isLoading && plan && plan.status === "applied" && (
            <div className="flex items-center gap-2">
                <span className="text-emerald-400 text-xs flex items-center gap-1 mr-2">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Plan Applied
                </span>
                <button 
                    onClick={onUndoPlan}
                    className="flex items-center gap-2 px-3 py-1.5 bg-[#1c1c1c] hover:bg-[#2a2a2a] text-gray-300 text-xs font-medium rounded border border-white/10 transition-colors"
                 >
                     <Undo2 className="w-3.5 h-3.5" />
                     Undo Changes
                 </button>
            </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar bg-[#0f1115]">
        {isLoading ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-3 animate-in fade-in duration-500">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                <p className="text-sm font-medium">Generating Change Plan...</p>
                <div className="w-48 h-1 bg-white/5 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500/50 w-full animate-indeterminate-bar" />
                </div>
            </div>
        ) : !plan ? (
          <div className="text-center text-muted-foreground py-8 text-sm">
            Ready to analyze. Run diagnostics to generate a plan.
          </div>
        ) : (
          <>
             {/* ZONE 1: SAFE FIXES */}
             {plan.safe_fixes.length > 0 && (
                 <div className="border border-emerald-500/20 bg-emerald-500/5 rounded-lg overflow-hidden">
                     <div 
                        className="bg-emerald-500/10 px-4 py-2 flex items-center justify-between cursor-pointer select-none"
                        onClick={() => setExpandedZones(p => ({ ...p, safe: !p.safe }))}
                     >
                         <div className="flex items-center gap-2">
                             <ShieldCheck className="w-4 h-4 text-emerald-400" />
                             <span className="text-xs font-bold text-emerald-100 uppercase tracking-wider">
                                 Safe Fixes ({plan.safe_fixes.length})
                             </span>
                         </div>
                         {expandedZones.safe ? <ChevronDown className="w-4 h-4 text-emerald-500/50" /> : <ChevronRight className="w-4 h-4 text-emerald-500/50" />}
                     </div>
                     
                     {expandedZones.safe && (
                         <div className="p-2 space-y-1">
                             <div className="px-2 py-1 text-[10px] text-emerald-500/60 font-medium mb-1">
                                 Automatically included in the plan.
                             </div>
                             {plan.safe_fixes.map(group => (
                                 <FixGroupCard key={group.id} group={group} isSafe />
                             ))}
                         </div>
                     )}
                 </div>
             )}

             {/* ZONE 2: REVIEW REQUIRED */}
             {plan.approval_required.length > 0 && (
                 <div className="border border-amber-500/20 bg-amber-500/5 rounded-lg overflow-hidden">
                     <div 
                        className="bg-amber-500/10 px-4 py-2 flex items-center justify-between cursor-pointer select-none"
                        onClick={() => setExpandedZones(p => ({ ...p, review: !p.review }))}
                     >
                         <div className="flex items-center gap-2">
                             <AlertTriangle className="w-4 h-4 text-amber-400" />
                             <span className="text-xs font-bold text-amber-100 uppercase tracking-wider">
                                 Review Required ({plan.approval_required.length})
                             </span>
                         </div>
                         {expandedZones.review ? <ChevronDown className="w-4 h-4 text-amber-500/50" /> : <ChevronRight className="w-4 h-4 text-amber-500/50" />}
                     </div>
                     
                     {expandedZones.review && (
                         <div className="p-2 space-y-1">
                             {plan.approval_required.map(group => (
                                 <FixGroupCard 
                                    key={group.id} 
                                    group={group} 
                                    isSelected={selectedReviewIds.has(group.id)}
                                    onToggle={() => toggleReviewItem(group.id)}
                                 />
                             ))}
                         </div>
                     )}
                 </div>
             )}
             
             {/* ZONE 3: OBSERVATIONS */}
             {plan.observations.length > 0 && (
                 <div className="border border-white/5 bg-white/5 rounded-lg overflow-hidden">
                     <div 
                        className="bg-white/5 px-4 py-2 flex items-center justify-between cursor-pointer select-none"
                        onClick={() => setExpandedZones(p => ({ ...p, obs: !p.obs }))}
                     >
                         <div className="flex items-center gap-2">
                             <Info className="w-4 h-4 text-blue-400" />
                             <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">
                                 Observations ({plan.observations.length})
                             </span>
                         </div>
                          {expandedZones.obs ? <ChevronDown className="w-4 h-4 text-white/20" /> : <ChevronRight className="w-4 h-4 text-white/20" />}
                     </div>
                     
                     {expandedZones.obs && (
                         <div className="p-2 space-y-1">
                             {plan.observations.map((item, i) => (
                                 <div key={i} className="p-2 rounded bg-black/20 border border-white/5 text-xs text-gray-400 flex items-start gap-2">
                                     <Info className="w-3 h-3 mt-0.5 shrink-0" />
                                     <div>
                                         <div className="text-gray-300 font-medium">{item.intent}</div>
                                         <div className="opacity-70">{item.error.message}</div>
                                     </div>
                                 </div>
                             ))}
                         </div>
                     )}
                 </div>
             )}
          </>
        )}
      </div>
    </div>
  );
}

function FixGroupCard({
  group,
  isSafe,
  isSelected,
  onToggle
}: {
  group: FixGroup;
  isSafe?: boolean;
  isSelected?: boolean;
  onToggle?: () => void;
}) {
    // Determine badges
    const scopeColor = {
        syntax: "text-blue-300 bg-blue-500/10 border-blue-500/20",
        content: "text-purple-300 bg-purple-500/10 border-purple-500/20",
        layout: "text-orange-300 bg-orange-500/10 border-orange-500/20",
        style: "text-pink-300 bg-pink-500/10 border-pink-500/20",
    }[group.scope];

    return (
        <div 
            className={cn(
                "group relative flex items-start gap-3 p-3 rounded border transition-all select-none",
                isSafe 
                    ? "bg-[#131518] border-emerald-500/10 hover:border-emerald-500/20" 
                    : isSelected 
                        ? "bg-indigo-500/10 border-indigo-500/40" 
                        : "bg-[#131518] border-white/5 hover:border-white/10 cursor-pointer"
            )}
            onClick={!isSafe ? onToggle : undefined}
        >
            {/* Checkbox / Icon */}
            <div className="mt-0.5 shrink-0">
                {isSafe ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                    <div className={cn(
                        "w-4 h-4 rounded border flex items-center justify-center transition-colors",
                        isSelected ? "bg-indigo-500 border-indigo-500" : "border-white/20 bg-transparent group-hover:border-white/40"
                    )}>
                        {isSelected && <CheckCircle2 className="w-3 h-3 text-white" />}
                    </div>
                )}
            </div>

            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                    <span className={cn("text-xs font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border", scopeColor)}>
                        {group.scope}
                    </span>
                    <span className="text-xs text-muted-foreground opacity-50">
                        {group.id.split('_')[1] || group.id}
                    </span>
                </div>
                
                <h4 className={cn("text-sm font-medium mb-1", isSelected || isSafe ? "text-gray-100" : "text-gray-400")}>
                    {group.title}
                </h4>
                
                <div className="space-y-1 pl-1 border-l border-white/5">
                     {group.edits.slice(0, 3).map((edit, i) => (
                         <div key={i} className="text-xs text-muted-foreground truncate">
                             • {edit.error.message} {edit.error.line ? <span className="opacity-50">(Line {edit.error.line})</span> : null}
                         </div>
                     ))}
                     {group.edits.length > 3 && (
                         <div className="text-xs text-muted-foreground opacity-50 pl-1">
                             + {group.edits.length - 3} more...
                         </div>
                     )}
                </div>
            </div>
        </div>
    );
}
