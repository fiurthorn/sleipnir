/**
 * @project Sleipnir Stack / Eventmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { z } from "zod";
import { getDataDir, getVapidSubject } from "./config.ts";

export interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  createdAt: string;
}

export const pushSubscriptionInputSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(16),
    auth: z.string().min(8),
  }),
  userAgent: z.string().max(300).optional(),
});

interface VapidConfig {
  publicKey: string;
  privateJwk: JsonWebKey;
}

let vapidCache: VapidConfig | null = null;
let subsCache: PushSubscriptionRecord[] | null = null;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((acc, a) => acc + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function ensureVapidKeys(): Promise<VapidConfig> {
  if (vapidCache) {
    return vapidCache;
  }

  const filePath = `${getDataDir()}/vapid.json`;
  try {
    const raw = await Deno.readTextFile(filePath);
    const parsed = JSON.parse(raw) as VapidConfig;
    if (parsed.publicKey && parsed.privateJwk) {
      vapidCache = parsed;
      return vapidCache;
    }
  } catch {
    // Neu generieren
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const rawPub = new Uint8Array(await crypto.subtle.exportKey("raw", keyPair.publicKey));
  const privateJwk = await crypto.subtle.exportKey("jwk", keyPair.privateKey);

  vapidCache = {
    publicKey: toBase64Url(rawPub),
    privateJwk,
  };

  await Deno.mkdir(getDataDir(), { recursive: true });
  await Deno.writeTextFile(filePath, JSON.stringify(vapidCache, null, 2));
  return vapidCache;
}

async function ensureSubscriptions(): Promise<PushSubscriptionRecord[]> {
  if (subsCache !== null) {
    return subsCache;
  }
  const filePath = `${getDataDir()}/subscriptions.json`;
  try {
    const raw = await Deno.readTextFile(filePath);
    const parsed = JSON.parse(raw) as unknown;
    subsCache = Array.isArray(parsed) ? (parsed as PushSubscriptionRecord[]) : [];
  } catch {
    subsCache = [];
  }
  return subsCache;
}

async function persistSubscriptions(subs: PushSubscriptionRecord[]): Promise<void> {
  const dir = getDataDir();
  const filePath = `${dir}/subscriptions.json`;
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  await Deno.mkdir(dir, { recursive: true });
  await Deno.writeTextFile(tmpPath, JSON.stringify(subs, null, 2));
  await Deno.rename(tmpPath, filePath);
}

/** Liefert den öffentlichen VAPID-Key für den Browser-PushManager. */
export async function getVapidPublicKey(): Promise<string> {
  const cfg = await ensureVapidKeys();
  return cfg.publicKey;
}

/** Listet registrierte Push-Subscriptions (nur Metadaten). */
export async function listPushSubscriptions(): Promise<Array<{ id: string; endpointHost: string; userAgent?: string; createdAt: string }>> {
  const subs = await ensureSubscriptions();
  return subs.map((s) => {
    let endpointHost = "unknown";
    try {
      endpointHost = new URL(s.endpoint).host;
    } catch {
      // ignore
    }
    return { id: s.id, endpointHost, userAgent: s.userAgent, createdAt: s.createdAt };
  });
}

/** Speichert oder aktualisiert eine Push-Subscription. */
export async function savePushSubscription(input: z.infer<typeof pushSubscriptionInputSchema>): Promise<PushSubscriptionRecord> {
  const subs = await ensureSubscriptions();
  const existing = subs.find((s) => s.endpoint === input.endpoint);
  if (existing) {
    existing.keys = input.keys;
    existing.userAgent = input.userAgent ?? existing.userAgent;
    await persistSubscriptions(subs);
    return existing;
  }

  const record: PushSubscriptionRecord = {
    id: crypto.randomUUID(),
    endpoint: input.endpoint,
    keys: input.keys,
    userAgent: input.userAgent,
    createdAt: new Date().toISOString(),
  };
  subs.push(record);
  await persistSubscriptions(subs);
  return record;
}

/** Entfernt eine Push-Subscription anhand Endpoint oder ID. */
export async function removePushSubscription(endpointOrId: string): Promise<boolean> {
  const subs = await ensureSubscriptions();
  const idx = subs.findIndex((s) => s.endpoint === endpointOrId || s.id === endpointOrId);
  if (idx === -1) {
    return false;
  }
  subs.splice(idx, 1);
  await persistSubscriptions(subs);
  return true;
}

