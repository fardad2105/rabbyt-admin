import { ButtonLink } from "@/components/ui/button";

export default function CampaignNotFound() {
  return (
    <section className="rounded-card bg-surface shadow-card px-6 py-12 text-center">
      <h1 className="text-xl font-semibold text-ink">This campaign isn’t available</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">
        It may be in Trash, belong to another workspace, or sit outside your access.
      </p>
      <ButtonLink href="/" className="mt-6">
        Back to campaigns
      </ButtonLink>
    </section>
  );
}
