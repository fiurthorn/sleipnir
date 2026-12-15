/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Fassade für Agentmate-Modelle, Triage-Workflow und Assistant-Chat. */
export { runAssistantChat } from "./agent/chat.ts";
export {
  getAvailableAgentModels,
  getMcpAndQueueStatus,
  getMcpStatuses,
  getTriageCronSchedule,
  getTriageMaxItems,
  getTriageMaxMinutes,
} from "./agent/model.ts";
export { getLastTriageRun, normalizeTriageTags, runTriageJob } from "./agent/triage.ts";
export type {
  AgentModelOption,
  AssistantChatResult,
  ChatTurnMessage,
  PendingQueueStatus,
  PendingScanSummary,
  TriageItemResult,
  TriageRunReport,
} from "./agent/types.ts";
