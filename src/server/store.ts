import "server-only";
import { cookies } from "next/headers";
import { freshTeamPreview } from "@/domain/team-preview.ts";
import { visibleWorkspaces } from "@/domain/access.ts";
import type { State } from "@/domain/model.ts";

/**
 * Mock backend state.
 *
 * Holds the prototype's demo state (team-demo.json) in server memory and runs
 * the prototype's domain functions against it. It stands in for the real
 * backend until DATA_SOURCE=http. Changes last until the server restarts;
 * "Reset preview" restores the published demo.
 *
 * The prototype switched member and workspace in the browser. Here both live
 * in cookies, and are applied to the state before every read or write.
 */

export const PREVIEW_USER_COOKIE = "rabbyt-preview-user";
export const WORKSPACE_COOKIE = "rabbyt-workspace";

interface Store {
  state: State;
  defaultUserId: string;
  defaultWorkspaceId: string;
}

const holder = globalThis as unknown as { __rabbytStore?: Store };

function createStore(): Store {
  const state = freshTeamPreview();
  return { state, defaultUserId: state.access.sessionUserId, defaultWorkspaceId: state.activeClient };
}

function store() {
  return (holder.__rabbytStore ??= createStore());
}

export function resetStore() {
  holder.__rabbytStore = createStore();
}

async function applySession(s: State) {
  const jar = await cookies();
  const { defaultUserId, defaultWorkspaceId } = store();
  const userId = jar.get(PREVIEW_USER_COOKIE)?.value;
  s.access.sessionUserId =
    userId && s.access.users.some((u) => u.id === userId && u.status === "active") ? userId : defaultUserId;

  const workspaceId = jar.get(WORKSPACE_COOKIE)?.value ?? defaultWorkspaceId;
  const allowed = visibleWorkspaces(s);
  s.activeClient = allowed.some((w) => w.id === workspaceId)
    ? workspaceId
    : (allowed[0]?.id ?? defaultWorkspaceId);
}

/**
 * Runs a synchronous domain read or write with the caller's session applied.
 * Domain functions are synchronous, so no other request can interleave
 * between applying the session and running `fn`.
 */
export async function withState<T>(fn: (s: State) => T): Promise<T> {
  const s = store().state;
  await applySession(s);
  return fn(s);
}
