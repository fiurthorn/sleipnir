/**
 * @project Sleipnir Stack / Notemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

/// <reference lib="dom" />

import type { MailAccountStatusItem, MailSummaryItem, NotemateStore } from "../types.ts";

interface GoogleOAuth2Global {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (resp: { access_token?: string; error?: string; error_description?: string }) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
}

const win = globalThis as unknown as {
  google?: { accounts?: { oauth2?: GoogleOAuth2Global } };
};

function requestGoogleAccessToken(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const oauth2 = win.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error("Google Identity Services nicht geladen (Adblocker oder offline?)."));
      return;
    }
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/gmail.modify",
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || "Kein Access-Token erhalten."));
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err?.message || "Google-Anmeldung abgebrochen."));
      },
    });
    client.requestAccessToken({ prompt: "" });
  });
}

export async function resolveMailAuthToken(store: NotemateStore): Promise<string | undefined> {
  if (store.mailAccount !== "gmail") {
    return undefined;
  }
  const existing = store.mailGmailToken.trim();
  if (existing) {
    return existing;
  }
  if (!store.mailGoogleClientId) {
    return undefined;
  }
  const token = await requestGoogleAccessToken(store.mailGoogleClientId);
  store.mailGmailToken = token;
  void store.refreshMailStatus();
  return token;
}

/** Kontostatus-, Gmail-OAuth- und Konto-Wechsel-Methoden. */
export function createMailAuthMethods(): Partial<NotemateStore> {
  return {
    getMailAccountLabel(this: NotemateStore): string {
      return this.mailAccount === "gmail" ? "Gmail" : "IONOS";
    },

    async refreshMailStatus(this: NotemateStore) {
      try {
        const headers: Record<string, string> = {};
        if (this.mailGmailToken.trim()) {
          headers["Authorization"] = `Bearer ${this.mailGmailToken.trim()}`;
        }
        const res = await fetch("./api/mail/status", { headers });
        if (!res.ok) return;
        const data = (await res.json()) as { accounts?: MailAccountStatusItem[]; googleClientId?: string };
        this.mailAccountsStatus = data.accounts ?? [];
        if (typeof data.googleClientId === "string") {
          this.mailGoogleClientId = data.googleClientId;
        }
        if (this.mailChatOpen && this.mailChatModels.length === 0) {
          void this.loadMailAiModels();
        }
      } catch {
        // ignore status fetch error
      }
    },

    async connectGmail(this: NotemateStore) {
      if (!this.mailGoogleClientId) {
        this.showToast("GOOGLE_CLIENT_ID ist auf dem Server nicht konfiguriert.");
        return;
      }
      this.mailGoogleLoading = true;
      try {
        const token = await requestGoogleAccessToken(this.mailGoogleClientId);
        this.mailGmailToken = token;
        await this.refreshMailStatus();
        this.showToast("Mit Google verbunden.");
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Google-Anmeldung fehlgeschlagen");
      } finally {
        this.mailGoogleLoading = false;
      }
    },

    async disconnectGmail(this: NotemateStore) {
      this.mailGmailToken = "";
      this.mailMessages = [];
      sessionStorage.removeItem("notemate_mail_messages_v1_gmail");
      this.mailSelected = null;
      await this.refreshMailStatus();
    },

    async switchMailAccount(this: NotemateStore, account: "ionos" | "gmail") {
      this.mailAccount = account;
      this.mailSelected = null;
      try {
        this.mailQuery = sessionStorage.getItem(`notemate_mail_query_v1_${account}`) || "";
        const raw = sessionStorage.getItem(`notemate_mail_messages_v1_${account}`);
        const parsed = raw ? JSON.parse(raw) : [];
        this.mailMessages = Array.isArray(parsed) ? (parsed as MailSummaryItem[]) : [];
      } catch {
        this.mailQuery = "";
        this.mailMessages = [];
      }
      await this.refreshMailStatus();
    },
  };
}
