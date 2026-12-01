import "server-only";
import { z } from "zod";
import { request } from "@/lib/api/http-client";
import { ApiError } from "@/lib/api/errors";
import type { Services } from "./contracts";
import {
  CampaignHeaderSchema,
  CampaignHubSchema,
  CampaignOverviewSchema,
  ShellSchema,
  type ActionResult,
} from "./schemas";

/**
 * Real backend implementation. Endpoints are listed in README.md
 * ("Backend contract"). The backend returns the same view-models the mock
 * builds, validated against the schemas in ./schemas.ts.
 */

const ActionResultSchema = z.union([
  z.object({ ok: z.literal(true), message: z.string(), redirectTo: z.string().optional() }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);

async function post(path: string, body?: unknown): Promise<ActionResult> {
  try {
    return await request(path, { method: "POST", body, schema: ActionResultSchema, cache: "no-store" });
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) {
      const parsed = ActionResultSchema.safeParse(safeJson(error.details));
      if (parsed.success) return parsed.data;
    }
    return { ok: false, message: "The change couldn’t be saved. Try again in a moment." };
  }
}

function safeJson(value: unknown) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

const id = encodeURIComponent;

export function createHttpServices(): Services {
  return {
    workspace: {
      getShell: () => request("/shell", { schema: ShellSchema, cache: "no-store" }),
      resetPreview: async () => ({ ok: false, message: "Reset is only available in the preview." }),
    },
    campaigns: {
      getHub: (query) => request("/campaigns/hub", { schema: CampaignHubSchema, query: { ...query }, cache: "no-store" }),
      getOverview: async (campaignId) => {
        try {
          return await request(`/campaigns/${id(campaignId)}/overview`, {
            schema: CampaignOverviewSchema,
            cache: "no-store",
          });
        } catch (error) {
          if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null;
          throw error;
        }
      },
      getHeader: async (campaignId) => {
        try {
          return await request(`/campaigns/${id(campaignId)}/header`, { schema: CampaignHeaderSchema, cache: "no-store" });
        } catch (error) {
          if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null;
          throw error;
        }
      },
      duplicate: (campaignId) => post(`/campaigns/${id(campaignId)}/duplicate`),
      setArchived: (campaignId, archived) => post(`/campaigns/${id(campaignId)}/archive`, { archived }),
      moveToTrash: (campaignId) => post(`/campaigns/${id(campaignId)}/trash`),
      restoreFromTrash: (campaignId) => post(`/campaigns/${id(campaignId)}/restore`),
    },
  };
}
