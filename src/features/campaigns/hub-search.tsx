"use client";

import { useRouter } from "next/navigation";
import type { Route } from "next";
import { Search } from "lucide-react";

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
        <input
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Search campaigns, games or markets"
          className="h-[60px] w-full rounded-full bg-surface pl-7 pr-20 text-[15px] text-ink shadow-card placeholder:text-muted focus:outline-none focus:ring-4 focus:ring-primary/20"
        />
        {/* Search button docked into the field, as in the reference design. */}
        <button
          aria-label="Search"
          className="absolute inset-y-0 right-0 flex w-[76px] items-center justify-center rounded-full bg-primary text-white shadow-primary transition-colors hover:bg-primary-hover"
        >
          <Search className="size-5" strokeWidth={2.5} aria-hidden />
        </button>
      </label>
      {q ? (
        <button type="button" onClick={() => router.push(href(""))} className="text-sm font-bold text-primary hover:underline">
          Clear search
        </button>
      ) : null}
    </form>
  );
}
