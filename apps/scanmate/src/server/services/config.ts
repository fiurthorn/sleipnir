/**
 * @project Sleipnir Stack / Scanmate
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
  visionModels?: ConfigModelItem[];
}

export interface ScanmateConfigFile {
  providers: ProviderConfig[];
}

export interface ResolvedProvider {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  visionModels: ConfigModelItem[];
}

export function resolveEnvValue(value?: string): string {
  return resolveSharedEnvValue(value);
}

export function loadProviderConfig(configPath?: string): ResolvedProvider[] {
  return loadSharedProvidersConfig({
    configPath,
    envVar: "SCANMATE_CONFIG_PATH",
    fallbackPath: new URL("../../../providers.json", import.meta.url).pathname,
  }).providers.map((p) => ({
    id: p.id,
    name: p.name,
    baseUrl: p.baseUrl,
    apiKey: p.apiKey,
    visionModels: p.visionModels,
  }));
}
