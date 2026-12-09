# @achimismaili/easy-web-seo

## 1.18.2

### Patch Changes

- Updated dependencies [4eb4b46]
  - @easy-web/core@1.18.2

## 1.18.1

### Patch Changes

- Updated dependencies [76ab26f]
  - @easy-web/core@1.18.1

## 1.18.0

### Patch Changes

- Updated dependencies [1920fb4]
  - @easy-web/core@1.18.0

## 1.17.0

### Patch Changes

- Updated dependencies [c96605b]
  - @easy-web/core@1.17.0

## 1.16.0

### Patch Changes

- Updated dependencies [c8b1074]
- Updated dependencies [fe2a163]
- Updated dependencies [c8b1074]
  - @easy-web/core@1.16.0

## 1.15.0

### Patch Changes

- Updated dependencies [6a36cbc]
  - @easy-web/core@1.15.0

## 1.14.0

### Patch Changes

- Updated dependencies [dcadcb3]
  - @easy-web/core@1.14.0

## 1.13.0

### Patch Changes

- Updated dependencies [84e809f]
  - @easy-web/core@1.13.0

## 1.12.0

### Patch Changes

- Updated dependencies [ea4f634]
  - @easy-web/core@1.12.0

## 1.11.0

### Patch Changes

- Updated dependencies [2897d5d]
  - @easy-web/core@1.11.0

## 1.10.0

### Patch Changes

- Updated dependencies [e5cf816]
- Updated dependencies [c32344a]
  - @easy-web/core@1.10.0

## 1.9.1

### Patch Changes

- Updated dependencies [c730c4a]
  - @easy-web/core@1.9.1

## 1.9.0

### Patch Changes

- Updated dependencies [3f659ac]
  - @easy-web/core@1.9.0

## 1.8.0

### Patch Changes

- Updated dependencies [fd16e96]
  - @easy-web/core@1.8.0

## 1.7.1

### Patch Changes

- Updated dependencies [9d6a2f2]
  - @easy-web/core@1.7.1

## 1.7.0

### Patch Changes

- Updated dependencies [7ffb156]
  - @easy-web/core@1.7.0

## 1.6.0

### Patch Changes

- Updated dependencies [91878a0]
  - @easy-web/core@1.6.0

## 1.5.0

### Patch Changes

- @easy-web/core@1.5.0

## 1.4.1

### Patch Changes

- Updated dependencies [d7c61cc]
  - @easy-web/core@1.4.1

## 1.4.0

### Minor Changes

- bd6320c: Add `@easy-web/core`, the new base package containing theme tokens, i18n helpers, all 28 shared components (plus the new `Media` and `StructuredData` primitives), the SEO integration and `SeoHead`, the markdown remark plugin, and the new content contracts module (base types, capability interfaces, JSON-LD mappers, and the `isPublished`/`assertImplements` helpers).

  `@easy-web/cms-adapters` gains typed Decap field builders, content-type/singleton definitions, `toAstroSchema`, `buildDecapConfig`, and a manual-init `AdminPage` path that loads a generated configuration instead of a hand-written `config.yml`.

  `@easy-web/theme-core`, `@easy-web/i18n`, `@easy-web/content-blocks`, `@easy-web/seo` and `@easy-web/markdown` become deprecated compatibility packages: every export they previously shipped keeps working unchanged, now re-exported from `@easy-web/core`. No existing import path breaks in this release; deprecated APIs point at their `@easy-web/core` replacement. Removal of the compatibility packages is planned for a future 2.0 once every site (including `darts.tv-1927.de`) has migrated.

### Patch Changes

- Updated dependencies [bd6320c]
  - @easy-web/core@1.4.0

## 1.3.3

### Patch Changes

- @easy-web/i18n@1.3.3

## 1.3.2

### Patch Changes

