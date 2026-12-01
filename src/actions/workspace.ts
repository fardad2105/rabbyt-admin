"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api } from "@/services";
import type { ActionResult } from "@/services/schemas";
import { PREVIEW_USER_COOKIE, WORKSPACE_COOKIE } from "@/server/store";

const cookieOptions = { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 } as const;

/** Access preview: act as another member. A local test control, not authentication. */
export async function switchPreviewUser(userId: string): Promise<ActionResult> {
  const id = z.string().min(1).max(100).parse(userId);
  const shell = await api.workspace.getShell();
  const user = shell.previewUsers.find((u) => u.id === id);
  if (!user) return { ok: false, message: "Choose an active local account." };
  (await cookies()).set(PREVIEW_USER_COOKIE, id, cookieOptions);
  revalidatePath("/", "layout");
  return { ok: true, message: `Previewing as ${user.name}.` };
}

export async function switchWorkspace(workspaceId: string): Promise<ActionResult> {
  const id = z.string().min(1).max(100).parse(workspaceId);
  const shell = await api.workspace.getShell();
  if (!shell.workspaces.some((w) => w.id === id)) {
    return { ok: false, message: "This workspace is outside your membership." };
  }
  (await cookies()).set(WORKSPACE_COOKIE, id, cookieOptions);
  revalidatePath("/", "layout");
  return { ok: true, message: `Switched to ${shell.workspaces.find((w) => w.id === id)!.name}.`, redirectTo: "/" };
}

export async function resetPreview(): Promise<ActionResult> {
  const result = await api.workspace.resetPreview();
  if (result.ok) {
    const jar = await cookies();
    jar.delete(PREVIEW_USER_COOKIE);
    jar.delete(WORKSPACE_COOKIE);
    revalidatePath("/", "layout");
  }
  return result;
}
