/**
 * @project Sleipnir Stack / Agentmate MCP
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { VERSION } from "@sleipnir/core";
import { MCP_ANNOTATIONS, mcpError, mcpJson, McpServer, z } from "@sleipnir/core/mcp";
import { resolveIdAcrossDomains } from "./services/lookup.ts";

/**
 * Creates the Agentmate MCP server exposing cross-domain orchestration tools.
 */
export function createAgentmateMcpServer(): McpServer {
  const server = new McpServer({
    name: "agentmate",
    version: VERSION,
  });

  server.tool(
    "agentmate_lookup_id",
    "Löst eine beliebige ID domänenübergreifend über alle verbundenen MCP-Apps (ScanMate, NoteMate) auf und liefert Domäne, Speicherort (location) und Inhalt zurück.",
    {
      id: z.string().min(1).describe("Beliebige ID oder Pfad aus einer beliebigen Sleipnir-Domäne"),
    },
    MCP_ANNOTATIONS.readOnly,
    async ({ id }) => {
      try {
        const result = await resolveIdAcrossDomains(id);
        return mcpJson(result);
      } catch (err) {
        return mcpError(err instanceof Error ? err.message : "Fehler bei der ID-Auflösung");
      }
    },
  );

  return server;
}