- da56f4d: Guard the documented component import forms with export-resolution smoke tests

  Issue #17 shipped because nothing in this repo ever resolved an import
  specifier. The `exports` maps were read by humans and by consumers, never by a
  test, so `@easy-web/cms-adapters/components/AdminPage.astro` could resolve to
  `AdminPage.astro.astro` and fail with `ERR_PACKAGE_PATH_NOT_EXPORTED` while
  every gate stayed green.

  Each of the three packages that declares subpath component or schema exports
  now carries an `exports-resolution.test.ts`. It reads the package's own
  `package.json`, expands every wildcard key against the real files on disk, and
  resolves the resulting specifiers through Node's actual package-exports
  algorithm via `createRequire(<that package.json>).resolve()`. Nothing is
  mocked and no specifier is hardcoded, so the probe list grows on its own as
  components and schemas are added.

  Coverage is per package:
  - **cms-adapters** — all three declared spellings of `AdminPage`
    (`./components/AdminPage`, `./components/AdminPage.astro`,
    `./src/components/AdminPage.astro`) must resolve to one and the same file.
  - **content-blocks** — every `.astro` component through both the extensionless
    and the `.astro`-suffixed form, plus every `./schemas/*` entry.
  - **seo** — `SeoHead` through both forms it declares.

  `@easy-web/cms-adapters` had no test script at all and now runs `vitest run`
  like its siblings, so the root `pnpm test` covers it.

  Verified as a real regression gate rather than a tautology: with the
  `"./components/*.astro"` keys from the #17 fix removed again, all three suites
  fail with `Cannot find module '…/<Component>.astro.astro'`, and restoring the
  keys turns them green.

  Tests only — no runtime, type, or `exports` surface changed.
  - @easy-web/i18n@1.3.2

## 1.3.1

### Patch Changes

- a0a82f5: Let component imports carry the `.astro` extension, as the READMEs already document

  Each of these three packages exposes its Astro components through a single
  wildcard export, `"./components/*": "./src/components/*.astro"`. The target
  appends the extension to whatever the wildcard captured, so the extension has
  to be absent from the specifier. Write it the way the READMEs show —
  `@easy-web/cms-adapters/components/AdminPage.astro` or
  `@easy-web/seo/components/SeoHead.astro` — and the capture is
  `AdminPage.astro`, the resolved target becomes
  `./src/components/AdminPage.astro.astro`, and the import fails with
  `ERR_PACKAGE_PATH_NOT_EXPORTED`.

  The documented form and the working form had drifted apart, and only the
  undocumented one resolved.

  Each package now also declares `"./components/*.astro"` pointing at the same
  target, so the extension-bearing specifier captures the bare component name
  and resolves to the same file. Node prefers the longer trailer when two
  patterns share a prefix, so `.astro` specifiers select the new key and
  everything else keeps selecting the old one.

  This is purely additive. The extensionless form is untouched and still
  resolves exactly as before, so no consumer has to change an import — both
  spellings now reach the same component, and sites can adopt the documented
  one whenever it suits them.

  Fixes #17
  - @easy-web/i18n@1.3.1

## 1.3.0

### Patch Changes

- 08cb136: Ship a `<PageShell>` landmark scaffold, make the crawl policy reach the page, and let single-locale sites drop the language switch

  **`<PageShell>` (new, content-blocks)** — a layout that renders
  `<Header /> <slot /> <Footer />` produces a document with no `<main>`
  landmark and no way to bypass the navigation, failing WCAG 2.1 SC 2.4.1
  "Bypass Blocks" (Level A) on every route whose content does not open with
  a heading. axe-core reports this via its `bypass` rule, which carries
  `reviewOnFail` — so it surfaces as _incomplete_, not a violation, and a
  gate asserting `violations.length === 0` stays green while the failure
  ships. `PageShell` owns the skip link, the `<main>` landmark, and the DOM
  order between them, because the skip link must precede the header to be
  the first focusable element — which a caller cannot arrange if it renders
  the header itself.

  **Crawl policy now reaches the document (seo)** — `easyWebSeo()` resolves
  the policy once and publishes it to `EASY_WEB_SEO_NO_INDEX`, which
  `robots.txt` generation consumed but `<SeoHead>` did not: its `noIndex`
  prop defaulted to `false`. The result was an integration and a document
  disagreeing about the same policy — sitemap suppressed and robots.txt
  disallowing everything, while every page still shipped without a robots
  meta tag. `<SeoHead>` now defaults the prop from the published policy.
  An explicit prop still wins, so a single page can opt out of a site-wide
  setting, and 404 routes remain unconditionally noindexed.

  **Optional `locales` prop on all four header variants (content-blocks)** —
  the language switch rendered unconditionally, so a single-locale site
  shipped a control that navigates to a route it does not build. Pass the
  locales the site actually serves and the switch is omitted when there is
  only one. Omitting the prop keeps the previous behaviour, so existing
  consumers are unaffected.
  - @easy-web/i18n@1.3.0

