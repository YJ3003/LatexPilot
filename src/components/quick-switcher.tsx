import { useState, useEffect, useRef } from 'react';
import { Search, FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FileNode } from '@/hooks/use-virtual-fs';

interface QuickSwitcherProps {
    isOpen: boolean;
    onClose: () => void;
    files: FileNode[]; // Flat list or tree? Flat is better for search.
    onSelect: (fileId: string) => void;
}

export function QuickSwitcher({ isOpen, onClose, files, onSelect }: QuickSwitcherProps) {
    const [query, setQuery] = useState("");
    const [selectedIndex, setSelectedIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);

    // Filter files
    const filtered = files.filter(f => 
        f.type === 'file' && 
        f.name.toLowerCase().includes(query.toLowerCase())
    ).slice(0, 10); // Limit results

    useEffect(() => {
        if (isOpen) {
            setQuery("");
            setSelectedIndex(0);
            // Small delay to ensure render
            setTimeout(() => inputRef.current?.focus(), 10);
        }
    }, [isOpen]);

    useEffect(() => {
        setSelectedIndex(0);
    }, [query]);

    // Keyboard Nav inside Search
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex(prev => Math.min(prev + 1, filtered.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex(prev => Math.max(prev - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (filtered[selectedIndex]) {
                onSelect(filtered[selectedIndex].id);
                onClose();
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-[20vh]" onClick={onClose}>
            <div 
                className="w-[500px] bg-[#1c1c1c] border border-white/10 rounded-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-100"
                onClick={e => e.stopPropagation()}
            >
                <div className="flex items-center gap-3 px-4 py-3 border-b border-white/5">
                    <Search className="w-4 h-4 text-muted-foreground" />
                    <input
                        ref={inputRef}
                        className="flex-1 bg-transparent outline-none text-sm text-white placeholder:text-muted-foreground/50"
                        placeholder="Go to file..."
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                    />
                    <span className="text-[10px] text-muted-foreground bg-white/5 px-1.5 py-0.5 rounded border border-white/5">ESC</span>
                </div>
                
                <div className="py-1 max-h-[300px] overflow-y-auto">
                    {filtered.length === 0 ? (
                        <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                            No matching files
                        </div>
                    ) : (
                        filtered.map((file, idx) => (
                            <button
                                key={file.id}
                                className={cn(
                                    "w-full text-left px-4 py-2 text-sm flex items-center gap-3",
                                    idx === selectedIndex ? "bg-indigo-500/20 text-indigo-200" : "text-gray-400 hover:bg-white/5"
                                )}
                                onClick={() => {
                                    onSelect(file.id);
                                    onClose();
                                }}
                                onMouseEnter={() => setSelectedIndex(idx)}
                            >
                                <FileText className="w-4 h-4 opacity-70" />
                                <span>{file.name}</span>
                                <span className="ml-auto text-xs text-muted-foreground/50 truncate max-w-[150px]">{file.id}</span>
                            </button>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
