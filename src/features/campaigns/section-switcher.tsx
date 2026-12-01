"use client";

import { useRouter } from "next/navigation";
import type { Route } from "next";
import { ChevronDown } from "lucide-react";
import type { CampaignHeaderVM, CampaignSectionKey } from "@/services/schemas";
import { sectionIcons } from "@/components/shell/icons";

/** The prototype's "Campaign section" switcher under the campaign header. */
export function SectionSwitcher({ sections, current }: { sections: CampaignHeaderVM["sections"]; current: CampaignSectionKey }) {
  const router = useRouter();
  const active = sections.find((s) => s.key === current);
  const Icon = sectionIcons[current];
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-y border-line py-3">
      <span className="flex items-center gap-2 text-[15px] font-semibold text-ink">
        <Icon className="size-4 text-accent" aria-hidden />
        {active?.label ?? "Overview"}
      </span>
      <label className="flex items-center gap-3 text-sm text-muted">
        Campaign section
        <span className="relative">
          <select
            value={active?.href ?? ""}
            onChange={(e) => router.push(e.target.value as Route)}
            className="h-9 appearance-none rounded-lg border border-line-strong bg-surface pl-3 pr-9 text-sm font-medium text-ink focus:border-accent focus:outline-none"
          >
            {sections.map((s) => (
              <option key={s.key} value={s.href}>
                {s.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        </span>
      </label>
    </div>
  );
}
