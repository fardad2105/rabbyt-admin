import { notFound } from "next/navigation";
import { api } from "@/services";
import { CampaignSectionKeySchema } from "@/services/schemas";
import { portingPlan } from "@/config/porting-plan";
import { CampaignHeader } from "@/features/campaigns/campaign-header";
import { NotPorted } from "@/features/not-ported";

type Props = { params: Promise<{ campaignId: string; section: string[] }> };

/** Campaign sections scheduled for later porting phases. */
export default async function CampaignSectionPage({ params }: Props) {
  const { campaignId, section } = await params;
  const key = CampaignSectionKeySchema.safeParse(section[0]);
  if (!key.success || key.data === "overview") notFound();

  const header = await api.campaigns.getHeader(decodeURIComponent(campaignId));
  if (!header) notFound();

  return (
    <>
      <CampaignHeader header={header} section={key.data} />
      <div className="mt-8">
        <NotPorted entry={portingPlan[`campaign:${key.data}`]!} />
      </div>
    </>
  );
}
