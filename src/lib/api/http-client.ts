import "server-only";
import type { z } from "zod";
import { cookies } from "next/headers";
import { env } from "@/config/env";
import { ApiError } from "./errors";

type QueryValue = string | number | boolean | undefined | null;

export interface RequestOptions<S extends z.ZodType> {
  /** Response schema. The parsed, typed value is returned. */
  schema: S;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Record<string, QueryValue>;
  body?: unknown;
  /** Next.js data cache controls, passed straight to fetch. */
  next?: { revalidate?: number | false; tags?: string[] };
  cache?: RequestCache;
}

function buildUrl(path: string, query?: Record<string, QueryValue>) {
  const base = env.API_BASE_URL!.replace(/\/?$/, "/");
  const url = new URL(path.replace(/^\//, ""), base);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }
  return url;
}

/**
 * Auth for backend calls. Uses the service token when configured, and
 * forwards the member's selected workspace so the backend scopes every query.
 * Replace with the member's own session once authentication exists.
 */
async function authHeaders(): Promise<Record<string, string>> {
  const jar = await cookies();
  const workspace = jar.get("rabbyt-workspace")?.value;
  return {
    ...(env.API_TOKEN ? { Authorization: `Bearer ${env.API_TOKEN}` } : {}),
    ...(workspace ? { "X-Workspace-Id": workspace } : {}),
  };
}

/**
 * Typed fetch wrapper for the Rabbyt backend.
 * - Adds auth and JSON headers.
 * - Converts non-2xx responses into `ApiError`.
 * - Validates the payload against a Zod schema and returns the typed value.
 */
export async function request<S extends z.ZodType>(
  path: string,
  { schema, method = "GET", query, body, next, cache }: RequestOptions<S>,
): Promise<z.infer<S>> {
  const url = buildUrl(path, query);

  const response = await fetch(url, {
    method,
    headers: {
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(await authHeaders()),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    next,
    cache,
  });

  if (!response.ok) {
    const details = await response.text().catch(() => undefined);
    throw new ApiError(`${method} ${url.pathname} failed with ${response.status}`, {
      status: response.status,
      path: url.pathname,
      details,
    });
  }

  const json: unknown = response.status === 204 ? null : await response.json();
  const result = schema.safeParse(json);
  if (!result.success) {
    throw new ApiError(`Unexpected response shape from ${url.pathname}`, {
      status: 502,
      path: url.pathname,
      details: result.error.issues,
    });
  }
  return result.data;
}

/** For endpoints that return plain text, such as CSV exports. */
export async function requestText(path: string, query?: Record<string, QueryValue>) {
  const url = buildUrl(path, query);
  const response = await fetch(url, { headers: await authHeaders(), cache: "no-store" });
  if (!response.ok) {
    throw new ApiError(`GET ${url.pathname} failed with ${response.status}`, {
      status: response.status,
      path: url.pathname,
    });
  }
  return response.text();
}
