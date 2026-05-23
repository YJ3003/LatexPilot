import { DiagnosticItem, DiagnosticCluster } from "./repair-types";

/**
 * Clusters flat diagnostics into logical groups.
 * Used to reduce noise from cascading errors.
 */
export function clusterDiagnostics(diagnostics: DiagnosticItem[]): (DiagnosticItem | DiagnosticCluster)[] {
    if (diagnostics.length === 0) return [];

    // 1. Sort by line number
    const sorted = [...diagnostics].sort((a, b) => {
        const lineA = a.error.line || 0;
        const lineB = b.error.line || 0;
        return lineA - lineB;
    });

    const result: (DiagnosticItem | DiagnosticCluster)[] = [];
    let currentCluster: DiagnosticItem[] = [];

    // Helper to finalize a cluster
    const flushCluster = () => {
        if (currentCluster.length === 0) return;

        if (currentCluster.length === 1) {
            result.push(currentCluster[0]);
        } else {
            // Create a cluster
            const primary = currentCluster[0]; // Simplest heuristic: first error is root
            const cluster: DiagnosticCluster = {
                id: `cluster_${primary.id}`,
                primaryDiagnosticId: primary.id,
                rootCauseId: primary.id,
                mainMessage: `${primary.error.message} (+${currentCluster.length - 1} related)`,
                relatedDiagnostics: currentCluster
            };
            result.push(cluster);
        }
        currentCluster = [];
    };

    // 2. Iterate and group
    for (let i = 0; i < sorted.length; i++) {
        const current = sorted[i];
        
        if (currentCluster.length === 0) {
            currentCluster.push(current);
            continue;
        }

        const prev = currentCluster[currentCluster.length - 1];
        const root = currentCluster[0]; // The potential root cause
        const lineDiffFromPrev = (current.error.line || 0) - (prev.error.line || 0);
        const lineDiffFromRoot = (current.error.line || 0) - (root.error.line || 0);

        // CLUSTERING RULES
        // 1. Same Line: Always cluster (with immediate neighbor)
        const isSameLine = lineDiffFromPrev === 0;
        
        // 2. Cascading "Missing }" or environment issues
        // If the ROOT of the cluster was a blocking syntax error, next few lines are likely noise
        // We allow a larger window from the root (e.g. 3-4 lines)
        const isCascading = lineDiffFromRoot <= 3 && (
            root.error.message.includes("Missing }") || 
            root.error.message.includes("end occurred when") ||
            root.intent.includes("Unclosed")
        );

        if (isSameLine || isCascading) {
            currentCluster.push(current);
        } else {
            flushCluster();
            currentCluster.push(current);
        }
    }

    flushCluster();
    return result;
}
