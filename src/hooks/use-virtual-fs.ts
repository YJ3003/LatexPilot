import { useState, useCallback, useMemo, useEffect } from 'react';
import { get, set, del } from 'idb-keyval';


export type FileType = "file" | "folder";

export interface FileNode {
    id: string; // path
    name: string;
    type: FileType;
    content?: string | null; // content for files, null for folders
    children?: FileNode[]; // computed for UI
    isOpen?: boolean; // UI state for folders
}

export interface VirtualFile {
    path: string;
    type: FileType;
    content: string | null;
}

export function useVirtualFileSystem(initialFiles: VirtualFile[] = []) {
    // State is a flat map of path -> file data
    // This makes lookups and API payload generation O(1) or O(N)
    const [files, setFiles] = useState<Record<string, VirtualFile>>(() => {
        const map: Record<string, VirtualFile> = {};
        // 1. Load initial files only (Server & Client start same)
        initialFiles.forEach(f => map[f.path] = f);
        return map;
    });

    const [hydrated, setHydrated] = useState(false);

    // Hydrate Effect
    useEffect(() => {
        if (typeof window === "undefined") return;
        
        const hydrate = async () => {
            try {
                // 1. Try IndexedDB (New storage)
                let saved = await get("latex-writer-files");
                
                // 2. Fallback to localStorage (Legacy migration)
                if (!saved) {
                    const legacy = localStorage.getItem("latex-writer-files");
                    if (legacy) {
                        saved = JSON.parse(legacy);
                        // Migrate to IndexedDB
                        await set("latex-writer-files", saved);
                        localStorage.removeItem("latex-writer-files");
                    }
                }

                if (saved && typeof saved === 'object') {
                    setFiles(prev => ({ ...prev, ...saved }));
                }
            } catch (e) {
                console.warn("Failed to load files from storage", e);
            } finally {
                setHydrated(true);
            }
        };

        hydrate();
    }, []);
    
    // Persistence Effect
    useEffect(() => {
        if (!hydrated) return;
        
        const persist = async () => {
            try {
                await set("latex-writer-files", files);
            } catch (e) {
                console.error("Failed to save files to IndexedDB", e);
            }
        };
        
        persist();
    }, [files, hydrated]);

    const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());

    // --- Actions ---

    const addFile = useCallback((path: string, content: string = "") => {
        setFiles(prev => {
            const next = { ...prev, [path]: { path, type: 'file', content } as VirtualFile };
            
            // Create implicit parent folders
            const parts = path.split('/');
            parts.pop(); // remove file name
            let currentPath = "";
            for (const part of parts) {
                currentPath = currentPath ? `${currentPath}/${part}` : part;
                if (!next[currentPath]) {
                    next[currentPath] = { path: currentPath, type: 'folder', content: null };
                }
            }
            
            return next;
        });
    }, []);

    const createFolder = useCallback((path: string) => {
        setFiles(prev => {
            const next = { ...prev, [path]: { path, type: 'folder', content: null } as VirtualFile };
            
            // Create implicit parent folders
            const parts = path.split('/');
            parts.pop(); // remove folder name
            let currentPath = "";
            for (const part of parts) {
                currentPath = currentPath ? `${currentPath}/${part}` : part;
                if (!next[currentPath]) {
                    next[currentPath] = { path: currentPath, type: 'folder', content: null };
                }
            }
            
            return next;
        });
        setExpandedFolders(prev => new Set(prev).add(path)); // Auto-expand
    }, []);

    const deleteNode = useCallback((path: string) => {
        setFiles(prev => {
            const next = { ...prev };
            // Delete the node and all children if it's a folder
            Object.keys(next).forEach(key => {
                if (key === path || key.startsWith(path + "/")) {
                    delete next[key];
                }
            });
            return next;
        });
    }, []);

    const renameNode = useCallback((oldPath: string, newPath: string) => {
        setFiles(prev => {
            const next = { ...prev };
            const toRename: VirtualFile[] = [];
            
            // Find all affected nodes
            Object.keys(next).forEach(key => {
                if (key === oldPath || key.startsWith(oldPath + "/")) {
                    toRename.push(next[key]);
                    delete next[key];
                }
            });

            // Recreate items with new paths
            toRename.forEach(item => {
                const suffix = item.path.substring(oldPath.length);
                const renamedPath = newPath + suffix;
                next[renamedPath] = { ...item, path: renamedPath };
            });

            return next;
        });
    }, []);

    const toggleFolder = useCallback((path: string) => {
        setExpandedFolders(prev => {
            const next = new Set(prev);
            if (next.has(path)) next.delete(path);
            else next.add(path);
            return next;
        });
    }, []);

    // --- Computed Utils ---

    // 1. Payload for API: Record<string, string> (only files)
    const getApiPayload = useCallback(() => {
        const payload: Record<string, string> = {};
        // Filter valid files first
        const allFiles = Object.values(files).filter(f => f.type === 'file' && f.content !== null);

        allFiles.forEach(f => {
            // Collision Check: 
            // If a file path matches a directory of another file, we must skip the "parent" file 
            // to allow mkdir to succeed for the "child" file.
            // Example: exclude 'figures' (file) if 'figures/image.png' exists.
            const isBlockingDirectory = allFiles.some(other => other.path.startsWith(f.path + '/'));
            
            if (!isBlockingDirectory) {
                payload[f.path] = f.content!;
            }
        });
        return payload;
    }, [files]);

    // 2. Tree for UI
    const fileTree = useMemo(() => {
        const root: FileNode[] = [];
        const nodes: Record<string, FileNode> = {};

        // Sort keys to ensure folders function correctly
        const sortedPaths = Object.keys(files).sort();

        sortedPaths.forEach(path => {
            const file = files[path];
            if (!file) return; // Safety check
            const parts = path.split('/');
            const fileName = parts.pop()!;
            const parentPath = parts.join('/');

            const node: FileNode = {
                id: path,
                name: fileName,
                type: file.type,
                content: file.content,
                isOpen: expandedFolders.has(path),
                children: []
            };

            nodes[path] = node;

            if (parentPath === "") {
                root.push(node);
            } else {
                // If parent exists, add to it. 
                // Note: This relies on parent being processed first or existing.
                // If parent doesn't exist (sparse tree), we might need to create implicit nodes,
                // but for now we assume explicit creation.
                if (nodes[parentPath]) {
                    nodes[parentPath].children?.push(node);
                } else {
                    // Fallback: put at root if parent missing (shouldn't happen with strict logic)
                    root.push(node); 
                }
            }
        });
        
        // Sort: Folders first, then files
        const sortNodes = (n: FileNode[]) => {
            n.sort((a, b) => {
                if (a.type === b.type) return a.name.localeCompare(b.name);
                return a.type === 'folder' ? -1 : 1;
            });
            n.forEach(child => {
                if (child.children) sortNodes(child.children);
            });
        };
        sortNodes(root);

        return root;
    }, [files, expandedFolders]);

    return {
        files,
        fileTree,
        actions: {
            addFile,
            createFolder,
            deleteNode,
            renameNode,
            toggleFolder
        },
        getApiPayload
    };
}