async function buildVapidAuthHeader(endpoint: string, vapid: VapidConfig): Promise<string> {
  const origin = new URL(endpoint).origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const enc = new TextEncoder();

  const headerB64 = toBase64Url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify({ aud: origin, exp, sub: getVapidSubject() })));
  const signingInput = `${headerB64}.${payloadB64}`;

  const privateKey = await crypto.subtle.importKey(
    "jwk",
    vapid.privateJwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, enc.encode(signingInput)),
  );
  const jwt = `${signingInput}.${toBase64Url(sig)}`;
  return `vapid t=${jwt}, k=${vapid.publicKey}`;
}

async function encryptWebPushPayload(sub: PushSubscriptionRecord, payloadJson: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const uaPublicBytes = fromBase64Url(sub.keys.p256dh);
  const authSecret = fromBase64Url(sub.keys.auth);

  const uaPublicKey = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(uaPublicBytes),
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );

  const asKeyPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const asPublicBytes = new Uint8Array(await crypto.subtle.exportKey("raw", asKeyPair.publicKey));

  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaPublicKey }, asKeyPair.privateKey, 256),
  );

  const ecdhHkdfKey = await crypto.subtle.importKey("raw", toArrayBuffer(ecdhSecret), "HKDF", false, ["deriveBits"]);
  const keyInfo = concatBytes(enc.encode("WebPush: info\0"), uaPublicBytes, asPublicBytes);
  const ikm = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt: toArrayBuffer(authSecret), info: toArrayBuffer(keyInfo) },
      ecdhHkdfKey,
      256,
    ),
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const ikmHkdfKey = await crypto.subtle.importKey("raw", toArrayBuffer(ikm), "HKDF", false, ["deriveBits"]);

  const cekBytes = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: toArrayBuffer(salt),
        info: toArrayBuffer(enc.encode("Content-Encoding: aes128gcm\0")),
      },
      ikmHkdfKey,
      128,
    ),
  );

  const nonceBytes = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: toArrayBuffer(salt),
        info: toArrayBuffer(enc.encode("Content-Encoding: nonce\0")),
      },
      ikmHkdfKey,
      96,
    ),
  );

  const aesKey = await crypto.subtle.importKey("raw", toArrayBuffer(cekBytes), "AES-GCM", false, ["encrypt"]);
  const plaintext = concatBytes(enc.encode(payloadJson), new Uint8Array([2]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: toArrayBuffer(nonceBytes) }, aesKey, toArrayBuffer(plaintext)),
  );

  const header = new Uint8Array(21);
  header.set(salt, 0);
  const view = new DataView(header.buffer);
  view.setUint32(16, 4096, false);
  header[20] = asPublicBytes.length;

  return concatBytes(header, asPublicBytes, ciphertext);
}

/** Sendet eine Web-Push-Benachrichtigung an alle registrierten Geräte. */
export async function sendWebPushToAll(payload: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}): Promise<{ sent: number; failed: number; removed: number }> {
  const subs = await ensureSubscriptions();
  if (subs.length === 0) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const vapid = await ensureVapidKeys();
  const payloadJson = JSON.stringify(payload);

  let sent = 0;
  let failed = 0;
  let removed = 0;
  const expiredEndpoints: string[] = [];

  for (const sub of subs) {
    try {
      const authHeader = await buildVapidAuthHeader(sub.endpoint, vapid);
      const encryptedBody = await encryptWebPushPayload(sub, payloadJson);
      const res = await fetch(sub.endpoint, {
        method: "POST",
        headers: {
          "Authorization": authHeader,
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          "TTL": "86400",
          "Urgency": "high",
        },
        body: toArrayBuffer(encryptedBody),
        signal: AbortSignal.timeout(8000),
      });

      if (res.status === 201 || res.status === 200 || res.status === 202) {
        await res.body?.cancel().catch(() => {});
        sent++;
      } else if (res.status === 404 || res.status === 410) {
        await res.body?.cancel().catch(() => {});
        expiredEndpoints.push(sub.endpoint);
        removed++;
      } else {
        const errBody = await res.text().catch(() => "");
        console.warn(`[Eventmate] Web-Push fehlgeschlagen (HTTP ${res.status}): ${errBody.slice(0, 200)}`);
        failed++;
      }
    } catch (err) {
      console.warn("[Eventmate] Web-Push Netzwerk-/Crypto-Fehler:", err instanceof Error ? err.message : String(err));
      failed++;
    }
  }

  if (expiredEndpoints.length > 0) {
    subsCache = subs.filter((s) => !expiredEndpoints.includes(s.endpoint));
    await persistSubscriptions(subsCache);
  }

  return { sent, failed, removed };
}
