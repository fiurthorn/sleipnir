[private]
default:
	@just --list

mod agentmate 'apps/agentmate/Justfile'
mod eventmate 'apps/eventmate/Justfile'
mod notemate 'apps/notemate/Justfile'
mod scanmate 'apps/scanmate/Justfile'
mod schattenbild 'apps/schattenbild/Justfile'
mod skaldmate 'apps/skaldmate/Justfile'
mod theme 'packages/sleipnir-theme/Justfile'

version := replace(replace_regex(`git describe --tags --always --match=v*`, "v|-g.*", ""), "-", ".")

[group('lifecycle')]
get-version:
    @echo {{ version }}

[private]
guard-clean:
    @test -z "$(git status --porcelain)" || (echo "\n⛔ CRITICAL: Git working directory is dirty!\n   Committe deine Änderungen, bevor du ein Paket baust.\n" && exit 1)

[group('lifecycle')]
create-version tag: guard-clean
    git tag -a "v{{ tag }}" -m "Version {{ tag }}"
    git push origin "v{{ tag }}" --tags
    git push

[group('lifecycle')]
install-hooks:
    @mkdir -p .git/hooks
    @ln -sf ../../utils/hooks/pre-commit .git/hooks/pre-commit
    @chmod +x utils/hooks/pre-commit
    @echo "✅ Pre-Commit Hook installiert (.git/hooks/pre-commit -> utils/hooks/pre-commit)"

[group('lifecycle')]
check:
    deno fmt
    deno lint --fix
    deno check

[group('lifecycle')]
test:
    deno test -P=app

[group('lifecycle')]
lint:
    deno lint

[group('lifecycle')]
fmt:
    deno fmt

[group('lifecycle')]
fmt-notes:
    @just notemate fmt-notes


[group('lifecycle')]
update-dependencies:
    deno update

[group('lifecycle')]
build-css:
    @just notemate build-css
    @just scanmate build-css
    @just agentmate build-css
    @just skaldmate build-css
    @just schattenbild build-css
    @just eventmate build-css

[group('lifecycle')]
build-caddy-pages:
    deno run -A utils/build-caddy-pages.ts

[group('lifecycle')]
build-client:
    @just notemate build-client
    @just scanmate build-client
    @just agentmate build-client
    @just skaldmate build-client
    @just schattenbild build-client
    @just eventmate build-client
    @just build-caddy-pages

[group('lifecycle')]
generate-version:
    @rm -f "packages/sleipnir/src/version.g.ts"
    echo "// Automatisch generiert - nicht editieren" > "packages/sleipnir/src/version.g.ts"
    echo "export const VERSION = \"{{version}}\";" >> "packages/sleipnir/src/version.g.ts"
    @echo "✅ version.ts mit Version {{version}} erstellt."


[group('lifecycle')]
build: build-css build-client sync-hub
    @just theme package

[group('lifecycle')]
sync-hub:
    @echo "sync-hub: Noch nicht implementiert."


vendor_dir := "packages/sleipnir/static/vendor"

[group('vendor')]
update-libs:
    just update-vendor "https://cdn.jsdelivr.net/npm/@alpinejs/mask@3.x.x/dist/cdn.min.js"     "alpine-mask.min.js"
    just update-vendor "https://cdn.jsdelivr.net/npm/@alpinejs/persist@3.x.x/dist/cdn.min.js"  "alpine-persist.min.js"
    just update-vendor "https://cdn.jsdelivr.net/npm/@alpinejs/focus@3.x.x/dist/cdn.min.js"    "alpine-focus.min.js"
    just update-vendor "https://cdn.jsdelivr.net/npm/@alpinejs/collapse@3.x.x/dist/cdn.min.js" "alpine-collapse.min.js"
    just update-vendor "https://cdn.jsdelivr.net/npm/@alpinejs/csp@3.x.x/dist/cdn.min.js"      "alpine.min.js"
    just update-vendor "https://cdn.jsdelivr.net/npm/marked/marked.min.js"                     "marked.min.js"
    just update-vendor "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js" "highlight.min.js"
    just update-vendor "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/nord.min.css" "nord.min.css"
    just update-vendor "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js" "mermaid.min.js"
    just update-vendor "https://cdn.jsdelivr.net/npm/minisearch@7.1.1/dist/umd/index.min.js"   "minisearch.min.js"
    just sync-vendor

[private]
update-vendor url vendor:
    @mkdir -p {{vendor_dir}}
    @curl -sL "{{url}}" -o "{{vendor_dir}}/{{vendor}}"
    @echo "✅ Download: {{vendor_dir}}/{{vendor}}"
    @zopfli "{{vendor_dir}}/{{vendor}}"
    @brotli -kf "{{vendor_dir}}/{{vendor}}"
    @echo "✅ Komprimiert: {{vendor}}"

[group('vendor')]
sync-vendor:
    @mkdir -p apps/notemate/static/vendor apps/scanmate/static/vendor apps/agentmate/static/vendor apps/skaldmate/static/vendor apps/schattenbild/static/vendor
    @cp -r {{vendor_dir}}/* apps/notemate/static/vendor/
    @cp -r {{vendor_dir}}/* apps/scanmate/static/vendor/
    @cp -r {{vendor_dir}}/* apps/agentmate/static/vendor/
    @cp -r {{vendor_dir}}/* apps/skaldmate/static/vendor/
    @cp -r {{vendor_dir}}/* apps/schattenbild/static/vendor/
    @echo "✅ Vendor-Assets synchronisiert nach Notemate, Scanmate, Agentmate, Skaldmate & Schattenbild."


