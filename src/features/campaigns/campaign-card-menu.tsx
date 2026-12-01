"use client";

import { useState } from "react";
import { moveCampaignToTrash } from "@/actions/campaigns";
import { Popover } from "@/components/shell/popover";
import { useAction } from "@/components/shell/toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function DeleteCampaignButton({
  campaignId,
  title,
  render,
}: {
  campaignId: string;
  title: string;
  render: (open: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  return (
    <>
      {render(() => setOpen(true))}
      <ConfirmDialog
        open={open}
        eyebrow="DELETE CAMPAIGN"
        title="Move this campaign to Trash?"
        confirmLabel="Move to Trash"
        cancelLabel="Keep campaign"
        danger
        pending={pending}
        onClose={() => setOpen(false)}
        onConfirm={() => run(() => moveCampaignToTrash(campaignId), () => setOpen(false))}
      >
        <p className="font-semibold text-ink">{title}</p>
        <div className="mt-3 rounded-2xl bg-lilac p-4">
          <p className="font-semibold text-ink">You can restore it later.</p>
          <p className="mt-1">
            The campaign leaves active navigation. Its stock, activity, access and drafts are retained in Trash.
          </p>
        </div>
      </ConfirmDialog>
    </>
  );
}

export function CampaignCardMenu({ campaignId, title }: { campaignId: string; title: string }) {
  return (
    <DeleteCampaignButton
      campaignId={campaignId}
      title={title}
      render={(openDialog) => (
        <Popover
          align="right"
          label={`Actions for ${title}`}
          panelClassName="w-48 p-1.5"
          trigger={
            <span className="flex size-8 cursor-pointer items-center justify-center rounded-full text-lg leading-none text-muted hover:bg-lilac hover:text-primary">
              •••
            </span>
          }
        >
          {(close) => (
            <button
              type="button"
              onClick={() => {
                close();
                openDialog();
              }}
              className="w-full rounded-xl px-3 py-2 text-left text-sm font-bold text-red-ink hover:bg-red-bg"
            >
              Delete campaign
            </button>
          )}
        </Popover>
      )}
    />
  );
}
