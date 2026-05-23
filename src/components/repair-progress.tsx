"use client";

import { CheckCircle2, Circle, Loader2 } from "lucide-react";

export interface RepairStep {
  id: string;
  label: string;
  status: "pending" | "running" | "completed" | "failed";
}

export function RepairProgress({ steps }: { steps: RepairStep[] }) {
  return (
    <div className="bg-card w-64 border-r border-border p-4 h-full flex flex-col gap-4">
      <h3 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground">Auto-Repair Logic</h3>
      <div className="relative">
        <div className="absolute left-2.5 top-0 bottom-0 w-px bg-white/10" />
        <div className="space-y-6">
            {steps.map((step, idx) => (
                <div key={step.id} className="relative z-10 flex items-start gap-3">
                    <div className="mt-0.5 bg-card">
                         {step.status === "completed" && <CheckCircle2 className="h-5 w-5 text-green-500" />}
                         {step.status === "failed" && <Circle className="h-5 w-5 text-red-500" />}
                         {step.status === "running" && <Loader2 className="h-5 w-5 text-blue-500 animate-spin" />}
                         {step.status === "pending" && <Circle className="h-5 w-5 text-muted-foreground/30" />}
                    </div>
                    <div className="flex flex-col">
                        <span className={`text-sm font-medium ${step.status === "running" ? "text-blue-400" : step.status === "completed" ? "text-green-400" : "text-muted-foreground"}`}>
                            {step.label}
                        </span>
                        {step.status === "running" && <span className="text-xs text-muted-foreground animate-pulse">Processing...</span>}
                    </div>
                </div>
            ))}
        </div>
      </div>
    </div>
  );
}
