import { BarChart3, CalendarClock, Handshake, HeartHandshake, Network, UserRoundCheck, type LucideIcon } from "lucide-react";
import type { AgentName } from "@/types/database";

export const AGENT_ICONS: Record<AgentName, LucideIcon> = {
  orchestrator: Network,
  receptionist: UserRoundCheck,
  sales: Handshake,
  booking: CalendarClock,
  follow_up: HeartHandshake,
  analyst: BarChart3,
};
