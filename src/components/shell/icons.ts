import {
  ChartColumn,
  CircleCheck,
  FlaskConical,
  Gamepad2,
  Gift,
  Layers,
  LayoutPanelLeft,
  Megaphone,
  PencilLine,
  Radio,
  SlidersHorizontal,
  Tags,
  type LucideIcon,
} from "lucide-react";
import type { CampaignSectionKey, ShellVM } from "@/services/schemas";

export const navIcons: Record<ShellVM["nav"][number]["key"], LucideIcon> = {
  campaigns: LayoutPanelLeft,
  brands: Tags,
  games: Gamepad2,
  rewards: Gift,
  reports: ChartColumn,
  settings: SlidersHorizontal,
};

export const sectionIcons: Record<CampaignSectionKey, LucideIcon> = {
  overview: Megaphone,
  edit: PencilLine,
  review: CircleCheck,
  setup: SlidersHorizontal,
  events: FlaskConical,
  brands: Layers,
  rewards: Gift,
  ops: Radio,
  reporting: ChartColumn,
};