## 1.2.3

### Patch Changes

- 84c3d42: Stop the built 404 documents from being indexable

  Azure Static Web Apps returns the correct `404` status for a genuine miss, but
  the 404 documents themselves are ordinary files, so requesting `/404` or
  `/<locale>/404` directly answers `200`. That is a soft 404: a page whose content
  says "not found" while its status says otherwise. Worse, it carried a
  self-referencing canonical, actively asserting it was a canonical destination.

  `<SeoHead>` now emits `noindex, nofollow` and omits the canonical when the route
  is a 404. An explicit `noIndex` prop still applies as before, and every other
  route is unchanged.

  This is deliberately a metadata fix rather than a routing one. Forcing a real
  `404` status would mean the integration writing SWA route rules, and ADR 0013
  amendment A2 records why that surface is treated carefully: a previous version
  generated a greedy per-locale route that shadowed an entire language of the site.
  Exact-match status rules would not repeat that failure, but they interact with
  `navigationFallback` in ways that need live verification, so they are tracked as
  follow-up work rather than bundled here.
  - @easy-web/i18n@1.2.3

## 1.2.2

### Patch Changes

- Updated dependencies [9e5463b]
  - @easy-web/i18n@1.2.2

## 1.2.1

### Patch Changes

- b96f19f: Keep hreflang and sitemap URLs in the form the site actually serves

  Two gaps in 1.2.0 let the URL form diverge again, both found by comparing the
  built output of a real instance rather than by unit test.

  **`createI18n` ignored the resolved URL form.** It is called from instance code,
  not from an Astro integration, so it cannot read `astro.config.mjs` and defaulted
  to trailing slashes. On a site configured with `trailingSlash: 'never'` the
  canonical correctly dropped the slash while every hreflang alternate kept it —
  including the self-referencing one, which invalidates the whole cluster. It now
  inherits the form `@easy-web/seo` resolved, and an explicit `trailingSlash`
  passed to `createI18n` still wins.

  **Sitemap entries were not re-rendered into the served form.** `<loc>` and the
  `xhtml:link` alternates came straight from `@astrojs/sitemap`, so they could
  differ from the canonical the same build emitted. Both are now rendered through
  the same helper that produces the canonical.

  One cosmetic difference remains and is intentional: the underlying `sitemap`
  library writes the site root as a bare origin (`https://example.com`) while the
  canonical writes `https://example.com/`. Those are the same URL — an empty path
  normalises to `/` before the request is sent — so no crawler sees two URLs, and
  post-processing the emitted XML to force agreement is not worth the fragility.

- Updated dependencies [b96f19f]
  - @easy-web/i18n@1.2.1

## 1.2.0

### Minor Changes

- a22aa62: Derive the SWA trailingSlash redirect from Astro config

  Azure Static Web Apps serves `/about` and `/about/` with `200` by default, so
  both forms are reachable and only the canonical tag disambiguates them. Microsoft
  recommends configuring an explicit `trailingSlash` strategy so one form `301`s to
  the other; until now every instance had to remember to hand-edit
  `staticwebapp.config.json` to get it, and nothing stopped that value from
  contradicting the canonical URLs `@easy-web/seo` emits.

  `easyWebNotFound()` now derives `trailingSlash` from the same Astro configuration
  that drives canonical, hreflang and sitemap URLs, and manages it through the
  existing sidecar so it stays upgrade-safe:

  | Astro config                                | Emitted `trailingSlash`                                                |
  | :------------------------------------------ | :--------------------------------------------------------------------- |
  | `trailingSlash: 'always'` or `'never'`      | used as-is — an explicit statement of intent outranks the output shape |
  | `build.format: 'directory'` (Astro default) | `always`                                                               |
  | `build.format: 'file'`                      | `never`                                                                |
  | `build.format: 'preserve'`                  | left unmanaged, with a warning                                         |

  `preserve` mirrors the source tree, so some routes emit as files and others as
  directories. No single redirect rule is correct for the whole site, so the key is
  left alone rather than guessed.

  A `trailingSlash` you set yourself in `staticwebapp.config.json` still wins, with
  a warning, exactly as a user-defined `responseOverrides.404` already does. Remove
  it to hand control back to the integration.

  Also fixes `@easy-web/seo`'s resolution of the same value. It previously ignored
  an explicit `trailingSlash: 'always'` whenever `build.format` was not `directory`,
  and silently treated `preserve` as no-slash. Both packages now apply the same
  precedence.

  Behaviour change on upgrade: instances on Astro defaults will start emitting
  `"trailingSlash": "always"`, so SWA begins `301`-ing `/about` to `/about/`. To
  get the opposite form, set `trailingSlash: 'never'` in `astro.config.mjs` — one
  line, and the canonical, hreflang, sitemap and redirect all follow it together.

