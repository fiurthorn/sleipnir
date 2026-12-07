/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { parse as parseYaml, stringify as stringifyYaml } from "@std/yaml";
import { z } from "zod";
import { type DeviceCommand, type MetricValue, type RuleCondition, type RuleDefinition, ruleSchema, type TelemetryEvent } from "../domain/types.ts";
import type { EventmateConfig } from "./config.ts";

const rulesFileSchema = z.object({
  rules: z.array(ruleSchema).default([]),
});

type CommandDispatcher = (ieeeAddr: string, command: DeviceCommand) => Promise<void>;

/** Prüft, ob eine einzelne Bedingung gegen die Event-Metriken erfüllt ist. */
export function matchesCondition(cond: RuleCondition, metrics: Record<string, MetricValue>): boolean {
  const val = metrics[cond.field];
  if (val === undefined) {
    return false;
  }

  if (cond.eq !== undefined && val !== cond.eq) {
    return false;
  }
  if (cond.neq !== undefined && val === cond.neq) {
    return false;
  }

  const hasNumericOp = cond.gt !== undefined || cond.lt !== undefined || cond.gte !== undefined || cond.lte !== undefined;
  if (!hasNumericOp) {
    return true;
  }
  if (typeof val !== "number") {
    return false;
  }
  if (cond.gt !== undefined && !(val > cond.gt)) {
    return false;
  }
  if (cond.lt !== undefined && !(val < cond.lt)) {
    return false;
  }
  if (cond.gte !== undefined && !(val >= cond.gte)) {
    return false;
  }
  if (cond.lte !== undefined && !(val <= cond.lte)) {
    return false;
  }
  return true;
}

/** Prüft die `all`/`any`-Bedingungen einer Regel. */
export function evaluateConditions(when: RuleDefinition["when"], metrics: Record<string, MetricValue>): boolean {
  const allConds = when.all ?? [];
  const anyConds = when.any ?? [];
  if (allConds.length === 0 && anyConds.length === 0) {
    return false;
  }
  if (allConds.length > 0 && !allConds.every((c) => matchesCondition(c, metrics))) {
    return false;
  }
  if (anyConds.length > 0 && !anyConds.some((c) => matchesCondition(c, metrics))) {
    return false;
  }
  return true;
}

/** Ersetzt `{{feld}}`-Platzhalter in Regeltexten durch Event-Werte. */
export function renderRuleTemplate(template: string, event: TelemetryEvent): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_äöüÄÖÜß]+)\s*\}\}/g, (_match, key: string) => {
    if (key === "friendlyName" || key === "device" || key === "gerät") {
      return event.friendlyName;
    }
    if (key === "room") {
      return event.room ?? "";
    }
    if (key === "ieeeAddr") {
      return event.ieeeAddr;
    }
    const metric = event.metrics[key];
    return metric !== undefined ? String(metric) : "";
  });
}

/** Prüft, ob eine Regel auf das auslösende Gerät (inkl. Wildcard "*") passt. */
export function matchesRuleTarget(rule: RuleDefinition, event: TelemetryEvent): boolean {
  if (rule.match.ieee && rule.match.ieee !== "*" && rule.match.ieee !== event.ieeeAddr) {
    return false;
  }
  if (rule.match.room && rule.match.room !== "*" && rule.match.room !== event.room) {
    return false;
  }
  return true;
}

export class RuleEngine {
  private readonly filePath: string;
  private rules: RuleDefinition[] = [];
  private readonly lastTriggered = new Map<string, number>();

  constructor(
    dataDir: string,
    private readonly eventmate: EventmateConfig,
    private readonly onCommand: CommandDispatcher,
  ) {
    this.filePath = `${dataDir}/rules.yaml`;
  }

