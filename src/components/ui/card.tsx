import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";

export function Panel({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("rounded-card border border-line bg-surface shadow-card", className)} {...props} />;
}
