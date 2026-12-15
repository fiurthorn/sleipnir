/**
 * @project Sleipnir Stack / Schattenbild
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { ExportFileItem, MediaAssets, SchattenbildStore } from "./types.ts";

/** Audio-/Video-Render-Jobs, Export-Verwaltung, Media-Assets und Thumbnail-Generierung. */
export function createRenderAndMediaMethods(): Record<string, unknown> & ThisType<SchattenbildStore> {
  return {
    async refreshExportsAndMedia() {
      if (!this.activeEpisodeId) return;
      try {
        const [expRes, medRes] = await Promise.all([
          fetch(`./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports`),
          fetch("./api/media"),
        ]);
        if (expRes.ok) {
          const expData = (await expRes.json()) as { files?: ExportFileItem[] };
          this.exportsList = expData.files || [];
          const latestAudio = this.exportsList.find((f) => f.fileName === "full-audio.mp3" || f.fileName === "preview-2m.mp3") ||
            this.exportsList.find((f) => f.fileName.endsWith(".mp3") || f.fileName.endsWith(".wav"));
          if (latestAudio) {
            this.previewAudioUrl = `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${
              encodeURIComponent(latestAudio.fileName)
            }?v=${Date.now()}`;
          }
          const latestVideo = this.exportsList.find(
            (f) => f.fileName === "full-video.mp4" || f.fileName === "preview-2m.mp4",
          );
          if (latestVideo) {
            this.previewVideoUrl = `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${
              encodeURIComponent(latestVideo.fileName)
            }?v=${Date.now()}`;
          }
          const thumbFile = this.exportsList.find((f) => f.fileName === "thumbnail.jpg");
          this.previewThumbnailUrl = thumbFile
            ? `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/thumbnail.jpg?v=${Date.now()}`
            : "";
        }
        if (medRes.ok) {
          this.mediaAssets = (await medRes.json()) as MediaAssets;
        }
      } catch {
        // ignore transient refresh errors
      }
    },

    async startRender(mode: string) {
      if (!this.activeEpisodeId || this.renderLoading) return;
      if (this.dirty) await this.saveEpisode();
      this.renderLoading = true;
      this.renderPercent = 0;
      this.renderStatusLabel = "Starte Synthese...";
      this.error = "";
      try {
        const res = await fetch(`./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/render`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string; jobId?: string };
        if (!res.ok || !data.jobId) throw new Error(data.error || "Render-Start fehlgeschlagen");
        const jobId = data.jobId;

        while (true) {
          await new Promise((r) => setTimeout(r, 600));
          const stRes = await fetch(
            `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/render/${encodeURIComponent(jobId)}`,
          );
          const st = (await stRes.json().catch(() => ({}))) as {
            error?: string;
            percent?: number;
            phase?: string;
            status?: string;
            durationSec?: number;
            audioFile?: string;
            videoFile?: string;
            doneSegments?: number;
            totalSegments?: number;
            videoProgress?: {
              percent?: number;
              etaSec?: number;
              outTimeSec?: number;
              totalSec?: number;
              speed?: string;
            };
          };
          if (!stRes.ok) throw new Error(st.error || "Status-Fehler");
          this.renderPercent = Number(st.percent || 0);
          if (st.phase === "mixing") {
            this.renderPercent = 94;
            this.renderStatusLabel = "Mische Audio & baue SRT/ASS...";
          } else if (st.phase === "video") {
            const vp = st.videoProgress;
            if (vp && typeof vp.percent === "number") {
              this.renderPercent = Math.min(99, Math.max(1, vp.percent));
              const etaText = typeof vp.etaSec === "number" ? ` · Rest ~${vp.etaSec}s` : "";
              this.renderStatusLabel = `Rendere 1080p MP4: ${vp.percent}% (${
                Math.round(vp.outTimeSec ?? 0)
              }/${vp.totalSec}s · ${vp.speed}${etaText})`;
            } else {
              this.renderPercent = 97;
              this.renderStatusLabel = "Rendere 1080p MP4 mit Untertiteln...";
            }
          } else if (st.phase === "done") {
            this.renderPercent = 100;
            this.renderStatusLabel = `Fertig (${st.durationSec}s)!`;
            await this.refreshExportsAndMedia();
            if (st.audioFile) {
              this.previewAudioUrl = `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${
                encodeURIComponent(st.audioFile)
              }?v=${Date.now()}`;
            }
            if (st.videoFile) {
              this.previewVideoUrl = `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${
                encodeURIComponent(st.videoFile)
              }?v=${Date.now()}`;
            }
            break;
          } else if (st.status === "error") {
            throw new Error(st.error || "Render fehlgeschlagen");
          } else {
            this.renderStatusLabel = `Synthetisiere ${st.doneSegments || 0} / ${st.totalSegments || 0} Segmente`;
          }
        }
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Render-Fehler";
      } finally {
        this.renderLoading = false;
      }
    },

    async uploadMediaAsset(kind: string, event: Event) {
      const target = event?.target as HTMLInputElement | null;
      const file = target?.files?.[0];
      if (!file) return;
      this.error = "";
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch(`./api/media/${kind}`, { method: "POST", body: fd });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(data.error || "Upload fehlgeschlagen");
        await this.refreshExportsAndMedia();
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Upload-Fehler";
      } finally {
        if (target) target.value = "";
      }
    },

    async deleteExportFile(fileName: string) {
      if (!this.activeEpisodeId || !fileName) return;
      if (!confirm(`Export-Datei "${fileName}" wirklich löschen?`)) return;
      this.error = "";
      try {
        const res = await fetch(
          `./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/exports/${encodeURIComponent(fileName)}`,
          { method: "DELETE" },
        );
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(data.error || "Löschen fehlgeschlagen");
        if (this.previewAudioUrl.includes(`/${encodeURIComponent(fileName)}`)) this.previewAudioUrl = "";
        if (this.previewVideoUrl.includes(`/${encodeURIComponent(fileName)}`)) this.previewVideoUrl = "";
        if (fileName === "thumbnail.jpg") this.previewThumbnailUrl = "";
        await this.refreshExportsAndMedia();
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Lösch-Fehler";
      }
    },

    async deleteMediaAsset(kind: string, fileName: string) {
      if (!fileName) return;
      if (!confirm(`Datei "${fileName}" wirklich löschen?`)) return;
      this.error = "";
      try {
        const res = await fetch(`./api/media/${kind}/${encodeURIComponent(fileName)}`, { method: "DELETE" });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(data.error || "Löschen fehlgeschlagen");
        await this.refreshExportsAndMedia();
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Lösch-Fehler";
      }
    },

    async renderThumbnailFromFile(event: Event) {
      const target = event?.target as HTMLInputElement | null;
      const file = target?.files?.[0];
      if (!file || !this.activeEpisodeId || this.thumbnailLoading) return;
      if (this.dirty) await this.saveEpisode();
      this.thumbnailLoading = true;
      this.error = "";
      try {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("subline", this.thumbnailSubline || "");
        const res = await fetch(`./api/episodes/${encodeURIComponent(this.activeEpisodeId)}/thumbnail`, {
          method: "POST",
          body: fd,
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(data.error || "Thumbnail-Render fehlgeschlagen");
        await this.refreshExportsAndMedia();
      } catch (err) {
        this.error = err instanceof Error ? err.message : "Thumbnail-Fehler";
      } finally {
        this.thumbnailLoading = false;
        if (target) target.value = "";
      }
    },
  };
}
