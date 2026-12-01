import { portingPlan } from "@/config/porting-plan";
import { NotPorted } from "@/features/not-ported";

export const metadata = { title: "Create campaign" };

export default function NewCampaignPage() {
  return <NotPorted entry={portingPlan["campaigns:new"]!} />;
}