### Patch Changes

- @easy-web/i18n@1.2.0

## 1.1.0

### Minor Changes

- cb8ab71: Make canonical, hreflang and sitemap URLs agree; support translated slugs

  Four defects observed on live instances. The first three share one root cause:
  both hreflang surfaces assumed a route uses the same slug in every locale, and
  each failed differently.

  **`/admin/` was advertised in the sitemap while robots.txt blocked it.**
  `@easy-web/seo` hardcoded `Disallow: /admin/` in the robots.txt route but passed
  no exclusion to `@astrojs/sitemap`. Both outputs now derive from one internal
  crawl policy, so they cannot drift again.

  **Translated slugs got no sitemap alternates.** `@astrojs/sitemap` pairs
  translations by comparing the path left after the locale prefix is stripped, so
  `/datenschutz/` and `/en/privacy/` landed in different groups and their
  `xhtml:link` alternates were dropped.

  **Translated slugs got in-page hreflang pointing at 404s.** `getAlternateLinks()`
  derived alternates by re-prefixing the current path, so the DE privacy page
  advertised `/en/datenschutz/` — a URL that does not exist.

  **Canonical and sitemap disagreed on trailing slashes.** Instances hand-write
  `pathname` props in mixed conventions, so `<SeoHead>` emitted
  `/datenschutz` while the sitemap emitted `/datenschutz/`. Both forms return 200,
  so Google saw competing duplicates with no consistent canonical.

  ## Breaking changes
  - **Every canonical, hreflang and `og:url` is now normalised** to the form the
    site actually serves, derived from Astro's `build.format` and `trailingSlash`.
    With Astro's defaults this means a trailing slash (`/about/`), which matches
    the sitemap. Expect Google to re-process canonicals after deploying.
  - `/admin/` is excluded from the sitemap and cannot be re-admitted via `filter`,
    which now composes with the crawl policy using AND semantics.
  - `noIndex: true` no longer emits a sitemap. It previously produced one that its
    own robots.txt globally blocked and never advertised.
  - Automatic hreflang tags are now language-only (`en`) instead of a guessed
    region (`en-EN`). The old heuristic uppercased the language code, which is
    correct only when language and region coincide (`de-DE`, `fr-FR`) and invented
    nonexistent regions otherwise (`en-EN`, `ja-JA`, `sv-SV`) that Google discards.
    Pass `sitemapLocales` for region-specific tags.
  - `@easy-web/seo` now requires `@easy-web/i18n` at runtime, not just for types.

  ## New

  `localizedPaths` declares routes whose slug differs per locale, and is consumed
  by both the sitemap and the page `<head>`:

  ```js
  // astro.config.mjs
  easyWebSeo({
    sitemapLocales: { de: 'de-DE', en: 'en-US' },
    localizedPaths: [{ de: '/datenschutz/', en: '/en/privacy/' }],
  });

  // src/lib/i18n.ts
  createI18n({
    locales: ['de', 'en'],
    defaultLocale: 'de',
    baseUrl: 'https://example.de',
    localizedPaths: [{ de: '/datenschutz/', en: '/en/privacy/' }],
  });
  ```

  Declare the groups once in a shared module and import it into both call sites.
  A stale, misspelled or duplicated entry fails the build rather than degrading
  silently. Routes sharing a slug across locales pair automatically and must not
  be listed.

  `createI18n` and the SEO helpers also accept `trailingSlash: 'always' | 'never'`
  for instances that do not use Astro's default `directory` output.

### Patch Changes

- Updated dependencies [cb8ab71]
  - @easy-web/i18n@1.1.0

## 1.0.0

### Patch Changes

- @achimismaili/easy-web-i18n@1.0.0

## 0.2.0

### Minor Changes

- 8247db9: Initial release: AstroIntegration wrapping @astrojs/sitemap with i18n hreflang, dynamic robots.txt route with noIndex mode, and <SeoHead> Astro component (title, canonical, OpenGraph, Twitter Cards, hreflang, theme-color, manifest link).
