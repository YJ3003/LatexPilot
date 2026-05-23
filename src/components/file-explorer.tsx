import { FileText, Folder, FolderOpen, FilePlus, FolderPlus, Edit2, Upload, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FileNode } from "@/hooks/use-virtual-fs";
import { useRef, useState, useEffect, useMemo, KeyboardEvent, forwardRef, useImperativeHandle } from "react";

export interface FileExplorerHandle {
    triggerNewFile: () => void;
}

interface FileExplorerProps {
    fileTree: FileNode[];
    selectedFileIds: Set<string>; // Multi-Selection
    onSelect: (ids: Set<string>) => void;
    onOpenFile: (id: string) => void; // Double click / Enter
    
    onToggleFolder: (path: string) => void;
    
    onUpload: (files: FileList) => void;
    onCreateFile: (path: string) => void;
    onCreateFolder: (path: string) => void;
    onRename: (oldPath: string, newPath: string) => void;
    onDelete: (paths: string[]) => void;
}

export const FileExplorer = forwardRef<FileExplorerHandle, FileExplorerProps>(function FileExplorer({ 
    fileTree, 
    selectedFileIds, 
    onSelect, 
    onOpenFile,
    onToggleFolder, 
    onUpload, 
    onCreateFile, 
    onCreateFolder, 
    onRename, 
    onDelete, 
}: FileExplorerProps, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useImperativeHandle(ref, () => ({
        triggerNewFile: () => {
            // Default to creating file in current context
            // We need to define startCreate in scope, or move it up?
            // "startCreate" is defined inside.
            // But useImperativeHandle runs after render.
            // Check if startCreate is accessible. Yes, it's in the component scope.
            startCreate('file');
        }
    }));
    
    // --- State ---
    const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);
    const [contextMenu, setContextMenu] = useState<{ x: number, y: number, nodeId: string, type: 'file' | 'folder' } | null>(null);
    const [isDraggingExternal, setIsDraggingExternal] = useState(false); 
    const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);

    // Inline Creation
    const [creatingNew, setCreatingNew] = useState<{ type: 'file' | 'folder', parentPath: string } | null>(null);
    const [newName, setNewName] = useState("");

    // Inline Rename
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [renameValue, setRenameValue] = useState("");

    // --- Computed Linear List for Navigation ---
    const visibleNodes = useMemo(() => {
        const list: FileNode[] = [];
        const traverse = (nodes: FileNode[]) => {
            for (const node of nodes) {
                list.push(node);
                if (node.type === 'folder' && node.isOpen && node.children) {
                    traverse(node.children);
                }
            }
        };
        traverse(fileTree);
        return list;
    }, [fileTree]);

    // --- Helpers ---
    const validateName = (name: string, parentPath: string, isRename: boolean, currentId?: string) => {
        if (!name.trim()) return false;
        if (/[\/\\\:\*\?\"\<\>\|]/.test(name)) return false; 
        
        // Duplicate check
        // We need to check siblings. 
        // 1. Find the parent node's children list (or root)
        let siblings: FileNode[] = fileTree;
        if (parentPath) {
             const findParent = (nodes: FileNode[]): FileNode | null => {
                for (const node of nodes) {
                    if (node.id === parentPath) return node;
                    if (node.children) {
                        const found = findParent(node.children);
                        if (found) return found;
                    }
                }
                return null;
            };
            const p = findParent(fileTree);
            if (p && p.children) siblings = p.children;
        }

        const exists = siblings.some(s => s.name === name.trim() && s.id !== currentId);
        if (exists) return false;

        return true;
    };

    // --- Global Click to Clear ---
    useEffect(() => {
        const handleClick = (e: MouseEvent) => {
            // If clicking inside the container but NOT on a node (handled by stopPropagation), clear
            if (containerRef.current && containerRef.current.contains(e.target as Node)) {
                // If we are renaming or creating, DO NOT clear selection as it might blur the input
               if (!renamingId && !creatingNew) {
                   onSelect(new Set());
               }
            }
        };
        // We actually want the container to handle its own clicks, 
        // but 'window' click is good for closing context menu.
        const handleWindowClick = () => setContextMenu(null);
        
        window.addEventListener("click", handleWindowClick);
        return () => window.removeEventListener("click", handleWindowClick);
    }, [onSelect, renamingId, creatingNew]);


    // --- Handlers ---

    const handleNodeSelect = (id: string, isMulti: boolean, isRange: boolean) => {
        if (isRange && lastSelectedId) {
            const startIdx = visibleNodes.findIndex(n => n.id === lastSelectedId);
            const endIdx = visibleNodes.findIndex(n => n.id === id);
            if (startIdx !== -1 && endIdx !== -1) {
                const min = Math.min(startIdx, endIdx);
                const max = Math.max(startIdx, endIdx);
                const newSet = new Set(selectedFileIds);
                for (let i = min; i <= max; i++) {
                    newSet.add(visibleNodes[i].id);
                }
                onSelect(newSet);
            }
        } else if (isMulti) {
            const newSet = new Set(selectedFileIds);
            if (newSet.has(id)) newSet.delete(id);
            else newSet.add(id);
            onSelect(newSet);
            setLastSelectedId(id);
        } else {
            onSelect(new Set([id]));
            setLastSelectedId(id);
        }
    };

    // 1. Navigation
    const handleKeyDown = (e: KeyboardEvent) => {
        // If editing, block nav keys (let input handle them)
        if (renamingId || creatingNew) return;

        const anchorId = lastSelectedId || Array.from(selectedFileIds).pop();

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!anchorId) {
                if (visibleNodes.length > 0) handleNodeSelect(visibleNodes[0].id, e.metaKey || e.ctrlKey, e.shiftKey);
            } else {
                const idx = visibleNodes.findIndex(n => n.id === anchorId);
                if (idx < visibleNodes.length - 1) handleNodeSelect(visibleNodes[idx + 1].id, e.metaKey || e.ctrlKey, e.shiftKey);
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (anchorId) {
                const idx = visibleNodes.findIndex(n => n.id === anchorId);
                if (idx > 0) handleNodeSelect(visibleNodes[idx - 1].id, e.metaKey || e.ctrlKey, e.shiftKey);
            }
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            if (anchorId) {
                const node = visibleNodes.find(n => n.id === anchorId);
                if (node) {
                    if (node.type === 'folder') {
                        if (!node.isOpen) onToggleFolder(node.id);
                        else {
                            const idx = visibleNodes.findIndex(n => n.id === anchorId);
                            if (idx < visibleNodes.length - 1) {
                                const nextNode = visibleNodes[idx + 1];
                                if (nextNode && nextNode.id.startsWith(node.id + '/')) {
                                    handleNodeSelect(nextNode.id, false, false);
                                }
                            }
                        }
                    }
                }
            }
        } else if (e.key === 'ArrowLeft') {
             e.preventDefault();
             if (anchorId) {
                const node = visibleNodes.find(n => n.id === anchorId);
                if (node) {
                    if (node.type === 'folder' && node.isOpen) {
                        onToggleFolder(node.id); // Collapse
                    } else {
                        // Go to parent
                        const parts = node.id.split('/');
                        if (parts.length > 1) {
                            parts.pop();
                            const parentPath = parts.join('/');
                            handleNodeSelect(parentPath, false, false);
                        }
                    }
                }
            }
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (anchorId) {
                const node = visibleNodes.find(n => n.id === anchorId);
                if (node) {
                    if (node.type === 'folder') onToggleFolder(node.id);
                    else onOpenFile(node.id);
                }
            }
        } else if (e.key === 'F2') {
            e.preventDefault();
            if (anchorId) {
                startRename(anchorId);
            }
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            if (selectedFileIds.size > 0) {
                if (window.confirm(`Delete ${selectedFileIds.size} item(s)?`)) {
                    onDelete(Array.from(selectedFileIds));
                    onSelect(new Set());
                    setLastSelectedId(null);
                }
            }
        }
    };

    // 2. Creation
    const startCreate = (type: 'file' | 'folder', explicitParent?: string) => {
        let parentPath = explicitParent ?? "";
        
        // If no explicit parent, try to infer from selection
        if (explicitParent === undefined && selectedFileIds.size > 0) {
            const anchorId = lastSelectedId || Array.from(selectedFileIds).pop();
            const selectedNode = visibleNodes.find(n => n.id === anchorId);
            if (selectedNode) {
                if (selectedNode.type === 'folder') {
                    parentPath = selectedNode.id;
                    if (!selectedNode.isOpen) onToggleFolder(selectedNode.id);
                } else {
                    const parts = selectedNode.id.split('/');
                    parts.pop();
                    parentPath = parts.join('/');
                }
            }
        }

        setCreatingNew({ type, parentPath });
        setNewName("");
    };

    const submitCreate = () => {
        if (!creatingNew) return;
        const name = newName.trim();
        
        if (!validateName(name, creatingNew.parentPath, false)) {
            // Invalid? Just cancel or shake? For now, cancel if empty, else alert?
            // "Prevent invalid filenames" -> We just won't submit. 
            // Better UX: If empty, cancel. If invalid char, stay in edit mode or show error.
            if (!name) setCreatingNew(null); 
            else alert("Invalid name or already exists"); // Simple feedback
            return;
        }

        const path = creatingNew.parentPath ? `${creatingNew.parentPath}/${name}` : name;
        if (creatingNew.type === 'file') onCreateFile(path);
        else onCreateFolder(path);
        setCreatingNew(null);
    };

    // 3. Rename
    const startRename = (id: string) => {
        const parts = id.split('/');
        const name = parts[parts.length - 1];
        setRenamingId(id);
        setRenameValue(name);
    };

    const submitRename = () => {
        if (!renamingId) return;
        const name = renameValue.trim();
        const parts = renamingId.split('/');
        parts.pop();
        const parentPath = parts.join('/');

        if (name === parts[parts.length - 1]) {
            setRenamingId(null);
            return;
        }

        if (!validateName(name, parentPath, true, renamingId)) {
             if (!name) setRenamingId(null);
             else alert("Invalid name or already exists");
             return;
        }
        
        const newPath = parentPath ? `${parentPath}/${name}` : name;
        onRename(renamingId, newPath);
        setRenamingId(null);
    };

    // 4. Drag & Drop
    const handleDragStart = (e: React.DragEvent, node: FileNode) => {
        e.stopPropagation();
        setDraggedNodeId(node.id);
        e.dataTransfer.setData("text/plain", node.id);
        e.dataTransfer.effectAllowed = "move";
    };

    const handleDropOnNode = (e: React.DragEvent, targetNode: FileNode) => {
        e.preventDefault();
        e.stopPropagation();
        
        const sourceId = e.dataTransfer.getData("text/plain");
        if (!sourceId) return; 

        // Guard: Drop on self
        if (sourceId === targetNode.id) return;

        // Guard: Drop folder into descendant
        if (targetNode.id.startsWith(sourceId + '/')) return;

        let destFolder = "";
        if (targetNode.type === 'folder') {
            destFolder = targetNode.id;
        } else {
             const parts = targetNode.id.split('/');
             parts.pop();
             destFolder = parts.join('/');
        }

        const sourceName = sourceId.split('/').pop()!;
        const newPath = destFolder ? `${destFolder}/${sourceName}` : sourceName;

        if (newPath !== sourceId) {
             onRename(sourceId, newPath);
        }
        setDraggedNodeId(null);
    };


    return (
        <div 
            ref={containerRef}
            className={cn(
                "flex h-full w-full flex-col bg-background border-r border-border select-none relative transition-colors outline-none font-mono",
                isDraggingExternal && "bg-indigo-500/10 border-indigo-500/50"
            )}
            tabIndex={0}
            onKeyDown={handleKeyDown}
            onDragOver={(e) => { e.preventDefault(); setIsDraggingExternal(true); }}
            onDragLeave={(e) => { e.preventDefault(); setIsDraggingExternal(false); }}
            onDrop={(e) => {
                e.preventDefault();
                setIsDraggingExternal(false);
                if (e.dataTransfer.files.length > 0) onUpload(e.dataTransfer.files);
            }}
            onClick={(e) => {
                 if (e.target === containerRef.current) onSelect(new Set());
            }}
        >
            {/* Header / Actions */}
            <div className="p-3 border-b border-border flex items-center justify-between bg-muted/5 shrink-0">
                <span className="text-xs font-bold tracking-wider text-muted-foreground uppercase">Files</span>
                <div className="flex items-center gap-1">
                     <button onClick={() => startCreate('file')} className="p-1 hover:bg-white/10 rounded" title="New File">
                        <FilePlus className="h-3.5 w-3.5 text-gray-400" />
                     </button>
                     <button onClick={() => startCreate('folder')} className="p-1 hover:bg-white/10 rounded" title="New Folder">
                        <FolderPlus className="h-3.5 w-3.5 text-gray-400" />
                     </button>
                     <button onClick={() => inputRef.current?.click()} className="p-1 hover:bg-white/10 rounded" title="Upload">
                        <Upload className="h-3.5 w-3.5 text-gray-400" />
                     </button>
                     <input 
                        type="file" 
                        ref={inputRef} 
                        className="hidden" 
                        onChange={(e) => e.target.files && onUpload(e.target.files)} 
                        multiple 
                        {...({ webkitdirectory: "", directory: "" } as any)} 
                     />
                </div>
            </div>

            {/* Tree */}
            <div className="flex-1 overflow-y-auto p-2">
                 {/* Recursively Render */}
                 <RenderTree 
                    nodes={fileTree} 
                    level={0}
                    selectedIds={selectedFileIds}
                    renamingId={renamingId}
                    renameValue={renameValue}
                    creatingNew={creatingNew}
                    newName={newName}
                    
                    onSelect={handleNodeSelect}
                    onOpen={onOpenFile}
                    onToggle={onToggleFolder}
                    onContextMenu={(e, id, type) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setContextMenu({ x: e.clientX, y: e.clientY, nodeId: id, type });
                    }}
                    onDragStart={handleDragStart}
                    onDrop={handleDropOnNode}

                    // Rename/Create Change Handlers
                    setRenameValue={setRenameValue}
                    submitRename={submitRename}
                    cancelRename={() => setRenamingId(null)}
                    
                    setNewName={setNewName}
                    submitCreate={submitCreate}
                    cancelCreate={() => setCreatingNew(null)}
                 />
            </div>

            {/* Context Menu */}
            {contextMenu && (
                <div 
                    className="fixed z-50 w-36 bg-[#1c1c1c] border border-white/10 rounded shadow-xl py-1 text-sm"
                    style={{ top: contextMenu.y, left: contextMenu.x }}
                    onClick={(e) => e.stopPropagation()}
                >
                    {contextMenu.type === 'folder' && (
                        <>
                            <button onClick={() => { startCreate('file', contextMenu.nodeId); setContextMenu(null); }} className="w-full text-left px-3 py-1.5 hover:bg-white/10 flex items-center gap-2">
                                <FilePlus className="h-3 w-3" /> New File
                            </button>
                             <button onClick={() => { startCreate('folder', contextMenu.nodeId); setContextMenu(null); }} className="w-full text-left px-3 py-1.5 hover:bg-white/10 flex items-center gap-2">
                                <FolderPlus className="h-3 w-3" /> New Folder
                            </button>
                            <div className="h-px bg-white/10 my-1 mx-2" />
                        </>
                    )}
                    <button onClick={() => { startRename(contextMenu.nodeId); setContextMenu(null); }} className="w-full text-left px-3 py-1.5 hover:bg-white/10 flex items-center gap-2">
                        <Edit2 className="h-3 w-3" /> Rename
                    </button>
                    <button onClick={() => { 
                         if(window.confirm(`Delete ${selectedFileIds.has(contextMenu.nodeId) ? selectedFileIds.size : 1} item(s)?`)) {
                              if (selectedFileIds.has(contextMenu.nodeId)) {
                                  onDelete(Array.from(selectedFileIds));
                                  onSelect(new Set());
                              } else {
                                  onDelete([contextMenu.nodeId]);
                              }
                         }
                         setContextMenu(null); 
                    }} className="w-full text-left px-3 py-1.5 text-red-400 hover:bg-white/10 flex items-center gap-2">
                        <Trash2 className="h-3 w-3" /> Delete
                    </button>
                </div>
            )}
        </div>
    );
});

