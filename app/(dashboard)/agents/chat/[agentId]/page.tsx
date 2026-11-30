import { ChatClient } from "@/components/crm/agents/ChatClient";

export default function AgentChatPage({ params }: { params: { agentId: string } }) {
  return <ChatClient agentId={params.agentId} />;
}
