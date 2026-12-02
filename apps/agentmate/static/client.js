/**
 * @project Sleipnir Stack / Agentmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

function configureMarked() {
  if (typeof globalThis.marked === "undefined") return;
  const renderer = new globalThis.marked.Renderer();
  renderer.code = function (codeObj) {
    const text = typeof codeObj === "string" ? codeObj : (codeObj.text || "");
    const lang = typeof codeObj === "string" ? "" : (codeObj.lang || "");
    let highlighted = text;
    if (typeof globalThis.hljs !== "undefined") {
      try {
        highlighted = lang && globalThis.hljs.getLanguage(lang)
          ? globalThis.hljs.highlight(text, { language: lang }).value
          : globalThis.hljs.highlightAuto(text).value;
      } catch {
        // Fallback to plain escaped text
      }
    }
    const langLabel = lang
      ? `<span class="text-[10px] uppercase tracking-wider opacity-60">${lang}</span>`
      : "";
    return `<div class="not-prose my-2 rounded-lg overflow-hidden border border-base-content/15 bg-base-300/60">
      ${langLabel ? `<div class="px-3 py-1 border-b border-base-content/10 bg-base-200/70">${langLabel}</div>` : ""}
      <pre class="p-3 overflow-x-auto text-xs leading-relaxed"><code>${highlighted}</code></pre>
    </div>`;
  };
  globalThis.marked.setOptions({
    renderer,
    breaks: true,
    gfm: true,
  });
}

document.addEventListener("alpine:init", () => {
  configureMarked();

  Alpine.data("agentmate", function () {
    return {
      tab: this.$persist("triage").using(sessionStorage).as("agentmate_tab_v1"),
      models: [],
      mcpServers: [],
      pendingQueue: { available: true, count: 0, items: [], error: "" },
      selectedModel: this.$persist("").as("agentmate_model_v1"),
      cronSchedule: "0 3 * * *",
      lastTriageRun: null,
      triageLoading: false,
      triageError: "",
      triageNotice: "",
      googleClientId: "",
      gmailLabel: localStorage.getItem("agentmate_gmail_label_v1") || "ScanMate",
      gmailAccessToken: "",
      gmailLoading: false,
      chatMessages: this.$persist([]).as("agentmate_chat_v1"),
      chatInput: "",
      attachedImage: null,
      chatLoading: false,
      copiedIdx: -1,

      init() {
        this.refreshConfig();
        if (this.tab === "chat") {
          this.scrollToBottom();
        }
      },

      get modelGroups() {
        const groups = new Map();
        for (const m of this.models || []) {
          const key = m.provider || "default";
          if (!groups.has(key)) {
            groups.set(key, { id: key, label: m.providerName || key, models: [] });
          }
          groups.get(key).models.push(m);
        }
        return Array.from(groups.values());
      },

      setTabTriage() {
        this.tab = "triage";
      },

      setTabChat() {
        this.tab = "chat";
        this.$nextTick(() => {
          this.scrollToBottom();
          if (this.$refs && this.$refs.chatInput) {
            this.$refs.chatInput.focus();
          }
        });
      },

    async refreshConfig() {
      try {
        const res = await fetch("./api/config");
        if (!res.ok) return;
        const data = await res.json();
        this.models = data.models || [];
        this.mcpServers = data.mcpServers || [];
        this.pendingQueue = data.pendingQueue || { available: false, count: 0, items: [] };
        this.cronSchedule = data.cronSchedule || "0 3 * * *";
        this.lastTriageRun = data.lastTriageRun || null;
        this.googleClientId = data.googleClientId || "";
        if (!localStorage.getItem("agentmate_gmail_label_v1") && data.defaultGmailLabel) {
          this.gmailLabel = data.defaultGmailLabel;
        }
        if (!this.selectedModel && this.models.length > 0) {
          this.selectedModel = this.models[0].id;
        }
      } catch (err) {
        console.error("Failed to load agentmate config:", err);
      }
    },

    async runTriageNow() {
      this.triageLoading = true;
      this.triageError = "";
      this.triageNotice = "";

      try {
        const res = await fetch("./api/triage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: this.selectedModel || undefined,
          }),
        });
        const data = await res.json();
        if (data.pendingQueue) {
          this.pendingQueue = data.pendingQueue;
        }
        if (!res.ok) {
          this.triageError = data.error || "Triage fehlgeschlagen";
          return;
        }
        this.lastTriageRun = data.report || null;
        if (this.lastTriageRun && this.lastTriageRun.count === 0) {
          this.triageNotice = "Keine offenen Scans in der ScanMate-Inbox.";
        }
      } catch (err) {
        this.triageError = err instanceof Error ? err.message : "Netzwerkfehler";
      } finally {
        this.triageLoading = false;
      }
    },

    requestGoogleAccessToken() {
      return new Promise((resolve, reject) => {
        const oauth2 = globalThis.google?.accounts?.oauth2;
        if (!oauth2) {
          reject(new Error("Google Identity Services nicht geladen (Adblocker oder offline?)."));
          return;
        }
        const client = oauth2.initTokenClient({
          client_id: this.googleClientId,
          scope: "https://www.googleapis.com/auth/gmail.modify",
          callback: (resp) => {
            if (resp.error || !resp.access_token) {
              reject(new Error(resp.error_description || resp.error || "Kein Access-Token erhalten."));
              return;
            }
            this.gmailAccessToken = resp.access_token;
            resolve(resp.access_token);
          },
          error_callback: (err) => {
            reject(new Error(err?.message || "Google-Anmeldung abgebrochen."));
          },
        });
        client.requestAccessToken({ prompt: "" });
      });
    },

    async importFromGmail() {
      const labelName = (this.gmailLabel || "").trim();
      if (!labelName) {
        this.triageError = "Bitte ein Gmail-Label angeben.";
        return;
      }
      localStorage.setItem("agentmate_gmail_label_v1", labelName);
      this.gmailLoading = true;
      this.triageError = "";
      this.triageNotice = "";

      try {
        const token = this.gmailAccessToken || (await this.requestGoogleAccessToken());
        let res = await fetch("./api/gmail/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accessToken: token,
            labelName,
            model: this.selectedModel || undefined,
            runTriage: true,
          }),
        });

        // Falls Token abgelaufen, einmalig neu anfordern
        if (res.status === 400) {
          const errData = await res.clone().json().catch(() => ({}));
          if (typeof errData.error === "string" && errData.error.includes("Access-Token")) {
            this.gmailAccessToken = "";
            const freshToken = await this.requestGoogleAccessToken();
            res = await fetch("./api/gmail/import", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                accessToken: freshToken,
                labelName,
                model: this.selectedModel || undefined,
                runTriage: true,
              }),
            });
          }
        }

        const data = await res.json();
        if (data.pendingQueue) {
          this.pendingQueue = data.pendingQueue;
        }
        if (!res.ok) {
          this.triageError = data.error || "Gmail-Import fehlgeschlagen";
          return;
        }
        if (data.triageReport) {
          this.lastTriageRun = data.triageReport;
        }
        this.triageNotice =
          `Gmail '${data.labelName}': ${data.scannedMessages} E-Mail(s) geprüft, ${data.enqueuedAttachments} Anhang/Anhänge importiert, ${data.unlabeledMessages} Label entfernt.`;
      } catch (err) {
        this.triageError = err instanceof Error ? err.message : "Gmail-Import fehlgeschlagen";
      } finally {
        this.gmailLoading = false;
      }
    },

    renderMarkdown(text) {
      if (!text) return "";
      try {
        if (typeof globalThis.marked !== "undefined" && globalThis.marked.parse) {
          const parsed = globalThis.marked.parse(text, { async: false });
          if (typeof parsed === "string") return parsed;
        }
      } catch (err) {
        console.warn("Markdown parse failed:", err);
      }
      const div = document.createElement("div");
      div.textContent = text;
      return div.innerHTML.replace(/\n/g, "<br>");
    },

    scrollToBottom() {
      this.$nextTick(() => {
        const el = document.getElementById("agent-chat-thread");
        if (el) el.scrollTop = el.scrollHeight;
      });
    },

    clearChat() {
      this.chatMessages = [];
      this.copiedIdx = -1;
    },

    async copyMessage(idx) {
      const msg = this.chatMessages[idx];
      if (!msg || !msg.content) return;
      try {
        await navigator.clipboard.writeText(msg.content);
        this.copiedIdx = idx;
        setTimeout(() => {
          if (this.copiedIdx === idx) this.copiedIdx = -1;
        }, 1600);
      } catch (err) {
        console.warn("Copy failed:", err);
      }
    },

    sendQuickPrompt(text) {
      this.chatInput = text;
      this.sendChat();
    },

    onDragOver(event) {
      if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
      }
    },

    handleFileSelect(event) {
      const file = event?.target?.files?.[0];
      if (file) this.processImageFile(file);
      if (event?.target) event.target.value = "";
    },

    handlePaste(event) {
      const items = event?.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          const file = items[i].getAsFile();
          if (file) {
            event.preventDefault();
            this.processImageFile(file);
            return;
          }
        }
      }
    },

    handleDrop(event) {
      if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      const file = event?.dataTransfer?.files?.[0];
      if (file && file.type.startsWith("image/")) {
        this.processImageFile(file);
      }
    },

    clearAttachedImage() {
      this.attachedImage = null;
    },

    processImageFile(file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const MAX_DIM = 1600;
          let width = img.width;
          let height = img.height;
          if (width > MAX_DIM || height > MAX_DIM) {
            if (width > height) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            } else {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          this.attachedImage = canvas.toDataURL("image/jpeg", 0.85);
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    },

    onChatKeydown(event) {
      if (!event || event.key !== "Enter" || event.shiftKey || event.isComposing) return;
      const isMobileTouch = typeof window !== "undefined" && (
        (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) ||
        (navigator.maxTouchPoints > 0 && window.innerWidth < 768)
      );
      if (isMobileTouch && !event.ctrlKey && !event.metaKey) return;
      if (typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      this.sendChat();
    },

    autoResizeChatInput(el) {
      if (!el) return;
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 144) + "px";
    },

    async sendChat(event) {
      if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      const text = this.chatInput.trim();
      const image = this.attachedImage;
      if ((!text && !image) || this.chatLoading) return;

      this.chatMessages.push({
        role: "user",
        content: text || "Bitte analysiere dieses Bild.",
        image: image || undefined,
      });
      this.chatInput = "";
      this.attachedImage = null;
      if (this.$refs && this.$refs.chatInput) {
        this.$refs.chatInput.style.height = "auto";
      }
      this.chatLoading = true;
      this.scrollToBottom();

      try {
        const recentMessages = this.chatMessages.slice(-12);
        let latestImgIdx = -1;
        for (let i = recentMessages.length - 1; i >= 0; i--) {
          if (recentMessages[i].image) {
            latestImgIdx = i;
            break;
          }
        }
        const payloadMessages = recentMessages.map((m, i) => ({
          role: m.role,
          content: m.content,
          image: i === latestImgIdx ? m.image : undefined,
        }));
        const res = await fetch("./api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: this.selectedModel || undefined,
            messages: payloadMessages,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          this.chatMessages.push({
            role: "assistant",
            content: "Fehler: " + (data.error || "Unbekannter Fehler"),
          });
          return;
        }
        this.chatMessages.push({
          role: "assistant",
          content: data.reply,
          toolsUsed: data.toolsUsed || [],
        });
      } catch (err) {
        this.chatMessages.push({
          role: "assistant",
          content: "Netzwerkfehler: " + (err instanceof Error ? err.message : "Unbekannt"),
        });
      } finally {
        this.chatLoading = false;
        this.scrollToBottom();
        this.$nextTick(() => {
          if (this.$refs && this.$refs.chatInput) {
            this.$refs.chatInput.focus();
          }
        });
      }
    },
  };
  });
});
