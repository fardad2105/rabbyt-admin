import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { api } from "@/services";
import { CampaignHeader } from "@/features/campaigns/campaign-header";
import { Workbench } from "@/features/campaigns/workbench";

type Props = { params: Promise<{ campaignId: string }> };

const getOverview = cache((id: string) => api.campaigns.getOverview(id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await getOverview(decodeURIComponent((await params).campaignId));
  return { title: data?.header.title ?? "Campaign not found" };
}

export default async function CampaignOverviewPage({ params }: Props) {
  const data = await getOverview(decodeURIComponent((await params).campaignId));
  if (!data) notFound();
  return (
    <>
      <CampaignHeader header={data.header} section="overview" />
      <Workbench data={data} />
    </>
  );
}
