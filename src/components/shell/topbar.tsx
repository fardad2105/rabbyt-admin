"use client";

import Link from "next/link";
import { Check, ChevronDown, House, Menu, Plus } from "lucide-react";
import type { ShellVM } from "@/services/schemas";
import { resetPreview, switchPreviewUser, switchWorkspace } from "@/actions/workspace";
import { Button } from "@/components/ui/button";
import { initials } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { Popover } from "./popover";
import { useAction, useToast } from "./toast";
import { useMenu } from "./menu-state";

function WorkspaceSwitcher({ shell }: { shell: ShellVM }) {
  const { run } = useAction();
  const toast = useToast();
  return (
    <Popover
      label={`Switch workspace. Current workspace: ${shell.workspace.name}`}
      panelClassName="w-72"
      trigger={
        <span className="flex cursor-pointer flex-col rounded-lg px-2 py-1 text-left hover:bg-lilac-2">
          <span className="text-xs text-muted">Workspace</span>
          <span className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            {shell.workspace.name}
            <ChevronDown className="size-4" aria-hidden />
          </span>
        </span>
      }
    >
      {(close) => (
        <>
          <p className="px-2.5 pb-2 pt-1 text-xs font-semibold text-muted">Your workspaces</p>
          <nav aria-label="Choose a workspace">
            {shell.workspaces.map((w) => {
              const current = w.id === shell.workspace.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  aria-current={current ? "true" : undefined}
                  onClick={() => {
                    close();
                    if (!current) run(() => switchWorkspace(w.id));
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-lilac-2"
                >
                  <span className="flex size-7 items-center justify-center rounded-md bg-lilac text-[11px] font-semibold text-accent">
                    {initials(w.name)}
                  </span>
                  <span className="flex-1 font-medium text-ink">{w.name}</span>
                  {current ? <Check className="size-4 text-accent" aria-label="Current workspace" /> : null}
                </button>
              );
            })}
          </nav>
          {shell.isPlatformAdmin ? (
            <div className="mt-1 border-t border-line pt-1">
              <button
                type="button"
                onClick={() => {
                  close();
                  toast({ ok: false, message: "Creating workspaces is ported with Workspace settings." });
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-semibold text-link hover:bg-lilac-2"
              >
                <Plus className="size-4" aria-hidden />
                Create workspace
              </button>
            </div>
          ) : null}
        </>
      )}
    </Popover>
  );
}

function PreviewInfo({ shell }: { shell: ShellVM }) {
  const { run, pending } = useAction();
  return (
    <Popover
      align="right"
      label="About this preview"
      panelClassName="w-80 p-4"
      trigger={
        <span className="cursor-pointer rounded-full border border-line-strong px-2.5 py-1 text-xs font-semibold text-ink-2 hover:bg-lilac-2">
          Preview
        </span>
      }
    >
      {(close) => (
        <div className="space-y-3 text-[13px] leading-5 text-ink-2">
          <p>
            Preview data. Changes are kept by the preview server until it restarts. No live game, reward delivery or
            invitation is sent. Access preview lets you inspect roles.
          </p>
          {shell.isPlatformAdmin ? (
            <Button
              variant="quiet"
              size="sm"
              disabled={pending}
              onClick={() => {
                if (!confirm("Restore the six shared demo campaigns, reward stock and sample activity?")) return;
                close();
                run(resetPreview);
              }}
            >
              Reset preview
            </Button>
          ) : null}
        </div>
      )}
    </Popover>
  );
}

export function Topbar({ shell }: { shell: ShellVM }) {
  const { open, setOpen } = useMenu();
  return (
    <header className="flex min-h-[70px] items-center gap-3 border-b border-line bg-surface px-4 pt-[env(safe-area-inset-top)] sm:px-8">
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-lg border border-line-strong px-3 py-2 text-sm font-semibold text-ink-2 lg:hidden"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="workspace-nav"
      >
        <Menu className="size-4" aria-hidden />
        Menu
      </button>
      <WorkspaceSwitcher shell={shell} />
      <div className="ml-auto flex items-center gap-3">
        {shell.canViewWorkspace ? (
          <Link
            href="/settings/access"
            className="hidden items-center gap-2 text-sm text-ink-2 hover:text-ink sm:inline-flex"
          >
            <House className="size-4" aria-hidden />
            Your access
          </Link>
        ) : null}
        <PreviewInfo shell={shell} />
      </div>
    </header>
  );
}

export function AccessPreviewBar({ shell }: { shell: ShellVM }) {
  const { run, pending } = useAction();
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 border-b border-line bg-[#ece8ef] px-4 py-2.5 text-sm sm:px-8",
        pending && "opacity-70",
      )}
    >
      <span className="font-semibold text-ink-2">Access preview</span>
      <label className="relative">
        <span className="sr-only">Preview member</span>
        <select
          value={shell.user.id}
          disabled={pending}
          onChange={(e) => run(() => switchPreviewUser(e.target.value))}
          className="max-w-[78vw] appearance-none bg-transparent py-1 pl-2 pr-8 text-right font-semibold text-ink focus:outline-none sm:max-w-none"
        >
          {shell.previewUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} · {u.accessLabel}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-1 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      </label>
    </div>
  );
}
