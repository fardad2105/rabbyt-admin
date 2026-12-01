import "server-only";
import { withState, resetStore } from "@/server/store";
import type { Services } from "../contracts";
import type { ActionResult } from "../schemas";
import { buildShell } from "./shell";
import { buildHeader, buildHub, buildOverview, campaignActions } from "./campaigns";
import { scopedCampaign } from "@/domain/model.ts";
import { isPlatformAdmin } from "@/domain/access.ts";

/** Converts the domain's thrown errors into the action result the UI shows. */
async function act(fn: Parameters<typeof withState<ActionResult>>[0]): Promise<ActionResult> {
  try {
    return await withState(fn);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "The change couldn’t be saved." };
  }
}

export function createMockServices(): Services {
  return {
    workspace: {
      getShell: () => withState(buildShell),
      resetPreview: async () => {
        const allowed = await withState(isPlatformAdmin);
        if (!allowed) return { ok: false, message: "Only the local platform administrator can reset this prototype." };
        resetStore();
        return { ok: true, message: "Demo reset. Seeded clients, campaigns and default filters restored.", redirectTo: "/" };
      },
    },
    campaigns: {
      getHub: (query) => withState((s) => buildHub(s, query)),
      getOverview: (id) => withState((s) => buildOverview(s, id)),
      getHeader: (id) =>
        withState((s) => {
          const c = scopedCampaign(s, id);
          return c && !c.deletedAt ? buildHeader(s, c) : null;
        }),
      duplicate: (id) => act((s) => campaignActions.duplicate(s, id)),
      setArchived: (id, archived) => act((s) => campaignActions.setArchived(s, id, archived)),
      moveToTrash: (id) => act((s) => campaignActions.moveToTrash(s, id)),
      restoreFromTrash: (id) => act((s) => campaignActions.restoreFromTrash(s, id)),
    },
  };
}
