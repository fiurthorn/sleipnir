/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { generateText, stepCountIs } from "ai";
import { Hono } from "hono";
import { z } from "zod";
import { createSkaldmateWorkshopTools, SKALD_MUTATING_TOOL_NAMES } from "../mcp.ts";
import { DEFAULT_TONE_AND_WORLD_PROMPT, resolveTextModel } from "../services/director.ts";

const workshopImageSchema = z
  .string()
  .max(15_000_000, "Bild ist zu groß")
  .refine(
    (val) => /^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(val),
    "Ungültiges Bildformat (erwartet base64 Data-URL)",
  );

const workshopBody = z.object({
  modelId: z.string().optional(),
  customSystemPrompt: z.string().max(4000).optional(),
  context: z
    .object({
      activeSessionId: z.string().optional(),
      activeSessionTitle: z.string().optional(),
      activeLocationId: z.string().optional(),
      sidebarTab: z.string().optional(),
      viewMode: z.string().optional(),
    })
    .optional(),
  messages: z
    .array(
      z
        .object({
          role: z.enum(["user", "assistant"]),
          content: z.string(),
          image: workshopImageSchema.optional(),
        })
        .refine(
          (m) => m.content.trim().length > 0 || Boolean(m.image),
          "Nachricht darf nicht leer sein",
        ),
    )
    .min(1),
});

export const workshopRoutes = new Hono();

