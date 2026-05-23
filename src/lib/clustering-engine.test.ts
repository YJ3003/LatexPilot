import { clusterDiagnostics } from "./clustering-engine";
import { DiagnosticItem } from "./repair-types";

// Simple test runner
async function test(name: string, fn: () => void) {
    try {
        fn();
        console.log(`✅ ${name} passed`);
    } catch (e: any) {
        console.error(`❌ ${name} failed:`, e.message);
        process.exit(1);
    }
}

function expect(actual: any) {
    return {
        toBe: (expected: any) => {
            if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`);
        },
        toHaveProperty: (prop: string) => {
            if (actual && typeof actual === 'object' && !(prop in actual)) throw new Error(`Expected property ${prop} to exist`);
        },
        not: {
            toHaveProperty: (prop: string) => {
                 if (actual && typeof actual === 'object' && (prop in actual)) throw new Error(`Expected property ${prop} NOT to exist`);
            }
        },
        toIntBe: (expected: number) => {
             if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`);
        }
    };
}

const mockDiag = (id: string, line: number, msg: string, intent: string = ""): DiagnosticItem => ({
    id,
    error: { message: msg, type: "error", line },
    intent,
    options: []
});

async function runTests() {
    await test("groups errors on the same line", () => {
        const input = [
            mockDiag("1", 5, "Error A"),
            mockDiag("2", 5, "Error B")
        ];
        const result = clusterDiagnostics(input);
        
        expect(result.length).toBe(1); // 1 cluster
        expect(result[0]).toHaveProperty("relatedDiagnostics");
        // @ts-ignore
        expect(result[0].relatedDiagnostics.length).toBe(2);
    });

    await test("groups cascading 'Missing }' errors", () => {
        const input = [
            mockDiag("1", 10, "Missing } inserted"),
            mockDiag("2", 11, "Something else broken"), // cascading
            mockDiag("3", 12, "Another cascade")       // cascading
        ];
        const result = clusterDiagnostics(input);
        
        expect(result.length).toBe(1);
        // @ts-ignore
        expect(result[0].relatedDiagnostics.length).toBe(3);
        // @ts-ignore
        if (!result[0].mainMessage.includes("Missing } inserted")) throw new Error("Main message missing root cause");
    });

    await test("keeps unrelated errors separate", () => {
        const input = [
            mockDiag("1", 10, "Error A"),
            mockDiag("2", 20, "Error B")
        ];
        const result = clusterDiagnostics(input);
        
        expect(result.length).toBe(2);
        expect(result[0]).not.toHaveProperty("relatedDiagnostics"); 
        expect(result[1]).not.toHaveProperty("relatedDiagnostics");
    });
}

runTests();
