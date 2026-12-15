/**
 * @project Sleipnir Stack / Skaldmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/** Fassade für den gesamten YAML- und Asset-Speicher von Skaldmate. */
export { slugifyName } from "./storage/base.ts";
export {
  deleteCharacter,
  deleteGameMaster,
  deleteLocation,
  deletePersona,
  deleteScene,
  EntityInUseError,
  getCharacter,
  getGameMaster,
  getLocation,
  getPersona,
  getScene,
  initSkaldStorage,
  listCharacters,
  listGameMasters,
  listLocations,
  listPersonas,
  listScenes,
  saveCharacter,
  saveGameMaster,
  saveLocation,
  savePersona,
  saveScene,
} from "./storage/entities.ts";
export {
  deleteAssetFile,
  deleteSession,
  getSession,
  listAssetFiles,
  listSessions,
  readAssetBytes,
  saveAssetBytes,
  saveSession,
} from "./storage/sessions-assets.ts";
