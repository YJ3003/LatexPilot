import { useEffect } from 'react';

interface ShortcutHandlers {
    onCompile?: () => void;
    onQuickSwitcher?: () => void;
    onNewFile?: () => void;
    onCloseFile?: () => void;
    onZoomIn?: () => void;
    onZoomOut?: () => void;
    onZoomReset?: () => void;
    onSyncTex?: () => void;
}

export function useShortcuts(handlers: ShortcutHandlers) {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Check for Cmd (Mac) or Ctrl (Windows/Linux)
            const isMod = e.metaKey || e.ctrlKey;
            
            // Ignore if no modifier is pressed (unless we add single key shortcuts later)
            if (!isMod) return;

            // SCOPING:
            // If the target is an input or textarea, we generally want to allow broadly used shortcuts (like Copy/Paste),
            // BUT Overleaf overrides Cmd+S, Cmd+P, etc. even in inputs.
            // However, we MUST NOT override standard text editing behavior like Cmd+C, Cmd+V, Cmd+Z (handled by editor).
            const target = e.target as HTMLElement;
            const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
            
            // Special Case: IF we are in a "modal" input (like rename), we might want to block global shortcuts?
            // User requirement: "Be disabled when user is typing inside modal / input (rename, create file, etc.)"
            // Implementation: We can check for specific classes or attributes? 
            // Better: If it's an input, disable most shortcuts, EXCEPT maybe Save?
            // Actually, user said: "Shortcuts should... Be disabled when user is typing inside modal / input"
            // So if isInput is true, we return.
            // UNLESS it's the Monaco Editor? Monaco handles its own events, or bubbles?
            // Monaco usually captures keys. If we bind to window, we intercept.
            // If target is the textarea of Monaco, we might want to allow Cmd+S?
            
            // Let's refine "isInput". 
            // If it's a standard HTML input (rename/create), we ignore. 
            // Monaco uses a textarea but usually with specific classes.
            // For now, let's obey the rule: "Disabled when user is typing inside modal / input".
            // We assume "input" means the rename/create inputs we made.
            
            if (isInput && !target.classList.contains("monaco-mouse-cursor-text")) { 
                // Monaco's textarea usually not easy to distinguish by class alone reliably without checking parents.
                // But for our "rename" inputs, they are simple <input>.
                // So if tagName === INPUT, return.
                if (target.tagName === 'INPUT') return; 
            }
            
            switch (e.key.toLowerCase()) {
                case 's':
                    e.preventDefault();
                    handlers.onCompile?.();
                    break;
                case 'p':
                    e.preventDefault();
                    handlers.onQuickSwitcher?.();
                    break;
                case 'n':
                    e.preventDefault();
                    handlers.onNewFile?.();
                    break;
                case 'w':
                    e.preventDefault();
                    handlers.onCloseFile?.();
                    break;
                case '=':
                    e.preventDefault();
                    handlers.onZoomIn?.();
                    break;
                case '-':
                    e.preventDefault();
                    handlers.onZoomOut?.();
                    break;
                case '0':
                    e.preventDefault();
                    handlers.onZoomReset?.();
                    break;
                case 'l':
                    e.preventDefault();
                    handlers.onSyncTex?.();
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handlers]);
}
