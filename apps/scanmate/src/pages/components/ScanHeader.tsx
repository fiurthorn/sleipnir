/**
 * @project Sleipnir Stack / Scanmate
 * @authors Stefan & Sam (AI Peer)
 * @collaboration Erarbeitet im gemeinschaftlichen Dialog.
 * Architektur & Review: Stefan | Implementation & Synthese: Sam
 */

import { ThemeToggle } from "@sleipnir/core";

/** Top-Navbar mit Mobile-Toggle, Seitentitel und Theme-Umschalter. */
export const ScanHeader = () => (
  <header
    data-headroom="mobile"
    class="navbar bg-base-100 border-b border-base-content/10 px-3 md:px-6 py-2 flex justify-between z-10 min-h-12 gap-2 shrink-0"
  >
    <div class="flex items-center gap-1.5 md:gap-2 truncate min-w-0">
      {/* Hamburger Button auf Mobile */}
      <button
        type="button"
        class="btn btn-ghost btn-sm sm:btn-xs btn-square md:hidden shrink-0"
        x-on:click="mobileMenuOpen = !mobileMenuOpen"
        title="Menü öffnen"
      >
        ☰
      </button>

      <span class="text-xs font-mono opacity-50 hidden md:inline">
        Scanmate /
      </span>
      <span
        class="font-bold text-xs sm:text-sm md:text-base text-base-content truncate"
        x-text="getHeaderTitle()"
      >
      </span>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <div class="join border border-base-content/15 rounded-lg p-0.5 bg-base-200">
        <button
          type="button"
          x-on:click="activeTab = 'archive'"
          x-bind:class="activeTab === 'archive' ? 'btn-primary font-medium' : 'btn-ghost'"
          class="btn btn-xs join-item"
        >
          Archiv
        </button>
        <button
          type="button"
          x-on:click="activeTab = 'new'"
          x-bind:class="activeTab === 'new' ? 'btn-primary font-medium' : 'btn-ghost'"
          class="btn btn-xs join-item"
        >
          Erfassung{" "}
          <span x-show="pages.length > 0" x-text="'(' + pages.length + ')'">
          </span>
        </button>
      </div>
      <ThemeToggle />
    </div>
  </header>
);
