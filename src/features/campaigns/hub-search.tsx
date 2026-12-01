"use client";

import { useRouter } from "next/navigation";
import type { Route } from "next";
import { Search } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";

/** Search form; keeps the status tab and layout like the prototype's hidden inputs. */
export function HubSearch({ q, status, layout }: { q: string; status: string; layout: string }) {
  const router = useRouter();
  const href = (query: string) => {
    const params = new URLSearchParams(
      Object.entries({ status, q: query, layout: layout === "list" ? "list" : "" }).filter(([, v]) => v),
    );
    const qs = params.toString();
    return (qs ? `/?${qs}` : "/") as Route;
  };

  return (
    <form
      role="search"
      className="flex flex-wrap items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const value = String(new FormData(e.currentTarget).get("q") ?? "").trim();
        router.push(href(value));
      }}
    >
      <label className="relative min-w-[240px] flex-1">
        <span className="sr-only">Search campaigns</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
        <input
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Search campaigns, games or markets"
          className="h-11 w-full rounded-lg border border-line-strong bg-surface pl-11 pr-4 text-[15px] text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-lilac"
        />
      </label>
      <button className={buttonStyles({ variant: "quiet" })}>Search</button>
      {q ? (
        <button type="button" onClick={() => router.push(href(""))} className="text-sm font-semibold text-link hover:underline">
          Clear search
        </button>
      ) : null}
    </form>
  );
}
