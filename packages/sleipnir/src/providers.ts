/**
 * @project Sleipnir Stack / Core
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

export interface SharedModelEntry {
  id: string;
  name: string;
}

export interface SharedProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey?: string;
  textModels?: SharedModelEntry[];
  imageModels?: SharedModelEntry[];
  visionModels?: SharedModelEntry[];
  models?: SharedModelEntry[];
}

export interface SharedMcpServerConfig {
  id: string;
  name: string;
  url?: string;
  defaultUrl: string;
}

export interface SharedProvidersFile {
  providers?: SharedProviderConfig[];
  mcpServers?: SharedMcpServerConfig[];
}

export interface SharedResolvedProvider {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  textModels: SharedModelEntry[];
  imageModels: SharedModelEntry[];
  visionModels: SharedModelEntry[];
  models: SharedModelEntry[];
}

export interface SharedResolvedMcpServer {
  id: string;
  name: string;
  url: string;
}

let envLoaded = false;

/**
 * Loads .env variables from CWD or monorepo root once without overwriting existing env vars.
 */
export function ensureSharedEnvLoaded(): void {
  if (envLoaded) return;
  envLoaded = true;

  const candidates = [
    ".env",
    new URL("../../../.env", import.meta.url).pathname,
  ];

  for (const path of candidates) {
    try {
      const content = Deno.readTextFileSync(path);
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!Deno.env.get(key)) {
          Deno.env.set(key, val);
        }
      }
    } catch {
      // Ignore missing .env candidates
    }
  }
}

/**
 * Resolves {{ENV_VAR}} placeholders using Deno.env (with .env fallback).
 */
export function resolveSharedEnvValue(value?: string): string {
  if (!value) return "";
  ensureSharedEnvLoaded();
  return value.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_, envVarName: string) => {
    return Deno.env.get(envVarName) ?? "";
  });
}

/**
 * Resolves the central providers.json path (with optional override/env/fallback).
 */
export function resolveProvidersConfigPath(options?: {
  configPath?: string;
  envVar?: string;
  fallbackPath?: string;
}): string {
  if (options?.configPath) return options.configPath;
  if (options?.envVar) {
    const appEnv = Deno.env.get(options.envVar);
    if (appEnv) return appEnv;
  }
  const sharedEnv = Deno.env.get("SLEIPNIR_PROVIDERS_PATH");
  if (sharedEnv) return sharedEnv;

  const centralPath = new URL("../../../providers.json", import.meta.url).pathname;
  try {
    Deno.statSync(centralPath);
    return centralPath;
  } catch {
    return options?.fallbackPath ?? centralPath;
  }
}

/**
 * Loads provider and MCP server configuration from the central providers.json.
 */
export function loadSharedProvidersConfig(options?: {
  configPath?: string;
  envVar?: string;
  fallbackPath?: string;
}): { providers: SharedResolvedProvider[]; mcpServers: SharedResolvedMcpServer[] } {
  const path = resolveProvidersConfigPath(options);

  try {
    const raw = Deno.readTextFileSync(path);
    const parsed = JSON.parse(raw) as SharedProvidersFile;

    const providers: SharedResolvedProvider[] = Array.isArray(parsed?.providers)
      ? parsed.providers.map((p) => {
        const textModels = Array.isArray(p.textModels) ? p.textModels : [];
        const imageModels = Array.isArray(p.imageModels) ? p.imageModels : [];
        const visionModels = Array.isArray(p.visionModels) ? p.visionModels : [];
        const models = Array.isArray(p.models) && p.models.length > 0 ? p.models : textModels;
        return {
          id: p.id,
          name: p.name,
          baseUrl: resolveSharedEnvValue(p.baseUrl).replace(/\/+$/, ""),
          apiKey: resolveSharedEnvValue(p.apiKey),
          textModels,
          imageModels,
          visionModels,
          models,
        };
      })
      : [];

    const mcpServers: SharedResolvedMcpServer[] = Array.isArray(parsed?.mcpServers)
      ? parsed.mcpServers.map((s) => ({
        id: s.id,
        name: s.name,
        url: resolveSharedEnvValue(s.url) || s.defaultUrl,
      }))
      : [];

    return { providers, mcpServers };
  } catch (err) {
    console.warn(`[Sleipnir] Failed to load providers config at ${path}:`, err);
    return { providers: [], mcpServers: [] };
  }
}