  async load(): Promise<void> {
    try {
      const raw = await Deno.readTextFile(this.filePath);
      const parsedYaml = parseYaml(raw);
      const validated = rulesFileSchema.safeParse(parsedYaml ?? { rules: [] });
      if (!validated.success) {
        console.warn("[Homemate] Ungültige rules.yaml ignoriert:", validated.error.flatten());
        return;
      }
      this.rules = validated.data.rules;
    } catch (error) {
      if (error instanceof Deno.errors.NotFound) {
        this.rules = [];
        return;
      }
      console.warn("[Homemate] Konnte rules.yaml nicht laden:", error);
    }
  }

  list(): RuleDefinition[] {
    return this.rules;
  }

  async upsert(rule: RuleDefinition): Promise<RuleDefinition> {
    const idx = this.rules.findIndex((r) => r.id === rule.id);
    if (idx === -1) {
      this.rules.push(rule);
    } else {
      this.rules[idx] = rule;
    }
    await this.persist();
    return rule;
  }

  async remove(id: string): Promise<boolean> {
    const next = this.rules.filter((r) => r.id !== id);
    if (next.length === this.rules.length) {
      return false;
    }
    this.rules = next;
    this.lastTriggered.delete(id);
    await this.persist();
    return true;
  }

  async evaluate(event: TelemetryEvent): Promise<void> {
    if (event.type !== "telemetry") {
      return;
    }

    const now = Date.now();
    for (const rule of this.rules) {
      if (!rule.enabled) {
        continue;
      }
      if (!matchesRuleTarget(rule, event)) {
        continue;
      }
      if (!evaluateConditions(rule.when, event.metrics)) {
        continue;
      }

      const isWildcard = !rule.match.ieee || rule.match.ieee === "*";
      const cooldownKey = isWildcard ? `${rule.id}:${event.ieeeAddr}` : rule.id;
      const last = this.lastTriggered.get(cooldownKey) ?? 0;
      const cooldownMs = rule.cooldownMinutes * 60_000;
      if (cooldownMs > 0 && now - last < cooldownMs) {
        continue;
      }

      this.lastTriggered.set(cooldownKey, now);
      await this.executeActions(rule, event);
    }
  }

  private async executeActions(rule: RuleDefinition, event: TelemetryEvent): Promise<void> {
    for (const action of rule.then) {
      if (action.type === "eventmate") {
        await this.sendToEventmate(rule, action, event);
        continue;
      }

      if (action.type === "zigbee_command") {
        const target = action.ieee ?? event.ieeeAddr;
        try {
          await this.onCommand(target, {
            state: action.state,
            brightness: action.brightness,
          });
        } catch (error) {
          console.error(`[Homemate] Regel '${rule.id}' Schaltfehler:`, error);
        }
      }
    }
  }

  private async sendToEventmate(
    rule: RuleDefinition,
    action: Extract<RuleDefinition["then"][number], { type: "eventmate" }>,
    event: TelemetryEvent,
  ): Promise<void> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.eventmate.token) {
      headers.Authorization = `Bearer ${this.eventmate.token}`;
    }

    try {
      const res = await fetch(`${this.eventmate.url}/api/events`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          source: "homemate",
          severity: action.severity,
          push: action.push,
          category: "home",
          title: renderRuleTemplate(action.title, event),
          details: action.details ? renderRuleTemplate(action.details, event) : undefined,
          dedupeKey: `homemate:${rule.id}:${event.ieeeAddr}`,
          meta: {
            ruleId: rule.id,
            ieeeAddr: event.ieeeAddr,
            device: event.friendlyName,
          },
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        console.warn(`[Homemate] Eventmate-Push fehlgeschlagen (HTTP ${res.status}): ${text.slice(0, 140)}`);
      }
    } catch (error) {
      console.warn("[Homemate] Eventmate nicht erreichbar:", error instanceof Error ? error.message : String(error));
    }
  }

  private async persist(): Promise<void> {
    const content = stringifyYaml({ rules: this.rules });
    await Deno.writeTextFile(this.filePath, content);
  }
}
