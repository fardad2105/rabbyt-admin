"use client";

import Link from "next/link";
import { restoreCampaignFromTrash } from "@/actions/campaigns";
import type { TrashRowVM } from "@/services/schemas";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useAction } from "@/components/shell/toast";
import { formatUtc } from "@/lib/utils/format";

/** Port of `campaignTrashPage` (campaign-trash-ui.ts). */
export function TrashList({ rows }: { rows: TrashRowVM[] }) {
  const { run, pending } = useAction();
  return (
    <>
      <div className="mb-6">
        <Link href="/" className="text-sm font-semibold text-link hover:underline">
          Back to campaigns
        </Link>
        <p className="mt-4 text-[11px] font-semibold tracking-[1.4px] text-muted">CAMPAIGNS · TRASH</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-[-0.5px] text-ink">Room for what’s next.</h2>
        <p className="mt-1 text-sm text-ink-2">
          Deleted campaigns stay recoverable with their stock, activity and access intact.
        </p>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="Trash is empty." description="Unapproved campaigns you delete will appear here." />
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center gap-4 rounded-[14px] border border-line bg-surface px-5 py-4">
              <span className="flex size-10 items-center justify-center rounded-[10px] bg-lilac text-xs font-semibold text-accent">
                {row.initials}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-ink">{row.title}</h3>
                <p className="text-[13px] text-muted">
                  Deleted by {row.deletedBy} · {formatUtc(row.deletedAt)}
                </p>
              </div>
              <Button variant="quiet" disabled={pending} onClick={() => run(() => restoreCampaignFromTrash(row.id))}>
                Restore campaign
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-[13px] text-muted">
        Approved campaigns and reference campaigns are protected from deletion, including after archiving.
      </p>
    </>
  );
}
