/**
 * @project Sleipnir Stack / Chatmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { loadSharedProvidersConfig, resolveSharedEnvValue } from "@sleipnir/core";

export interface ConfigModelItem {
  id: string;
  name: string;
}

export interface ProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey?: string;
  textModels?: ConfigModelItem[];
  imageModels?: ConfigModelItem[];
}

export interface ChatmateConfigFile {
  providers: ProviderConfig[];
}

export interface ResolvedProvider {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  textModels: ConfigModelItem[];
  imageModels: ConfigModelItem[];
}

/**
 * Resolves placeholders like {{NAME}} from environment variables (Deno.env / process.env).
 * If no placeholder syntax is used, returns the value as is.
 */
export function resolveEnvValue(value?: string): string {
  return resolveSharedEnvValue(value);
}

/**
 * Loads and resolves providers from the central providers.json.
 */
export function loadProviderConfig(configPath?: string): ResolvedProvider[] {
  return loadSharedProvidersConfig({
    configPath,
    envVar: "CHATMATE_CONFIG_PATH",
    fallbackPath: new URL("../../../providers.json", import.meta.url).pathname,
  }).providers.map((p) => ({
    id: p.id,
    name: p.name,
    baseUrl: p.baseUrl,
    apiKey: p.apiKey,
    textModels: p.textModels,
    imageModels: p.imageModels,
  }));
}
