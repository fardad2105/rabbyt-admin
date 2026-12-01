"use client";

import Link from "next/link";
import type { Route } from "next";
import { duplicateCampaign, setCampaignArchived } from "@/actions/campaigns";
import type { CampaignHeaderVM } from "@/services/schemas";
import { Popover } from "@/components/shell/popover";
import { useAction } from "@/components/shell/toast";
import { DeleteCampaignButton } from "./campaign-card-menu";

const item = "block w-full rounded-xl px-3 py-2 text-left text-sm font-semibold text-ink-2 hover:bg-lilac hover:text-primary";

/** The prototype's "•••" campaign menu (campaignFrameHeader). */
export function CampaignMoreMenu({ header }: { header: CampaignHeaderVM }) {
  const { run, pending } = useAction();
  const { more } = header;
  return (
    <DeleteCampaignButton
      campaignId={header.id}
      title={header.title}
      render={(openDelete) => (
        <Popover
          align="right"
          label="More campaign actions"
          panelClassName="w-64 p-1.5"
          trigger={
            <span className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-surface text-primary shadow-card hover:bg-lilac">
              •••
            </span>
          }
        >
          {(close) => (
            <>
              {more.canDuplicate ? (
                <button type="button" disabled={pending} className={item} onClick={() => { close(); run(() => duplicateCampaign(header.id)); }}>
                  Duplicate setup
                </button>
              ) : null}
              {more.manageAccessHref ? (
                <Link href={more.manageAccessHref as Route} className={item} onClick={close}>
                  Manage campaign access
                </Link>
              ) : null}
              {more.archive ? (
                <button
                  type="button"
                  disabled={pending}
                  className={item}
                  onClick={() => { close(); run(() => setCampaignArchived(header.id, more.archive === "archive")); }}
                >
                  {more.archive === "archive" ? "Archive campaign" : "Restore campaign"}
                </button>
              ) : null}
              {more.canDelete ? (
                <button type="button" className={`${item} text-red-ink hover:bg-red-bg hover:text-red-ink`} onClick={() => { close(); openDelete(); }}>
                  Delete campaign
                </button>
              ) : more.deleteBlockedReason ? (
                <p className="px-3 py-2 text-xs leading-5 text-muted">{more.deleteBlockedReason}</p>
              ) : null}
              <div className="my-1 border-t border-line" />
              <Link href={more.permissionsHref as Route} className={item} onClick={close}>
                View your permissions
              </Link>
            </>
          )}
        </Popover>
      )}
    />
  );
}
