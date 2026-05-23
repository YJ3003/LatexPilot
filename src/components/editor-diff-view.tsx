"use client";

import { DiffEditor } from "@monaco-editor/react";
import { Loader2 } from "lucide-react";

interface EditorDiffViewProps {
  original: string;
  modified: string;
  viewMode?: "split" | "inline";
}

export function EditorDiffView({ original, modified, viewMode = "split" }: EditorDiffViewProps) {
  return (
    <div className="w-full h-full bg-[#1e1e1e] flex flex-col">
       {/* Preview Header */}
       <div className="h-8 bg-indigo-500/10 border-b border-indigo-500/20 flex items-center justify-center shrink-0">
            <span className="text-xs font-semibold text-indigo-300 uppercase tracking-widest">
                Preview (No changes applied yet)
            </span>
       </div>
       
       <div className="flex-1 overflow-hidden relative">
          <DiffEditor
            key={viewMode}
            height="100%"
            theme="vs-dark"
            original={original}
            modified={modified}
            language="latex"
            options={{
              renderSideBySide: viewMode === "split",
              readOnly: true,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              fontSize: 13,
              fontFamily: "'Menlo', 'Monaco', 'Courier New', monospace",
              lineNumbers: "on",
              renderOverviewRuler: false,
              diffCodeLens: true,
              originalEditable: false,
              automaticLayout: true
            }}
            loading={
                <div className="flex items-center justify-center h-full text-muted-foreground gap-2">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Loading Diff Editor...</span>
                </div>
            }
          />
       </div>
    </div>
  );
}
