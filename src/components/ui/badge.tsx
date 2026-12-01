import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Pill tones used by the prototype: amber needs attention, green is done, lilac is in progress. */
export type Tone = "neutral" | "lilac" | "amber" | "green" | "red";

const tones: Record<Tone, string> = {
  neutral: "border-line bg-surface-2 text-ink-2",
  lilac: "border-[#e2d6ea] bg-lilac text-[#5e4470]",
  amber: "border-[#f0dcb8] bg-amber-bg text-amber-ink",
  green: "border-[#c9e6d5] bg-green-bg text-green-ink",
  red: "border-[#f2cbd1] bg-red-bg text-red-ink",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-[3px] text-xs font-semibold whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
