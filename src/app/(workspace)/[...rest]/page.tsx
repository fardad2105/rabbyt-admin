import { notFound } from "next/navigation";
import { portingPlan } from "@/config/porting-plan";
import { NotPorted } from "@/features/not-ported";

type Props = { params: Promise<{ rest: string[] }> };

/** Workspace-level prototype screens scheduled for later porting phases. */
export default async function PendingWorkspacePage({ params }: Props) {
  const [first] = (await params).rest;
  const entry = first ? portingPlan[first] : undefined;
  if (!entry) notFound();
  return <NotPorted entry={entry} />;
}
