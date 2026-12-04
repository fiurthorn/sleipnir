/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { assertEquals, assertRejects } from "@std/assert";
import { resolveSkaldId } from "./lookup.ts";
import { saveCharacter, saveLocation, savePersona, saveScene, saveSession } from "./storage.ts";

Deno.test("resolveSkaldId - rejects empty id", async () => {
  await assertRejects(
    () => resolveSkaldId("   "),
    Error,
    "ID darf nicht leer sein",
  );
});

Deno.test("resolveSkaldId - resolves character, location, gamemaster, persona, scene, and session", async () => {
  const previousDataDir = Deno.env.get("SKALDMATE_DATA_DIR");
  const tempDir = await Deno.makeTempDir();
  Deno.env.set("SKALDMATE_DATA_DIR", tempDir);

  try {
    const char = await saveCharacter({
      id: "char-lyra",
      name: "Lyra",
      role: "Waldläuferin",
      appearance: "Grüner Umhang",
      personality: "Wachsam",
      goals: "Den Wald schützen",
      speechStyle: "Knapp",
    });
    const loc = await saveLocation({
      id: "loc-taverne",
      name: "Zur Rostigen Klinge",
      description: "Schänke",
      atmosphere: "gemütlich",
      details: "Holztische",
    });
    const persona = await savePersona({
      id: "pers-kael",
      name: "Kael",
      role: "Reisender",
      traits: "neugierig",
      appearance: "Lederwams",
      background: "Aus dem Norden",
    });
    const scene = await saveScene({
      id: "scene-intro",
      title: "Der erste Abend",
      openingMessage: "Ankunft",
      locationId: loc.id,
      characterIds: [char.id],
      gameMasterId: "chronist",
      sceneState: "Abend",
      gmNotes: "",
    });
    const now = new Date().toISOString();
    const session = await saveSession({
      id: "sess-1",
      title: "Runde 1",
      locationId: loc.id,
      characterIds: [char.id],
      gameMasterId: "chronist",
      sceneState: "Abend",
      gmNotes: "",
      messages: [],
      sessionCharacters: [],
      createdAt: now,
      updatedAt: now,
    });

    // Seeded gamemaster 'chronist'
    const gmRes = await resolveSkaldId("chronist");
    assertEquals(gmRes.found, true);
    assertEquals(gmRes.matches[0].domain, "gamemaster");
    assertEquals(gmRes.matches[0].location, "gamemasters/chronist");

    const charRes = await resolveSkaldId(char.id);
    assertEquals(charRes.found, true);
    assertEquals(charRes.matches[0].domain, "character");
    assertEquals(charRes.matches[0].location, "characters/char-lyra");
    assertEquals(charRes.matches[0].title, "Lyra");

    const locRes = await resolveSkaldId(loc.id);
    assertEquals(locRes.found, true);
    assertEquals(locRes.matches[0].domain, "location");
    assertEquals(locRes.matches[0].location, "locations/loc-taverne");

    const personaRes = await resolveSkaldId(persona.id);
    assertEquals(personaRes.found, true);
    assertEquals(personaRes.matches[0].domain, "persona");
    assertEquals(personaRes.matches[0].location, "personas/pers-kael");

    const sceneRes = await resolveSkaldId(scene.id);
    assertEquals(sceneRes.found, true);
    assertEquals(sceneRes.matches[0].domain, "scene");
    assertEquals(sceneRes.matches[0].location, "scenes/scene-intro");

    const sessionRes = await resolveSkaldId(session.id);
    assertEquals(sessionRes.found, true);
    assertEquals(sessionRes.matches[0].domain, "session");
    assertEquals(sessionRes.matches[0].location, "sessions/sess-1");

    const missingRes = await resolveSkaldId("unbekannt-999");
    assertEquals(missingRes.found, false);
    assertEquals(missingRes.matchCount, 0);
  } finally {
    if (previousDataDir === undefined) {
      Deno.env.delete("SKALDMATE_DATA_DIR");
    } else {
      Deno.env.set("SKALDMATE_DATA_DIR", previousDataDir);
    }
    await Deno.remove(tempDir, { recursive: true });
  }
});
