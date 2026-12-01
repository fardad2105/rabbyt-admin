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
    <div className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-full bg-surface py-2 pl-6 pr-2 shadow-card">
      <span className="flex items-center gap-2 text-[15px] font-bold text-ink">
        <Icon className="size-4 text-primary" aria-hidden />
        {active?.label ?? "Overview"}
      </span>
      <label className="flex items-center gap-3 text-sm font-semibold text-muted">
        Campaign section
        <span className="relative">
          <select
            value={active?.href ?? ""}
            onChange={(e) => router.push(e.target.value as Route)}
            className="h-10 cursor-pointer appearance-none rounded-full bg-primary pl-5 pr-10 text-sm font-bold text-white shadow-primary focus:outline-none"
          >
            {sections.map((s) => (
              <option key={s.key} value={s.href}>
                {s.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-white" aria-hidden />
        </span>
      </label>
    </div>
  );
}
