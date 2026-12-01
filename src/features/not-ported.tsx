import type { PortingEntry } from "@/config/porting-plan";
import { ButtonLink } from "@/components/ui/button";

/** Shown for prototype screens that are scheduled for a later porting phase. */
export function NotPorted({ entry }: { entry: PortingEntry }) {
  return (
    <section className="rounded-[14px] border border-dashed border-line-strong bg-surface px-6 py-10 sm:px-10">
      <p className="text-sm font-semibold text-accent">Porting phase {entry.phase}</p>
      <h2 className="mt-2 text-2xl font-semibold tracking-[-0.5px] text-ink">{entry.name} isn’t rebuilt yet</h2>
      <p className="mt-2 max-w-2xl text-[15px] text-ink-2">
        This screen exists in the prototype and is scheduled for phase {entry.phase} of the rebuild. Its business rules
        are already here in <code className="rounded bg-lilac-2 px-1 text-[13px]">src/domain</code>; the interface is
        ported from:
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {entry.sources.map((source) => (
          <li key={source} className="rounded-md border border-line bg-surface-2 px-2 py-1 text-[13px] text-ink-2">
            {source}
          </li>
        ))}
      </ul>
      <ButtonLink href="/" variant="quiet" className="mt-6">
        Back to campaigns
      </ButtonLink>
    </section>
  );
}
