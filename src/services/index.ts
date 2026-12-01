import "server-only";
import { env } from "@/config/env";
import type { Services } from "./contracts";
import { createHttpServices } from "./http";
import { createMockServices } from "./mock";

/**
 * The single entry point UI code uses to reach data.
 *
 *   import { api } from "@/services";
 *   const hub = await api.campaigns.getHub({ status: "", q: "" });
 *
 * DATA_SOURCE=http switches every screen to the real backend.
 */
export const api: Services = env.DATA_SOURCE === "http" ? createHttpServices() : createMockServices();

export type * from "./contracts";
export type * from "./schemas";
