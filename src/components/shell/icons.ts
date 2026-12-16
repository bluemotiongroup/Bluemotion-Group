import {
  ArrowUpRight, Bell, BarChart3, Box, Brain, Building2, CheckSquare, Clapperboard, Coins, Cpu, Crown, DoorOpen, FileText, FileUp,
  Folder, FolderKanban, Gauge, Handshake, History, IdCard, KanbanSquare, Megaphone, MessageCircle, MonitorPlay, Network, Palette,
  Play, Plug, Receipt, ScrollText, Settings, ShieldCheck, SlidersHorizontal, Sparkles, Spotlight, Tag, Users, Wallet, Zap,
} from "lucide-react";

type Icon = React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;

/** Ícones do sistema (linha fina, um por departamento e por módulo), referenciados por nome em lib/agency.ts. */
export const ICONS: Record<string, Icon> = {
  door: DoorOpen, crown: Crown, handshake: Handshake, message: MessageCircle, megaphone: Megaphone, palette: Palette,
  clapperboard: Clapperboard, "sparkles-stage": Spotlight, wallet: Wallet, folder: FolderKanban, cpu: Cpu, building: Building2,
  bell: Bell, gauge: Gauge, sparkles: Sparkles, shield: ShieldCheck, kanban: KanbanSquare, file: FileText, chart: BarChart3,
  upload: FileUp, tag: Tag, settings: Settings, monitor: MonitorPlay, history: History, receipt: Receipt, users: Users,
  check: CheckSquare, network: Network, sliders: SlidersHorizontal, zap: Zap, plug: Plug, coins: Coins, brain: Brain, id: IdCard,
  scroll: ScrollText, box: Box, play: Play, arrow: ArrowUpRight, "folder-plain": Folder,
};
export const iconFor = (name: string): Icon => ICONS[name] ?? Box;
