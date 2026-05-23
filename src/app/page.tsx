import { FilePlus2, Wrench } from "lucide-react";
import { OptionCard } from "@/components/ui/option-card";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12 md:px-24 md:py-24">
      <div className="z-10 w-full max-w-5xl items-center justify-between font-mono text-sm lg:flex">
        {/* Optional decorative background elements could go here */}
      </div>

      <div className="text-center mb-16 space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-6xl md:text-7xl">
          Latex<span className="text-primary">Pilot</span>
        </h1>
        <p className="max-w-2xl mx-auto text-lg text-muted-foreground sm:text-xl">
          The AI-powered copilot for LaTeX. Create beautiful documents or fix existing ones with ease.
        </p>
      </div>

      <div className="grid w-full max-w-4xl grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8 animate-in fade-in slide-in-from-bottom-8 duration-1000 delay-200 fill-mode-backwards">
        <OptionCard
          title="Create Mode"
          description="Generate clean, compilable LaTeX code from scratch using natural language prompts."
          href="/create"
          icon={<FilePlus2 className="h-6 w-6" />}
          gradient="bg-gradient-to-br from-blue-500/20 to-purple-500/20"
        />
        
        <OptionCard
          title="Repair Mode"
          description="Paste existing LaTeX to identify errors, refactor code, and improve formatting."
          href="/repair"
          icon={<Wrench className="h-6 w-6" />}
          gradient="bg-gradient-to-br from-emerald-500/20 to-teal-500/20"
        />
      </div>

      {/* <footer className="mt-20 text-center text-sm text-muted-foreground animate-in fade-in duration-1000 delay-500">
        <p>© 2026 LatexPilot. Built for speed and precision.</p>
      </footer> */}
    </main>
  );
}
