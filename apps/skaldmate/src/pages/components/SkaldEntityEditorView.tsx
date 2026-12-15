/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { CharacterEditor } from "./editor/CharacterEditor.tsx";
import { GameMasterEditor } from "./editor/GameMasterEditor.tsx";
import { LocationEditor } from "./editor/LocationEditor.tsx";
import { PersonaEditor } from "./editor/PersonaEditor.tsx";
import { SceneTemplateEditor } from "./editor/SceneTemplateEditor.tsx";

/** Entity-Editor-Ansicht (View A), die die Formulare für alle Entitätstypen bündelt. */
export const SkaldEntityEditorView = () => (
  <section x-show="viewMode === 'editor'" class="flex-1 overflow-y-auto p-4 md:p-6" style="display: none;">
    <div class="max-w-2xl mx-auto card bg-base-200 border border-base-content/10">
      <div class="card-body gap-3">
        <CharacterEditor />
        <PersonaEditor />
        <LocationEditor />
        <GameMasterEditor />
        <SceneTemplateEditor />
      </div>
    </div>
  </section>
);
