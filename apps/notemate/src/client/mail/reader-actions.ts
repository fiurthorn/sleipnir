/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import { showLoading } from "@sleipnir/client";
import type { MailDetailItem, MailSummaryItem, NotemateStore } from "../types.ts";
import { resolveMailAuthToken } from "./auth.ts";
import { prepareMailReaderHtml } from "./rendering.ts";

/** Postfach-Suche, Mail-Laden/Formatumschaltung und Aktionen (Löschen, Archiv, ScanMate). */
export function createMailReaderMethods(): Partial<NotemateStore> {
  return {
    onMailSearchSubmit(this: NotemateStore, event?: Event) {
      event?.preventDefault?.();
      void this.searchMails();
    },

    async searchMails(this: NotemateStore) {
      this.mailSearchLoading = true;
      try {
        const accessToken = await resolveMailAuthToken(this);
        const res = await fetch("./api/mail/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            account: this.mailAccount,
            query: this.mailQuery,
            limit: 20,
            ...(accessToken ? { accessToken } : {}),
          }),
        });
        const data = (await res.json()) as { messages?: MailSummaryItem[]; error?: string };
        if (res.status === 401 && this.mailAccount === "gmail") {
          this.mailGmailToken = "";
        }
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        this.mailMessages = data.messages ?? [];
        try {
          sessionStorage.setItem(`notemate_mail_query_v1_${this.mailAccount}`, this.mailQuery);
          sessionStorage.setItem(`notemate_mail_messages_v1_${this.mailAccount}`, JSON.stringify(this.mailMessages));
        } catch {
          // ignore storage quota errors
        }
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Postfach-Suche fehlgeschlagen");
      } finally {
        this.mailSearchLoading = false;
      }
    },

    async openMail(this: NotemateStore, id: string) {
      if (!id) return;
      this.mailReadLoading = true;
      const done = showLoading();
      try {
        const accessToken = await resolveMailAuthToken(this);
        const res = await fetch("./api/mail/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            account: this.mailAccount,
            id,
            ...(accessToken ? { accessToken } : {}),
          }),
        });
        const data = (await res.json()) as { message?: MailDetailItem; error?: string };
        if (res.status === 401 && this.mailAccount === "gmail") {
          this.mailGmailToken = "";
        }
        if (!res.ok || !data.message) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        this.mailSelected = data.message;
        this.mailReadFormat = data.message.htmlBody ? "html" : "text";
        this.mailShowComposer = false;
        this.mailMobilePane = "detail";
        const frame = document.getElementById("mail-reader-html-frame") as HTMLIFrameElement | null;
        if (frame && data.message.htmlBody) {
          await new Promise<void>((resolve) => {
            const finish = () => {
              clearTimeout(fallbackTimer);
              resolve();
            };
            const fallbackTimer = setTimeout(finish, 4_000);
            frame.addEventListener("load", finish, { once: true });
            frame.addEventListener("error", finish, { once: true });
            frame.srcdoc = prepareMailReaderHtml(data.message?.htmlBody ?? "");
          });
        } else if (frame) {
          frame.srcdoc = "";
        }
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Mail konnte nicht geladen werden");
      } finally {
        this.mailReadLoading = false;
        done();
      }
    },

    setMailReadFormat(this: NotemateStore, mode: "html" | "text") {
      this.mailReadFormat = mode;
    },

    showMailReadHtml(this: NotemateStore) {
      this.mailReadFormat = "html";
    },

    showMailReadText(this: NotemateStore) {
      this.mailReadFormat = "text";
    },

    getMailHasHtml(this: NotemateStore): boolean {
      return Boolean(this.mailSelected?.htmlBody);
    },

    isMailReadHtml(this: NotemateStore): boolean {
      return this.mailReadFormat === "html" && Boolean(this.mailSelected?.htmlBody);
    },

    isMailReadText(this: NotemateStore): boolean {
      return !this.isMailReadHtml();
    },

    getMailHtmlTabClass(this: NotemateStore): string {
      return this.isMailReadHtml() ? "btn-neutral font-medium" : "btn-ghost";
    },

    getMailTextTabClass(this: NotemateStore): string {
      return this.isMailReadText() ? "btn-neutral font-medium" : "btn-ghost";
    },

    showMailReader(this: NotemateStore): boolean {
      return !this.mailShowComposer && Boolean(this.mailSelected);
    },

    showMailComposerPane(this: NotemateStore): boolean {
      return this.mailShowComposer || !this.mailSelected;
    },

    getMailHtmlBody(this: NotemateStore): string {
      return this.mailSelected?.htmlBody || "";
    },

    getMailTextBody(this: NotemateStore): string {
      return this.mailSelected?.textBody || this.mailSelected?.snippet || "(Kein Textinhalt)";
    },

    isMailGmail(this: NotemateStore): boolean {
      return this.mailAccount === "gmail";
    },

    getMailQueueLabel(this: NotemateStore): string {
      return this.mailAccount === "gmail" ? "ScanMate" : "Queue";
    },

    async runMailMarkRead(this: NotemateStore) {
      await this.runMailAction("markRead");
    },

    async runMailArchive(this: NotemateStore) {
      await this.runMailAction("archive");
    },

    async runMailScanmateQueue(this: NotemateStore) {
      await this.runMailAction("scanmateQueue");
    },

    async runMailDelete(this: NotemateStore) {
      await this.runMailAction("delete");
    },

    async runMailAction(this: NotemateStore, action: "delete" | "markRead" | "archive" | "scanmateQueue") {
      if (!this.mailSelected || this.mailActionLoading) return;
      const targetId = this.mailSelected.id;
      const folder = this.mailSelected.folder;

      this.mailActionLoading = true;
      try {
        const accessToken = await resolveMailAuthToken(this);
        const res = await fetch("./api/mail/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            account: this.mailAccount,
            id: targetId,
            action,
            ...(folder ? { folder } : {}),
            ...(accessToken ? { accessToken } : {}),
          }),
        });
        const data = (await res.json()) as { message?: string; error?: string };
        if (res.status === 401 && this.mailAccount === "gmail") {
          this.mailGmailToken = "";
        }
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        if (action === "markRead") {
          if (this.mailSelected) {
            this.mailSelected.unread = false;
          }
          this.mailMessages = this.mailMessages.map((m) => (m.id === targetId ? { ...m, unread: false } : m));
        } else if (action === "delete" || action === "archive") {
          this.mailMessages = this.mailMessages.filter((m) => m.id !== targetId);
          this.mailSelected = null;
          this.mailMobilePane = "list";
          const frame = document.getElementById("mail-reader-html-frame") as HTMLIFrameElement | null;
          if (frame) {
            frame.srcdoc = "";
          }
        }
        try {
          sessionStorage.setItem(`notemate_mail_messages_v1_${this.mailAccount}`, JSON.stringify(this.mailMessages));
        } catch {
          // ignore storage quota errors
        }

        this.showToast(data.message || "Aktion ausgeführt.");
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Aktion fehlgeschlagen");
      } finally {
        this.mailActionLoading = false;
      }
    },
  };
}
