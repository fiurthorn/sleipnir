/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

export interface AgentModelOption {
  id: string;
  name: string;
  provider: string;
  providerName: string;
}

export interface PendingScanSummary {
  id: string;
  label?: string;
  createdAt: string;
  pageCount: number;
}

export interface TriageItemResult {
  pendingId: string;
  label?: string;
  pageCount: number;
  title: string;
  category: string;
  targetPath: string;
  sender?: string;
  date?: string;
  totalAmount?: number;
  summary: string;
  archived: boolean;
  error?: string;
}

export interface TriageRunReport {
  ranAt: string;
  source: "cron" | "manual";
  count: number;
  items: TriageItemResult[];
  error?: string;
}

export interface ChatTurnMessage {
  role: "user" | "assistant";
  content: string;
  image?: string;
}

export interface AssistantChatResult {
  reply: string;
  toolsUsed: string[];
}

export interface PendingQueueStatus {
  available: boolean;
  count: number;
  items: PendingScanSummary[];
  error?: string;
}

/**
 * Inspects MCP server connectivity and fetches the current ScanMate pending queue
 * in a single MCP pool pass.
 */
