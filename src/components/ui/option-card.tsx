"use client";

import Link from "next/link";
import { MoveRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface OptionCardProps {
  title: string;
  description: string;
  href: string;
  icon: React.ReactNode;
  gradient: string;
}

export function OptionCard({ title, description, href, icon, gradient }: OptionCardProps) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/5 bg-card p-8 transition-all hover:scale-[1.02] hover:border-white/10 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background"
      )}
    >
      <div
        className={cn(
          "absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-10",
          gradient
        )}
      />
      
      <div className="z-10 mb-8 flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
        {icon}
      </div>

      <div className="z-10">
        <h3 className="mb-2 text-2xl font-semibold tracking-tight text-foreground">
          {title}
        </h3>
        <p className="mb-6 text-muted-foreground">
          {description}
        </p>
        
        <div className="flex items-center text-sm font-medium text-primary opacity-0 transition-all duration-300 transform group-hover:translate-x-1 group-hover:opacity-100">
          Get Started <MoveRight className="ml-2 h-4 w-4" />
        </div>
      </div>
    </Link>
  );
}
