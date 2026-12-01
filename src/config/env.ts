import "server-only";
import { z } from "zod";

/**
 * Server-side environment, validated once at startup.
 * Nothing in here is exposed to the browser.
 */
const EnvSchema = z.object({
  DATA_SOURCE: z.enum(["mock", "http"]).default("mock"),
  API_BASE_URL: z.url().optional(),
  API_TOKEN: z.string().optional(),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
}

if (parsed.data.DATA_SOURCE === "http" && !parsed.data.API_BASE_URL) {
  throw new Error("API_BASE_URL is required when DATA_SOURCE=http.");
}

export const env = parsed.data;
