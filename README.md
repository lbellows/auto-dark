# Auto Dark

Firefox extension that turns light websites dark and leaves already-dark sites alone.

- **Detection:** after load, samples the visible background on a 3x3 grid (plus `color-scheme`). If most samples are dark, nothing changes. Re-checks at `load` and 1.5 s later for late-rendering apps.
- **Conversion:** `invert(1) hue-rotate(180deg)` on `<html>`, re-inverted on images, video, canvas and iframes so media keeps its real colours. Large sections that are already dark (a black header, a footer) are flipped back so they stay dark, and large light bars inside them are flipped again.
- **No white flash on repeat visits:** each site's last verdict is cached in `storage.local` and applied at `document_start`.
- **Per-site off switch:** toolbar popup → "Disable on this site" adds the hostname (minus `www.`) to an ignore list in `storage.sync`. The popup lists ignored sites and can remove them. Changes apply live, no reload.

## Load it

- Temporary: `about:debugging#/runtime/this-firefox` → "Load Temporary Add-on…" → `manifest.json`.
- Dev loop: `npx web-ext run`
- Package: `npx web-ext build`

## Known limits

A filter on the whole page costs rendering time: on slickdeals.net in headless (software-rendered) Firefox, the slowest 5% of scroll frames went from 22 ms to ~97 ms; median frames were unchanged at 17 ms. GPU rendering should be cheaper. Dark Reader's ~900 KB default mode avoids this by rewriting the site's CSS instead.


CSS background images (hero banners etc.) get inverted, since a filter can't tell them from colour. Sites that are light only in a few places but dark in most of the viewport count as dark.

## Publishing

`.github/workflows/publish.yml` lints every push. When `manifest.json` has a version with no matching `v<version>` tag, it submits the add-on to addons.mozilla.org and tags the commit. To release: bump `version`, push to `main`.

Needs repo secrets `AMO_JWT_ISSUER` and `AMO_JWT_SECRET` (AMO API key/secret from https://addons.mozilla.org/developers/addon/api/key/). Without them the publish step is skipped with a warning.
