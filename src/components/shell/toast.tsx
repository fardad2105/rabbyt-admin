"use client";

import { createContext, useCallback, useContext, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import type { ActionResult } from "@/services/schemas";
import { cn } from "@/lib/utils/cn";

interface Toast {
  id: number;
  ok: boolean;
  message: string;
}

const ToastContext = createContext<((toast: Omit<Toast, "id">) => void) | null>(null);

/** The prototype's notice banner, as a toast that survives client navigation. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((toast: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all.slice(-2), { ...toast, id }]);
    setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), 5200);
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-5 right-5 z-[70] flex w-[min(420px,calc(100vw-40px))] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              "pointer-events-auto flex animate-fade-in items-start gap-3 rounded-xl border bg-surface px-4 py-3 text-sm shadow-pop",
              t.ok ? "border-[#c9e6d5]" : "border-[#f2cbd1]",
            )}
          >
            {t.ok ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-ink" aria-hidden />
            ) : (
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-ink" aria-hidden />
            )}
            <p className="flex-1 text-ink">{t.message}</p>
            <button
              type="button"
              onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}
              className="text-muted hover:text-ink"
              aria-label="Dismiss"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const push = useContext(ToastContext);
  if (!push) throw new Error("useToast must be used inside <ToastProvider>");
  return push;
}

/** Runs a server action, shows its message, and follows `redirectTo`. */
export function useAction() {
  const toast = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const run = useCallback(
    (action: () => Promise<ActionResult>, onDone?: (result: ActionResult) => void) => {
      startTransition(async () => {
        let result: ActionResult;
        try {
          result = await action();
        } catch {
          result = { ok: false, message: "The change couldn’t be saved. Try again in a moment." };
        }
        toast({ ok: result.ok, message: result.message });
        if (result.ok && result.redirectTo) router.push(result.redirectTo as Route);
        else router.refresh();
        onDone?.(result);
      });
    },
    [router, toast],
  );

  return { run, pending };
}
