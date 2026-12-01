"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, CircleHelp, X } from "lucide-react";
import type { ShellVM } from "@/services/schemas";
import { cn } from "@/lib/utils/cn";
import { navIcons, sectionIcons } from "./icons";
import { useMenu } from "./menu-state";

function isNavActive(pathname: string, key: ShellVM["nav"][number]["key"], href: string) {
  if (key === "campaigns") return pathname === "/";
  if (key === "settings") return pathname.startsWith("/settings");
  if (key === "reports") return pathname === "/reports" || pathname.endsWith("/reporting");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isSectionActive(pathname: string, href: string, key: string, campaignRoot: string) {
  const path = href.split("?")[0]!;
  return key === "overview" ? pathname === campaignRoot : pathname.startsWith(path);
}

/** Port of the prototype sidebar: workspace tools, then an expandable tree of campaigns. */
export function Sidebar({ shell }: { shell: ShellVM }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const { open, setOpen } = useMenu();
  const currentCampaign = pathname.match(/^\/campaigns\/([^/]+)/)?.[1];
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  return (
    <>
      <div
        aria-hidden
        onClick={() => setOpen(false)}
        className={cn(
          "fixed inset-0 z-40 bg-plum/30 backdrop-blur-[2px] transition-opacity lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        id="workspace-nav"
        aria-label="Workspace navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col rounded-r-[36px] bg-sidebar text-sidebar-ink shadow-card transition-transform duration-200 lg:translate-x-0",
          "pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-start justify-between px-6 pb-6 pt-7">
          <Link href="/" className="block font-display text-[26px] font-bold leading-tight text-ink" onClick={() => setOpen(false)}>
            Rabbyt Hole
            <span className="mt-1.5 block font-sans text-[10px] font-bold tracking-[1.7px] text-primary">
              CAMPAIGN OPERATIONS
            </span>
          </Link>
          <button
            type="button"
            className="rounded-full p-1.5 text-sidebar-muted hover:bg-lilac hover:text-primary lg:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pb-4 pl-4 pr-3 [scrollbar-color:#cfd5f3_transparent] [scrollbar-width:thin]">
          <nav aria-label="Workspace tools" className="space-y-1">
            {shell.nav.map((item) => {
              const Icon = navIcons[item.key];
              const active = isNavActive(pathname, item.key, item.href);
              return (
                <Link
                  key={item.key}
                  href={item.href as Route}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 px-4 text-[15px] transition-colors",
                    // The active tab reaches the rail edge and takes the canvas colour,
                    // so it reads as part of the page it opens.
                    active
                      ? "-mr-3 rounded-l-full bg-canvas font-bold text-primary"
                      : "rounded-full font-semibold text-sidebar-ink hover:bg-surface-2 hover:text-primary",
                  )}
                >
                  <Icon className="size-[18px] shrink-0" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-8 flex items-center justify-between px-4 text-[11px] font-bold tracking-[1.4px] text-sidebar-muted">
            <span>YOUR CAMPAIGNS</span>
            <span className="tabular">{shell.campaigns.length}</span>
          </div>

          <nav aria-label="Client campaigns" className="mt-3 space-y-1">
            {shell.campaigns.length === 0 ? (
              <p className="px-4 text-[13px] text-sidebar-muted">Campaigns you can access appear here.</p>
            ) : null}
            {shell.campaigns.map((c) => {
              const root = `/campaigns/${c.id}`;
              const isCurrent = currentCampaign === c.id;
              const isOpen = expanded[c.id] ?? isCurrent;
              return (
                <div key={c.id} className={cn("rounded-2xl", isCurrent && "bg-surface-2")}>
                  <div className="flex items-center">
                    <Link
                      href={root as Route}
                      onClick={() => setOpen(false)}
                      aria-current={pathname === root ? "page" : undefined}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2.5 py-2.5 hover:bg-surface-2"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-lilac text-[11px] font-bold text-primary">
                        {c.initials}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold leading-5 text-ink">{c.title}</span>
                        <span className="block text-xs leading-5 text-sidebar-muted">{c.subtitle}</span>
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setExpanded((all) => ({ ...all, [c.id]: !isOpen }))}
                      aria-expanded={isOpen}
                      aria-controls={`campaign-sections-${c.id}`}
                      aria-label={`${isOpen ? "Collapse" : "Expand"} ${c.title} sections`}
                      className="mr-1 rounded-full p-1.5 text-sidebar-muted hover:bg-lilac hover:text-primary"
                    >
                      <ChevronDown className={cn("size-4 transition-transform", isOpen && "rotate-180")} />
                    </button>
                  </div>
                  <nav
                    id={`campaign-sections-${c.id}`}
                    aria-label={`${c.title} sections`}
                    hidden={!isOpen}
                    className="space-y-0.5 pb-2 pl-[50px] pr-2"
                  >
                    {c.sections.map((section) => {
                      const Icon = sectionIcons[section.key];
                      const active = isCurrent && isSectionActive(pathname, section.href, section.key, root);
                      const tabRules = section.href.includes("tab=rules") && params.get("tab") === "rules";
                      return (
                        <Link
                          key={section.key}
                          href={section.href as Route}
                          onClick={() => setOpen(false)}
                          aria-current={active || tabRules ? "page" : undefined}
                          className={cn(
                            "flex items-center gap-2.5 rounded-full px-3 py-1.5 text-[13px]",
                            active ? "bg-lilac font-bold text-primary" : "font-semibold text-sidebar-muted hover:text-primary",
                          )}
                        >
                          <Icon className="size-3.5 shrink-0" aria-hidden />
                          {section.label}
                        </Link>
                      );
                    })}
                  </nav>
                </div>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-line px-6 py-5">
          <Link href="/guide" className="flex items-center gap-2 text-sm font-bold text-primary hover:text-primary-hover">
            <CircleHelp className="size-4" aria-hidden />
            Setup guide
          </Link>
          <p className="mt-1.5 text-xs leading-5 text-sidebar-muted">
            Choose a campaign. Your role determines the available actions.
          </p>
        </div>
      </aside>
    </>
  );
}
