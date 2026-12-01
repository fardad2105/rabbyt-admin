"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "./button";

/** Native <dialog> confirmation, matching the prototype's modal pattern. */
export function ConfirmDialog({
  open,
  eyebrow,
  title,
  children,
  confirmLabel,
  cancelLabel,
  danger,
  pending,
  onConfirm,
  onClose,
}: {
  open: boolean;
  eyebrow: string;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="confirm-title"
      className="m-auto w-[min(520px,calc(100vw-32px))] rounded-card bg-surface p-0 text-ink shadow-pop backdrop:bg-plum/40 backdrop:backdrop-blur-[2px]"
    >
      <div className="p-7">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold tracking-[1.4px] text-primary">{eyebrow}</span>
          <button type="button" onClick={onClose} className="text-sm font-semibold text-link hover:underline">
            Close
          </button>
        </div>
        <h2 id="confirm-title" className="mt-3 font-display text-2xl font-semibold">
          {title}
        </h2>
        <div className="mt-3 text-sm text-ink-2">{children}</div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? "danger" : "primary"} disabled={pending} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
