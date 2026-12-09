/**
 * @project Sleipnir Stack / Components
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import type { Child } from "hono/jsx";
import type { HtmlEscapedString } from "hono/utils/html";

export interface SleipnirModalProps {
  id: string;
  title: string;
  maxWidthClass?: string;
  children: Child;
  footer?: Child;
  onCloseExpr?: string;
}

/**
 * Einheitlicher nativer DaisyUI-Dialog (<dialog class="modal modal-bottom sm:modal-middle">).
 * Unterstützt nativ Escape, Backdrop-Klick und mobiles Bottom-Sheet-Layout (max-h-[90dvh]).
 */
export const SleipnirModal = ({
  id,
  title,
  maxWidthClass = "max-w-lg",
  children,
  footer,
  onCloseExpr,
}: SleipnirModalProps): HtmlEscapedString | Promise<HtmlEscapedString> => {
  const closeAttrs: Record<string, unknown> = onCloseExpr ? { "x-on:click": onCloseExpr } : {};

  return (
    <dialog id={id} class="modal modal-bottom sm:modal-middle">
      <div class={`modal-box ${maxWidthClass} w-full max-h-[90dvh] flex flex-col gap-3 p-4 sm:p-6`}>
        <div class="flex items-center justify-between gap-2 pb-2 border-b border-base-content/10 shrink-0">
          <h3 class="font-bold text-base truncate">{title}</h3>
          <form method="dialog">
            <button
              type="submit"
              class="btn btn-sm btn-ghost btn-circle"
              aria-label="Schließen"
              title="Schließen"
              {...closeAttrs}
            >
              ✕
            </button>
          </form>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto space-y-3">
          {children}
        </div>

        {footer
          ? (
            <div class="modal-action mt-1 pt-2 border-t border-base-content/10 flex items-center justify-end gap-2 shrink-0">
              {footer}
            </div>
          )
          : null}
      </div>
      <form method="dialog" class="modal-backdrop">
        <button type="submit" {...closeAttrs}>close</button>
      </form>
    </dialog>
  );
};
