import type { ReactNode } from "react";
import { Suspense } from "react";
import { api } from "@/services";
import { AccessPreviewBar, Topbar } from "@/components/shell/topbar";
import { Sidebar } from "@/components/shell/sidebar";
import { MenuProvider } from "@/components/shell/menu-state";
import { ToastProvider } from "@/components/shell/toast";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const shell = await api.workspace.getShell();

  return (
    <ToastProvider>
      <MenuProvider>
        <a
          href="#main"
          className="sr-only z-[80] rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        <Suspense>
          <Sidebar shell={shell} />
        </Suspense>
        <div className="min-h-dvh bg-canvas lg:pl-[248px]" style={{ ["--client-accent" as string]: shell.workspace.accent }}>
          <Topbar shell={shell} />
          <AccessPreviewBar shell={shell} />
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1560px] px-4 pb-10 pt-8 outline-none sm:px-8 lg:px-12">
            {children}
          </main>
          <footer className="px-4 pb-8 text-xs font-semibold text-muted sm:px-8 lg:px-12">
            {shell.workspace.name} · Campaign operations
          </footer>
        </div>
      </MenuProvider>
    </ToastProvider>
  );
}
