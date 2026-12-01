import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Status pills: yellow needs attention, teal is done, periwinkle is in progress. */
export type Tone = "neutral" | "lilac" | "amber" | "green" | "red";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-2 text-ink-2",
  lilac: "bg-lilac text-primary",
  amber: "bg-amber-bg text-amber-ink",
  green: "bg-green-bg text-green-ink",
  red: "bg-red-bg text-red-ink",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
