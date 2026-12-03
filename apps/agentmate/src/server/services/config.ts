/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ensureSharedEnvLoaded, loadSharedProvidersConfig, resolveSharedEnvValue } from "@sleipnir/core";

export interface AgentModelItem {
  id: string;
  name: string;
}

export interface AgentProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey?: string;
  models: AgentModelItem[];
}

export interface McpServerConfig {
  id: string;
  name: string;
  url?: string;
  defaultUrl: string;
}

export interface AgentmateConfigFile {
  providers: AgentProviderConfig[];
  mcpServers: McpServerConfig[];
}

export interface ResolvedAgentProvider {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  models: AgentModelItem[];
}

export interface ResolvedMcpServer {
  id: string;
  name: string;
  url: string;
}

export interface AgentConfig {
  providers: ResolvedAgentProvider[];
  mcpServers: ResolvedMcpServer[];
}

export function ensureEnvLoaded(): void {
  ensureSharedEnvLoaded();
}

/**
 * Resolves {{ENV_VAR}} placeholders using Deno.env (with .env fallback).
 */
export function resolveEnvValue(value?: string): string {
  return resolveSharedEnvValue(value);
}

/**
 * Loads provider and MCP server configuration from the central providers.json.
 */
export function loadAgentConfig(configPath?: string): AgentConfig {
  const { providers, mcpServers } = loadSharedProvidersConfig({
    configPath,
    envVar: "AGENTMATE_CONFIG_PATH",
    fallbackPath: new URL("../../../providers.json", import.meta.url).pathname,
  });

  return {
    providers: providers.map((p) => ({
      id: p.id,
      name: p.name,
      baseUrl: p.baseUrl,
      apiKey: p.apiKey,
      models: p.models,
    })),
    mcpServers,
  };
}
