"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api } from "@/services";
import type { ActionResult } from "@/services/schemas";

const Id = z.string().min(1).max(120);

async function run(fn: () => Promise<ActionResult>): Promise<ActionResult> {
  const result = await fn();
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function duplicateCampaign(id: string) {
  return run(() => api.campaigns.duplicate(Id.parse(id)));
}

export async function setCampaignArchived(id: string, archived: boolean) {
  return run(() => api.campaigns.setArchived(Id.parse(id), z.boolean().parse(archived)));
}

export async function moveCampaignToTrash(id: string) {
  return run(() => api.campaigns.moveToTrash(Id.parse(id)));
}

export async function restoreCampaignFromTrash(id: string) {
  return run(() => api.campaigns.restoreFromTrash(Id.parse(id)));
}
