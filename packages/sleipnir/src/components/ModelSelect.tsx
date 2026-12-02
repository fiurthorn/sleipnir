/**
 * @project Sleipnir Stack / Components
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { HtmlEscapedString } from "hono/utils/html";

export interface ModelSelectProps {
  groupsExpr: string;
  xModel?: string;
  xBindValue?: string;
  xOnChange?: string;
  selectedExpr?: string;
  emptyLabel?: string;
  class?: string;
  ariaLabel?: string;
}

export const ModelSelect = (props: ModelSelectProps): HtmlEscapedString | Promise<HtmlEscapedString> => {
  const selectAttrs: Record<string, unknown> = {
    class: props.class ?? "select select-sm select-bordered font-mono text-xs w-full",
  };
  if (props.xModel) selectAttrs["x-model"] = props.xModel;
  if (props.xBindValue) selectAttrs["x-bind:value"] = props.xBindValue;
  if (props.xOnChange) selectAttrs["x-on:change"] = props.xOnChange;
  if (props.ariaLabel) selectAttrs["aria-label"] = props.ariaLabel;

  const selectedBinding = props.selectedExpr ?? (props.xModel ? `m.id === ${props.xModel}` : undefined);
  const optionAttrs: Record<string, unknown> = {
    "x-bind:value": "m.id",
    "x-text": "m.name",
  };
  if (selectedBinding) {
    optionAttrs["x-bind:selected"] = selectedBinding;
  }

  return (
    <select {...selectAttrs}>
      {props.emptyLabel ? <option value="">{props.emptyLabel}</option> : null}
      <template x-for={`group in ${props.groupsExpr}`} x-bind:key="group.id">
        <optgroup x-bind:label="group.label">
          <template x-for="m in group.models" x-bind:key="m.id">
            <option {...optionAttrs} />
          </template>
        </optgroup>
      </template>
    </select>
  );
};
