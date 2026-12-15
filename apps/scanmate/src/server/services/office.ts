/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { basename, extname, join } from "@std/path";

export const OFFICE_EXTENSIONS: ReadonlySet<string> = new Set([
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".odt",
  ".ods",
  ".odp",
  ".rtf",
  ".txt",
  ".csv",
]);

const DEFAULT_TIMEOUT_MS = 60_000;

export function isOfficeExtension(ext: string): boolean {
  return OFFICE_EXTENSIONS.has(ext.toLowerCase());
}

/**
 * Konvertiert eine Office- oder Textdatei mittels LibreOffice Headless in ein PDF.
 * Verwendet ein isoliertes temporäres User-Profil, um Lock-Konflikte zu vermeiden.
 */
export async function convertOfficeToPdf(
  inputPath: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<Uint8Array> {
  if (!inputPath.trim()) {
    throw new Error("Ungültiger Eingabepfad für Office-Konvertierung.");
  }

  const ext = extname(inputPath).toLowerCase();
  if (!isOfficeExtension(ext)) {
    throw new Error(`Nicht unterstützte Office-Erweiterung: ${ext || "(keine)"}`);
  }

  const workDir = await Deno.makeTempDir({ prefix: "scanmate-office-" });
  const profileDir = join(workDir, "lo-profile");
  const outDir = join(workDir, "out");
  await Deno.mkdir(profileDir, { recursive: true });
  await Deno.mkdir(outDir, { recursive: true });

  // Eingabedatei mit neutralem Namen ins Arbeitsverzeichnis kopieren,
  // damit der Ausgabename deterministisch ist und Sonderzeichen nicht stören.
  const localInputName = `input${ext}`;
  const localInputPath = join(workDir, localInputName);
  await Deno.copyFile(inputPath, localInputPath);

  const command = new Deno.Command("libreoffice", {
    args: [
      "--headless",
      "--norestore",
      "--nolockcheck",
      "--nodefault",
      `-env:UserInstallation=file://${profileDir}`,
      "--convert-to",
      "pdf",
      "--outdir",
      outDir,
      localInputPath,
    ],
    stdout: "piped",
    stderr: "piped",
  });

  const child = command.spawn();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    try {
      child.kill("SIGKILL");
    } catch {
      // Prozess bereits beendet
    }
  }, timeoutMs);

  try {
    const output = await child.output();
    if (timedOut) {
      throw new Error(`LibreOffice-Konvertierung Timeout nach ${timeoutMs}ms (${basename(inputPath)})`);
    }

    if (!output.success) {
      const stderr = new TextDecoder().decode(output.stderr).trim();
      const stdout = new TextDecoder().decode(output.stdout).trim();
      const detail = stderr || stdout || `Exit-Code ${output.code}`;
      throw new Error(`LibreOffice-Konvertierung fehlgeschlagen (${basename(inputPath)}): ${detail}`);
    }

    const expectedPdfPath = join(outDir, "input.pdf");
    try {
      const pdfBytes = await Deno.readFile(expectedPdfPath);
      if (pdfBytes.length === 0) {
        throw new Error(`LibreOffice erzeugte leeres PDF für ${basename(inputPath)}`);
      }
      return pdfBytes;
    } catch (err) {
      if (err instanceof Deno.errors.NotFound) {
        throw new Error(`LibreOffice erzeugte keine PDF-Ausgabe für ${basename(inputPath)}`);
      }
      throw err;
    }
  } finally {
    clearTimeout(timer);
    try {
      await Deno.remove(workDir, { recursive: true });
    } catch {
      // Temp-Cleanup Fehler nicht nach außen werfen
    }
  }
}