workshopRoutes.post("/workshop", async (c) => {
  const parsed = workshopBody.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) return c.json({ error: parsed.error.message }, 400);

  try {
    const model = resolveTextModel(parsed.data.modelId);
    let latestUploadedImage: string | undefined;
    for (let i = parsed.data.messages.length - 1; i >= 0; i--) {
      if (parsed.data.messages[i].role === "user" && parsed.data.messages[i].image) {
        latestUploadedImage = parsed.data.messages[i].image;
        break;
      }
    }
    const tools = createSkaldmateWorkshopTools({ latestUploadedImage });
    const ctx = parsed.data.context;
    const contextHint = [
      ctx?.viewMode ? `Aktuelle Ansicht: ${ctx.viewMode}` : "",
      ctx?.sidebarTab ? `Aktiver Sidebar-Tab: ${ctx.sidebarTab}` : "",
      ctx?.activeSessionId
        ? `Geöffneter Chat: "${ctx.activeSessionTitle ?? ctx.activeSessionId}" (ID: ${ctx.activeSessionId}, Ort-ID: ${
          ctx.activeLocationId ?? "unbekannt"
        })`
        : "Kein aktiver Chat geöffnet.",
    ]
      .filter(Boolean)
      .join(" | ");

    const toneGuidance = parsed.data.customSystemPrompt !== undefined ? parsed.data.customSystemPrompt.trim() : DEFAULT_TONE_AND_WORLD_PROMPT;

    const systemPrompt = [
      "Du bist der kontextsensitive Werkstatt-Assistent (Agent-Engine) in Skaldmate.",
      toneGuidance,
      "Du hast direkten Zugriff auf die Skaldmate-MCP-Tools (skaldmate_list_*, skaldmate_get_*, skaldmate_save_*, skaldmate_update_session, skaldmate_delete_*), um bestehende Charaktere, Spielleiter, Personas, Orte, Szenen-Vorlagen und aktive Sessions/Chats auszulesen und auf Wunsch direkt neu anzulegen oder zu aktualisieren. (Für laufende Chats nutze skaldmate_update_session, für Szenen-Vorlagen skaldmate_save_scene.)",
      "WICHTIG (Tool-Nutzung): Wenn du Informationen nachschlagen oder etwas anlegen/ändern/löschen sollst, MUSST du zwingend die bereitgestellten Tools als echten Funktionsaufruf (tool_calls) ausführen – beschreibe Aktionen niemals nur als Text oder JSON-Block. Behaupte NIEMALS, du hättest etwas gespeichert, geändert oder gelöscht, wenn du nicht tatsächlich das passende skaldmate_save_*, skaldmate_update_session oder skaldmate_delete_*-Tool in diesem Zug aufgerufen hast.",
      [
        "SKALDMATE-ARCHITEKTUR (Was gehört wohin?):",
        "- Orte (skaldmate_save_location): Hierarchie per `parentId` (z. B. Root-Universum Terra/Eternia -> Stadt/Haus -> Raum). Übergeordnete `description` kurz halten (1-2 Sätze), Details in den konkreten Raum. `residentIds` = fest dort anwesende Orts-NPCs. `connectedLocationIds` = Portale zwischen Welten/fernen Orten (Reise erzeugt automatisch einen einmaligen Rückreisestein im Inventar).",
        "- Charaktere (skaldmate_save_character): `clan` = informative Clan-/Fraktionszugehörigkeit für Prompts; `tags` = Filter-Tags für die Sidebar; `greeting` = nur bei Szenenstart.",
        "- Spielleiter (skaldmate_save_gamemaster): Regiestil, `narrationFrequency`, `allowExtras` (Standard für spontane Nebenfiguren), `allowLocations` (Standard für spontane Orte). WICHTIG: `gameMasterId` in Szenen/Sessions darf NUR eine echte ID aus `skaldmate_list_gamemasters` sein (niemals eine Charakter-ID!).",
        "- Szenen-Vorlage (skaldmate_save_scene) vs. laufender Chat (skaldmate_update_session): Vorlagen sind wiederverwendbare Start-Setups (`allowExtras`/`allowLocations`: true/false/null=wie SL, optional `storyTime` für In-Game-Uhrzeit/Tag). Laufende Chats (Besetzung `characterIds`, `locationId`, `gameMasterId`, `storyTime`, `sceneState`, `gmNotes`, `inventory`) änderst du mit `skaldmate_update_session`.",
      ].join("\n"),
      `Aktueller UI-Kontext: ${contextHint}`,
      "Wenn der Nutzer ein Bild im Werkstatt-Chat hochgeladen hat, kannst du es sehen und auf Wunsch mit `skaldmate_assign_uploaded_image` direkt einem Charakter (`character`), einer Persona (`persona`) oder einem Ort (`location`) als Portrait/Bild zuordnen.",
      "Wenn der Nutzer sich auf den aktuellen Chat, vorhandene Figuren/Orte/Szenen bezieht, lies diese zuerst per Tool nach statt zu raten. Für Teil-Updates (z. B. nur Tags ändern) genügt `id` plus die geänderten Felder; bei größeren Aufträgen kannst du mehrere `skaldmate_save_*`-Calls parallel bündeln. Wenn du etwas anlegst oder änderst, bestätige kurz die erzeugte ID und wichtigsten Felder. Unterstützte Makros in Skaldmate: {{random:...}}, {{roll:2d20}}, {{rand:1-10}}, {{time}}, {{var:=wert}}, {{$var}}, {{random_character: Name=..., Rolle/Hinweis}} / {{random_characters: 2-3, Hinweis}} (session-lokale Figuren), {{random_location: Name=..., Beschreibung}} / {{random_locations: 2, Hinweis}} (session-lokale zukünftige Orte) sowie {{sl: ...}} / {{gm: ...}} (geheime Regie-Blöcke nur für den Spielleiter, im Chat ausgeblendet). Antworte präzise auf Deutsch.",
    ].join("\n\n");

    const aiMessages = parsed.data.messages.map((m) => {
      if (m.role === "user" && m.image) {
        return {
          role: "user" as const,
          content: [
            { type: "text" as const, text: m.content || "Bitte analysiere dieses Bild." },
            { type: "image" as const, image: m.image },
          ],
        };
      }
      return { role: m.role, content: m.content };
    });

    let result;
    let toolsFallbackNote = "";
    try {
      result = await generateText({
        model,
        system: systemPrompt,
        messages: aiMessages,
        tools,
        stopWhen: stepCountIs(30),
      });
    } catch (toolErr) {
      const msg = toolErr instanceof Error ? toolErr.message : String(toolErr);
      const isBadRequest = /bad request|tool|function/i.test(msg);
      if (!isBadRequest) {
        throw toolErr;
      }
      console.warn("[Skaldmate Workshop] Modell unterstützt keine Tools, Fallback ohne Tools:", msg);
      result = await generateText({
        model,
        system: systemPrompt,
        messages: aiMessages,
      });
      toolsFallbackNote = "\n\n_(Hinweis: Das gewählte Modell unterstützt keine Werkstatt-Tools, daher reine Text-Antwort.)_";
    }

    const collectTools = (resObj: typeof result) => {
      const resSteps = resObj.steps ?? [];
      const used = Array.from(
        new Set(resSteps.flatMap((step) => (step.toolCalls ?? []).map((call) => call.toolName))),
      );
      const errs = resSteps.flatMap((step) =>
        (step.toolResults ?? [])
          .map((tr) => {
            const out = (tr as { output?: unknown }).output;
            if (out && typeof out === "object" && "error" in out) {
              return `${tr.toolName}: ${String((out as { error: unknown }).error)}`;
            }
            return "";
          })
          .filter(Boolean)
      );
      return { resSteps, used, errs };
    };

    const SAVE_HALLUCINATION_RE =
      /(?:habe|wurde|wurden|ist|sind)\s+(?:ich\s+)?(?:jetzt\s+|nun\s+|soeben\s+)?(?:entsprechend\s+|alle[sn]?\s+)?(?:gespeichert|aktualisiert|geändert|angepasst|angelegt|erstellt|eingetragen|gelöscht)/i;

    let { resSteps: steps, used: toolsUsed, errs: toolErrors } = collectTools(result);
    let mutated = toolsUsed.some((name) => SKALD_MUTATING_TOOL_NAMES.has(name));
    let replyText = result.text.trim() ||
      (toolsUsed.length > 0 ? "Werkstatt-Aktion ausgeführt." : "Keine Antwort erhalten.");

    // Auto-retry once if the model claimed to have saved/updated without calling any mutating tool
    if (!toolsFallbackNote && !mutated && SAVE_HALLUCINATION_RE.test(replyText)) {
      console.warn("[Skaldmate Workshop] Modell behauptete Save ohne mutierendes Tool -> Auto-Retry...");
      try {
        const retryResult = await generateText({
          model,
          system: systemPrompt,
          messages: [
            ...parsed.data.messages,
            { role: "assistant", content: replyText },
            {
              role: "user",
              content:
                "SYSTEM-KORREKTUR: Du hast im Text behauptet, etwas gespeichert/angelegt/aktualisiert zu haben, aber KEIN schreibendes Tool (skaldmate_save_*, skaldmate_update_session, skaldmate_delete_*) aufgerufen! Führe alle angekündigten Änderungen JETZT zwingend per echtem Tool-Call aus.",
            },
          ],
          tools,
          stopWhen: stepCountIs(30),
        });
        const retryStats = collectTools(retryResult);
        steps = [...steps, ...retryStats.resSteps];
        toolsUsed = Array.from(new Set([...toolsUsed, ...retryStats.used]));
        toolErrors = [...toolErrors, ...retryStats.errs];
        mutated = toolsUsed.some((name) => SKALD_MUTATING_TOOL_NAMES.has(name));
        if (retryResult.text.trim()) {
          replyText = retryResult.text.trim();
        } else if (mutated) {
          replyText = "Werkstatt-Änderungen per Tool gespeichert.";
        }
      } catch (retryErr) {
        console.warn("[Skaldmate Workshop] Auto-Retry fehlgeschlagen:", retryErr);
      }
    }

    console.info(
      `[Skaldmate Workshop] model=${parsed.data.modelId || "default"} steps=${steps.length} finish=${result.finishReason} tools=${
        toolsUsed.join(",") || "none"
      }${toolErrors.length ? ` errors=${toolErrors.join(" | ")}` : ""}`,
    );
    const hallucinatedSave = !mutated && SAVE_HALLUCINATION_RE.test(replyText);
    const hallucinationNote = hallucinatedSave
      ? "\n\n_(⚠️ Hinweis: In diesem Zug wurde kein speicherndes Werkstatt-Tool aufgerufen — nichts wurde gespeichert. Tipp: Werkstatt einmal „Leeren“, falls noch alte Text-Antworten im Verlauf stehen.)_"
      : "";
    const toolErrorNote = toolErrors.length > 0 ? `\n\n_(⚠️ Tool-Fehler: ${toolErrors.slice(0, 3).join("; ")})_` : "";

    return c.json({
      reply: `${replyText}${toolsFallbackNote}${hallucinationNote}${toolErrorNote}`,
      toolsUsed,
      mutated,
    });
  } catch (err) {
    console.error("[Skaldmate Workshop Error]", err);
    return c.json({ error: err instanceof Error ? err.message : "Werkstatt-Fehler" }, 500);
  }
});