// --- Recursive Tree Component ---

interface RenderTreeProps {
    nodes: FileNode[];
    level: number;
    selectedIds: Set<string>;
    renamingId: string | null;
    renameValue: string;
    creatingNew: { type: 'file' | 'folder', parentPath: string } | null;
    newName: string;
    
    onSelect: (id: string, isMulti: boolean, isRange: boolean) => void;
    onOpen: (id: string) => void;
    onToggle: (id: string) => void;
    onContextMenu: (e: React.MouseEvent, id: string, type: 'file' | 'folder') => void;
    onDragStart: (e: React.DragEvent, node: FileNode) => void;
    onDrop: (e: React.DragEvent, node: FileNode) => void;
    
    setRenameValue: (val: string) => void;
    submitRename: () => void;
    cancelRename: () => void;
    
    setNewName: (val: string) => void;
    submitCreate: () => void;
    cancelCreate: () => void;
}

function RenderTree({ 
    nodes, 
    level, 
    selectedIds,
    renamingId,
    renameValue,
    creatingNew,
    newName, 
    onSelect, 
    onOpen, 
    onToggle, 
    onContextMenu,
    onDragStart,
    onDrop,
    
    setRenameValue,
    submitRename,
    cancelRename,
    
    setNewName,
    submitCreate,
    cancelCreate
}: RenderTreeProps) {
    
    return (
        <div className="space-y-0.5">
            {nodes.map((node: FileNode) => {
                const isSelected = selectedIds.has(node.id);
                const isRenaming = renamingId === node.id;
                const isFolder = node.type === 'folder';

                return (
                    <div key={node.id}>
                        <div 
                            className={cn(
                                "flex items-center gap-2 px-2 py-1.5 rounded-sm text-sm cursor-pointer transition-colors border border-transparent select-none",
                                isSelected && !isRenaming ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/30" : "text-gray-400 hover:bg-white/5 hover:text-gray-200"
                            )}
                            style={{ paddingLeft: `${level * 12 + 8}px` }}
                            onClick={(e) => {
                                e.stopPropagation();
                                if (isRenaming) return;
                                onSelect(node.id, e.metaKey || e.ctrlKey, e.shiftKey);
                            }}
                            onDoubleClick={(e) => {
                                e.stopPropagation();
                                if (isRenaming) return;
                                if (isFolder) onToggle(node.id);
                                else onOpen(node.id);
                            }}
                            onContextMenu={(e) => onContextMenu(e, node.id, node.type)}
                            draggable={!isRenaming}
                            onDragStart={(e) => onDragStart(e, node)}
                            onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("bg-indigo-500/40"); }}
                            onDragLeave={(e) => { e.currentTarget.classList.remove("bg-indigo-500/40"); }}
                            onDrop={(e) => { e.currentTarget.classList.remove("bg-indigo-500/40"); onDrop(e, node); }}
                        >
                            {/* Icon */}
                            {isFolder ? (
                                node.isOpen ? <FolderOpen className="h-4 w-4 text-amber-500/80 shrink-0" /> : <Folder className="h-4 w-4 text-amber-500/80 shrink-0" />
                            ) : (
                                <FileText className="h-4 w-4 text-blue-400/80 shrink-0" />
                            )}

                            {/* Content or Input */}
                            {isRenaming ? (
                                <input 
                                    className="bg-black/50 border border-indigo-500/50 rounded px-1 py-0 text-xs w-full outline-none text-white min-w-0"
                                    value={renameValue}
                                    onChange={(e) => setRenameValue(e.target.value)}
                                    onBlur={() => {
                                        // Delay to avoid race conditions if needed, but direct submit is fine usually.
                                        submitRename();
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') submitRename();
                                        if (e.key === 'Escape') cancelRename();
                                        e.stopPropagation(); // Prevent tree nav
                                    }}
                                    autoFocus
                                    onClick={(e) => e.stopPropagation()}
                                />
                            ) : (
                                <span className="truncate">{node.name}</span>
                            )}
                        </div>

                        {/* Children */}
                        {isFolder && node.isOpen && (
                            <>
                                {creatingNew && creatingNew.parentPath === node.id && (
                                    <div 
                                        className="flex items-center gap-2 px-2 py-1.5 animate-in fade-in slide-in-from-left-2 duration-200"
                                        style={{ paddingLeft: `${(level + 1) * 12 + 8}px` }}
                                    >
                                        {creatingNew.type === 'folder' ? 
                                            <Folder className="h-4 w-4 text-amber-500/80 shrink-0" /> : 
                                            <FileText className="h-4 w-4 text-blue-400/80 shrink-0" />
                                        }
                                        <input 
                                            autoFocus
                                            className="bg-transparent border border-indigo-500/50 rounded px-1 py-0.5 text-sm w-full outline-none text-gray-200 placeholder:text-gray-600"
                                            placeholder="Name..."
                                            value={newName}
                                            onChange={(e) => setNewName(e.target.value)}
                                            onBlur={submitCreate}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') submitCreate();
                                                if (e.key === 'Escape') cancelCreate();
                                                e.stopPropagation();
                                            }}
                                            onClick={(e) => e.stopPropagation()}
                                        />
                                    </div>
                                )}
                                <RenderTree nodes={node.children || []} level={level + 1} selectedIds={selectedIds} renamingId={renamingId} renameValue={renameValue} creatingNew={creatingNew} newName={newName} onSelect={onSelect} onOpen={onOpen} onToggle={onToggle} onContextMenu={onContextMenu} onDragStart={onDragStart} onDrop={onDrop} setRenameValue={setRenameValue} submitRename={submitRename} cancelRename={cancelRename} setNewName={setNewName} submitCreate={submitCreate} cancelCreate={cancelCreate} />
                            </>
                        )}
                    </div>
                );
            })}
            
            {/* Root Creation Input */}
            {creatingNew && creatingNew.parentPath === "" && level === 0 && (
                <div 
                    className="flex items-center gap-2 px-2 py-1.5 animate-in fade-in slide-in-from-left-2 duration-200"
                    style={{ paddingLeft: `8px` }}
                >
                    {creatingNew.type === 'folder' ? 
                        <Folder className="h-4 w-4 text-amber-500/80 shrink-0" /> : 
                        <FileText className="h-4 w-4 text-blue-400/80 shrink-0" />
                    }
                    <input 
                        autoFocus
                        className="bg-transparent border border-indigo-500/50 rounded px-1 py-0.5 text-sm w-full outline-none text-gray-200 placeholder:text-gray-600"
                        placeholder="Name..."
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        onBlur={submitCreate}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') submitCreate();
                            if (e.key === 'Escape') cancelCreate();
                            e.stopPropagation();
                        }}
                        onClick={(e) => e.stopPropagation()}
                    />
                </div>
            )}
        </div>
    );
}
