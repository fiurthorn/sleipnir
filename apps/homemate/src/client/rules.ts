/**
 * @project Sleipnir Stack / Homemate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { formatFieldLabel, formatFieldUnit } from "./climate-math.ts";
import type { DraftAction, DraftCondition, HomemateState, RuleCondition, RuleDefinition, ZigbeeDeviceInfo } from "./types.ts";

export function createRulesMethods(): Partial<HomemateState> & ThisType<HomemateState> {
  return {
    get isEditingRule(): boolean {
      return this.editingRuleId !== null;
    },
    get ruleFormHeading(): string {
      return this.editingRuleId ? "Regel bearbeiten" : "Neue Regel erstellen";
    },
    get ruleSubmitLabel(): string {
      return this.editingRuleId ? "Änderungen speichern" : "Regel speichern";
    },
    get rulesTabLabel(): string {
      return `Regeln (${this.rules.length})`;
    },
    get hasRuleFilter(): boolean {
      return this.ruleFilterIeee !== null;
    },
    get ruleFilterLabel(): string {
      const dev = this.devices.find((d) => d.ieeeAddr === this.ruleFilterIeee);
      return dev ? dev.friendlyName : (this.ruleFilterIeee ?? "");
    },
    get filteredRules(): RuleDefinition[] {
      if (!this.ruleFilterIeee) {
        return this.rules;
      }
      const targetDev = this.devices.find((d) => d.ieeeAddr === this.ruleFilterIeee);
      return this.rules.filter(
        (r) =>
          r.match.ieee === "*" ||
          (!r.match.ieee && !r.match.room) ||
          r.match.ieee === this.ruleFilterIeee ||
          (targetDev?.room && r.match.room === targetDev.room),
      );
    },
    get hasFilteredRules(): boolean {
      return this.filteredRules.length > 0;
    },
    get hasNoFilteredRules(): boolean {
      return this.filteredRules.length === 0;
    },
    get logicBtnAnyClass(): string {
      return this.newRuleLogic === "any" ? "btn-primary" : "btn-ghost";
    },
    get logicBtnAllClass(): string {
      return this.newRuleLogic === "all" ? "btn-primary" : "btn-ghost";
    },
    get canRemoveCondition(): boolean {
      return this.newRuleConditions.length > 1;
    },
    get canRemoveAction(): boolean {
      return this.newRuleActions.length > 1;
    },

    openDeviceRules(device: ZigbeeDeviceInfo): void {
      this.ruleFilterIeee = device.ieeeAddr;
      this.newRuleIeee = device.ieeeAddr;
      this.activeTab = "rules";
    },
    clearRuleFilter(): void {
      this.ruleFilterIeee = null;
    },
    setLogicAny(): void {
      this.newRuleLogic = "any";
    },
    setLogicAll(): void {
      this.newRuleLogic = "all";
    },
    addRuleCondition(): void {
      this.newRuleConditions.push({
        key: `c-${Date.now()}-${Math.random()}`,
        field: "temperature",
        op: "lt",
        value: "19",
      });
    },
    removeRuleCondition(cond: DraftCondition): void {
      if (this.newRuleConditions.length <= 1) return;
      this.newRuleConditions = this.newRuleConditions.filter((c) => c.key !== cond.key);
    },
    addEventmateAction(): void {
      this.newRuleActions.push({
        key: `a-${Date.now()}-${Math.random()}`,
        type: "eventmate",
        severity: "error",
        title: "",
        ieee: "",
        state: "ON",
      });
    },
    addZigbeeAction(): void {
      this.newRuleActions.push({
        key: `a-${Date.now()}-${Math.random()}`,
        type: "zigbee_command",
        severity: "error",
        title: "",
        ieee: this.devices[0]?.ieeeAddr ?? "",
        state: "ON",
      });
    },
    removeRuleAction(act: DraftAction): void {
      if (this.newRuleActions.length <= 1) return;
      this.newRuleActions = this.newRuleActions.filter((a) => a.key !== act.key);
    },
    isEventmateAction(act: DraftAction): boolean {
      return act.type === "eventmate";
    },
    isZigbeeAction(act: DraftAction): boolean {
      return act.type === "zigbee_command";
    },
    actionTypeLabel(act: DraftAction): string {
      return act.type === "eventmate" ? "Meldung → Eventmate" : "Schalten → Zigbee";
    },

    async createRule(): Promise<void> {
      const name = this.newRuleName.trim();
      const ieee = this.newRuleIeee.trim();
      const cooldownMinutes = Math.max(0, Number(this.newRuleCooldown) || 0);
      if (!name || !ieee) return;

      const conditions: RuleCondition[] = [];
      for (const draft of this.newRuleConditions) {
        const raw = draft.value.trim();
        if (!raw) continue;
        if (draft.op === "eq") {
          if (raw === "true" || raw === "false") {
            conditions.push({ field: draft.field, eq: raw === "true" });
            continue;
          }
          const num = Number(raw);
          conditions.push({ field: draft.field, eq: Number.isFinite(num) && draft.field !== "state" ? num : raw });
          continue;
        }
        const num = Number(raw);
        if (!Number.isFinite(num)) continue;
        conditions.push({ field: draft.field, [draft.op]: num });
      }
      if (conditions.length === 0) return;

      const actions: RuleDefinition["then"] = [];
      for (const act of this.newRuleActions) {
        if (act.type === "eventmate") {
          const firstField = conditions[0].field;
          const severity = act.severity === "info_push" ? "info" : act.severity;
          actions.push({
            type: "eventmate",
            severity,
            push: act.severity === "info_push" ? true : undefined,
            title: act.title.trim() || `${name} ausgelöst`,
            details: `{{friendlyName}} ({{room}}): ${firstField} = {{${firstField}}}`,
          });
          continue;
        }
        const target = act.ieee.trim() || ieee;
        actions.push({
          type: "zigbee_command",
          ieee: target,
          state: act.state,
        });
      }
      if (actions.length === 0) return;

      const rule: RuleDefinition = {
        id: this.editingRuleId ?? `rule-${Date.now()}`,
        name,
        enabled: this.editingRuleId ? this.editingRuleEnabled : true,
        match: { ieee },
        when: this.newRuleLogic === "all" ? { all: conditions } : { any: conditions },
        cooldownMinutes,
        then: actions,
      };

      this.busy = true;
      try {
        const res = await fetch("./api/rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(rule),
        });
        if (res.ok) {
          this.cancelEditRule();
          await this.refresh();
        }
      } finally {
        this.busy = false;
      }
    },

    startEditRule(rule: RuleDefinition): void {
      this.editingRuleId = rule.id;
      this.editingRuleEnabled = rule.enabled;
      this.newRuleName = rule.name;
      this.newRuleIeee = rule.match.ieee ?? "*";
      this.newRuleCooldown = String(rule.cooldownMinutes ?? 0);

      const hasAll = Array.isArray(rule.when.all) && rule.when.all.length > 0;
      this.newRuleLogic = hasAll ? "all" : "any";
      const rawConds = (hasAll ? rule.when.all : rule.when.any) ?? [];
      const mappedConds: DraftCondition[] = rawConds.map((c, idx) => {
        let op: DraftCondition["op"] = "gt";
        let val = "";
        if (c.gt !== undefined) {
          op = "gt";
          val = String(c.gt);
        } else if (c.lt !== undefined) {
          op = "lt";
          val = String(c.lt);
        } else if (c.gte !== undefined) {
          op = "gte";
          val = String(c.gte);
        } else if (c.lte !== undefined) {
          op = "lte";
          val = String(c.lte);
        } else if (c.eq !== undefined) {
          op = "eq";
          val = String(c.eq);
        }
        const field = (["temperature", "humidity", "pressure", "occupancy", "illumination", "state", "battery"].includes(c.field)
          ? c.field
          : "temperature") as DraftCondition["field"];
        return { key: `edit-c-${idx}-${Date.now()}`, field, op, value: val };
      });
      this.newRuleConditions = mappedConds.length > 0 ? mappedConds : [{ key: `c-${Date.now()}`, field: "temperature", op: "gt", value: "23" }];

      const mappedActions: DraftAction[] = rule.then.map((act, idx) => {
        if (act.type === "eventmate") {
          const actWithPush = act as { severity?: string; push?: boolean; title?: string };
          const sev = actWithPush.severity === "info" && actWithPush.push === true
            ? "info_push"
            : ((actWithPush.severity as DraftAction["severity"]) ?? "error");
          return {
            key: `edit-a-${idx}-${Date.now()}`,
            type: "eventmate",
            severity: sev,
            title: actWithPush.title ?? "",
            ieee: "",
            state: "ON",
          };
        }
        return {
          key: `edit-a-${idx}-${Date.now()}`,
          type: "zigbee_command",
          severity: "error",
          title: "",
          ieee: act.ieee ?? (this.devices[0]?.ieeeAddr ?? ""),
          state: (act.state as DraftAction["state"]) ?? "ON",
        };
      });
      this.newRuleActions = mappedActions.length > 0
        ? mappedActions
        : [{ key: `a-${Date.now()}`, type: "eventmate", severity: "error", title: "", ieee: "", state: "ON" }];
      globalThis.scrollTo({ top: 0, behavior: "smooth" });
    },

    cancelEditRule(): void {
      this.editingRuleId = null;
      this.editingRuleEnabled = true;
      this.newRuleName = "";
      this.newRuleCooldown = "15";
      this.newRuleLogic = "any";
      this.newRuleConditions = [{ key: `c-${Date.now()}`, field: "temperature", op: "gt", value: "23" }];
      this.newRuleActions = [{ key: `a-${Date.now()}`, type: "eventmate", severity: "error", title: "", ieee: "", state: "ON" }];
    },

    async toggleRuleEnabled(rule: RuleDefinition): Promise<void> {
      this.busy = true;
      try {
        await fetch("./api/rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...rule, enabled: !rule.enabled }),
        });
        await this.refresh();
      } finally {
        this.busy = false;
      }
    },

    async deleteRule(rule: RuleDefinition): Promise<void> {
      this.busy = true;
      try {
        await fetch(`./api/rules/${encodeURIComponent(rule.id)}`, {
          method: "DELETE",
        });
        await this.refresh();
      } finally {
        this.busy = false;
      }
    },

    ruleBadgeClass(rule: RuleDefinition): string {
      return rule.enabled ? "badge-success" : "badge-ghost";
    },
    ruleStatusText(rule: RuleDefinition): string {
      return rule.enabled ? "Aktiv" : "Pausiert";
    },
    ruleToggleLabel(rule: RuleDefinition): string {
      return rule.enabled ? "Pausieren" : "Aktivieren";
    },
    ruleTargetLabel(rule: RuleDefinition): string {
      if (rule.match.room) return `Raum: ${rule.match.room}`;
      if (rule.match.ieee === "*" || (!rule.match.ieee && !rule.match.room)) {
        return "Alle Geräte (*)";
      }
      if (rule.match.ieee) {
        const dev = this.devices.find((d) => d.ieeeAddr === rule.match.ieee);
        return dev ? dev.friendlyName : rule.match.ieee;
      }
      return "Alle Geräte";
    },
    ruleConditionLabel(rule: RuleDefinition): string {
      const joiner = rule.when.all ? " UND " : " ODER ";
      return [...(rule.when.all ?? []), ...(rule.when.any ?? [])]
        .map((c) => {
          const label = formatFieldLabel(c.field);
          const unit = formatFieldUnit(c.field);
          if (c.gt !== undefined) return `${label} > ${c.gt}${unit}`;
          if (c.lt !== undefined) return `${label} < ${c.lt}${unit}`;
          if (c.gte !== undefined) return `${label} ≥ ${c.gte}${unit}`;
          if (c.lte !== undefined) return `${label} ≤ ${c.lte}${unit}`;
          return label;
        })
        .join(joiner);
    },
    ruleActionLabel(rule: RuleDefinition): string {
      if (rule.then.length === 0) return "Keine Aktion";
      return rule.then
        .map((act) => {
          if (act.type === "eventmate") {
            return act.title ? `Eventmate: ${act.title}` : "Eventmate-Meldung";
          }
          if (act.state) return `Schalten: ${act.state}`;
          return act.type;
        })
        .join(", ");
    },
    ruleCooldownLabel(rule: RuleDefinition): string {
      return `Cooldown ${rule.cooldownMinutes}m`;
    },
  };
}
