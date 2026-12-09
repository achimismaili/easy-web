# @easy-web/core

## 1.18.2

### Patch Changes

- 4eb4b46: Keep inactive hero-slider slides out of keyboard navigation, resolve the current system theme before toggling, and raise default muted-text contrast on muted surfaces.

## 1.18.1

### Patch Changes

- 76ab26f: Add backward-compatible card layout hooks and an additive extra-actions slot to the shared header variants and their compatibility wrappers, and fix centered-header mobile navigation keyboard focus order.

## 1.18.0

### Minor Changes

- 1920fb4: Add optional brand-color and action-separator-width hooks to all header variants, preserving existing defaults and keyboard focus styling. Sites can theme header chrome without overriding component internals.

## 1.17.0

### Minor Changes

- c96605b: Initialize generated document themes with the existing no-flash helper and explicit document token styling, and align native color-scheme with theme selection. Add optional heading-family/weight and ordinary border-width hooks while preserving existing component defaults and runtime floors.

  Add localized Slug help explaining that navigation and other links are maintained separately, without rewriting links or changing validation. Document one-time theme adoption for older generated layouts without regeneration.

## 1.16.0

### Minor Changes

- c8b1074: Configure validated light/dark semantic colors, font-family stacks and existing
  header variants during creation, without forced branding or CMS theme fields.
  All header variants accept an explicit brand URL while preserving their defaults.
  Recipe presentation settings can opt photo-bearing content types into the shared lightbox and first-photo
  cover fallback; omitted options retain the plain grid and no fallback.
- fe2a163: Allow optional `recipes.shell.siteUrl` configuration during site creation.
  Validate absolute HTTP(S) URLs without credentials, query parameters or fragments
  and emit the supplied value into Astro configuration. Omitted values retain the
  existing placeholder, and invalid values fail before target creation.
- c8b1074: Add opt-in editable homepage, top-level Markdown pages and consumed site/navigation
  settings to the create-only CLI. Keep reusable schemas/navigation/routing behavior
  in core and generate thin explicitly extensible site wiring. Compile the supported
  Decap editor subset from authoritative core/site schemas plus separate adapter
  metadata; retain custom validation at build time and document the explicit editor
  escape hatch and manual adoption path. Reuse typed Decap field builders, support
  standalone shells and composed DE/EN sites, retain Astro base paths, and reject
  duplicate/reserved routes and missing settings. Existing omitted-option behavior
  is preserved; content authoring and deployment remain owner-controlled.

## 1.15.0

### Minor Changes

- 6a36cbc: Allow generated content lists to opt into schedule start-date ordering, with optional numeric overrides.

## 1.14.0

### Minor Changes

- dcadcb3: Allow generated content types to opt into optional descriptive cover images, including matching CMS fields.

## 1.13.0

### Minor Changes

- 84e809f: Generate optional photo galleries for content types, including CMS photo fields and accessible alt text.

## 1.12.0

### Minor Changes

- ea4f634: Generate opt-in schedule dates in content schemas, lists, detail pages and CMS forms.

## 1.11.0

### Minor Changes

- 2897d5d: Add opt-in per-content-type publication gating to generated content sites.

## 1.10.0

### Minor Changes

- e5cf816: Add opt-in bilingual DE/EN content generation with localized CMS editing and validated page/sitemap alternates.
- c32344a: Add optional CMS-controlled numeric ordering to generated content compositions and lists.
  Admit the CLI 0.3 release in first-party recipe compatibility metadata.

## 1.9.1

### Patch Changes

- c730c4a: Correct generated dependency minima to match emitted runtime APIs: content sites
  require core 1.6.0 for trait schemas, and content-plus-CMS sites require core and
  CMS adapters 1.9.0 for the composition helper and coupled core APIs. Keep the
  shell-only range unchanged and require 1.6.0 for the standalone CMS media recipe's
  fieldsForTraits import, and declare the markdown processor needed by its Astro 7
  configuration. Adopt the corrected
  recipe owners in the CLI and cover generated sites with packed-CLI, published
  minimum-runtime consumer checks without weakening release-age policy.

## 1.9.0

### Minor Changes

- 3f659ac: Connect CMS-independent content composition to deterministic site generation. Generate typed collections, example content, contract adapters, list/detail routes, navigation and SEO for a single content locale, rejecting unsupported traits and bindings explicitly. Keep logical graph contributions separate from generated file paths.

  Generated shells include their own Astro typecheck configuration and shared SEO head, with robots output owned solely by the SEO integration. Extend first-party recipe compatibility to the CLI 0.2 line; application-auth mounting remains deferred.

  Add opt-in CMS editor generation from the same top-level composition, exposing only cms-admin-bound collections. Keep core as the sole schema and Astro-config owner while composing the existing AdminPage, markdown source-image handling and explicit media preview mappings. Reject missing bindings, duplicated composition and overlapping media roots before generation. Preserve the standalone CMS recipe API.

## 1.8.0

### Minor Changes

- fd16e96: Add the typed Card headingLevel prop (h1-h6, default h3) for accessible heading hierarchies.
  Keep PageShell's focused skip link above every shared header using the existing layer tokens,
  and retain lightboxes above sticky headers. Derive Open Graph alternate locales from configured
  hreflang links instead of inventing bilingual metadata for single-language sites.

## 1.7.1

### Patch Changes

- 9d6a2f2: Keep Card and BlogPostCard images in responsive 16:9 cover frames by overriding intrinsic HTML heights with scoped height: auto. Preserve image metadata attributes and support local assets, string paths, and legacy image props without requiring a global image reset.

## 1.7.0

### Minor Changes

- 7ffb156: Add opt-in public build information to easyWebSeo with a prerendered /version page and an explicit host-capability opt-in for /version.json, both backed by one immutable, deterministic manifest. Resolve the exact installed core artifact version and verify explicitly enabled auth, cms-adapters and swa artifacts share the fixed-family version. Reject unknown fields and unsafe labels; expose no environment, infrastructure, dependency inventory or default timestamps. Keep generated routes out of sitemaps, publish explicit noindex directives without hiding them behind robots exclusions, and preserve feature-off behavior. The minor release propagates through the existing fixed-family release group.

## 1.6.0

### Minor Changes

- 91878a0: Add the building blocks for generating a complete site with `easy-web create`. All changes are additive, existing exports are unchanged.

  `@easy-web/core` now ships a capability recipe system. A recipe describes what a feature needs and what it provides, and a deterministic resolver turns a set of requested capabilities into an ordered graph. The graph can be exported as stable JSON or as a Mermaid diagram, so the same input always yields the same output. The new entry points are `@easy-web/core/recipes`, `@easy-web/core/recipes/schema` and `@easy-web/core/recipes/registry`.

  Core also gains:
  - Create-time localization and formatting contracts in `@easy-web/core/i18n`, covering locale parsing, format contexts and explicit date, number and currency formatters.
  - Generic content traits and presentation bindings, so a content type can be composed from reusable traits and bound to a visual block.
  - Demo content and legal page generators in `@easy-web/core/demo`.
  - A `site.shell` recipe that generates the Astro and package configuration, base layout, header, footer, navigation, fixed pages, localized paths, 404 page, SEO setup, Static Web Apps config, theme and brand files, and robots and sitemap output. Generated sites target Astro 7 and include the pnpm 11 build-script allowance they need.

  `@easy-web/auth` adds an `auth.single-island` recipe (`@easy-web/auth/recipe`). It generates a Microsoft sign-in mount that lives in exactly one React island, and checks that rule before output is written.

  `@easy-web/cms-adapters` adds a `cms.decap-media` recipe. It generates typed content definitions, the Decap configuration and admin page, and paired source and public media folders with bounded preview copies.

## 1.5.0

## 1.4.1

### Patch Changes

- d7c61cc: Republish @easy-web/core. Its first publish attempt (as part of the 1.4.0 release) failed with ENEEDAUTH because no npm Trusted Publisher existed yet for this brand-new package. The owner has since bootstrap-published a placeholder version and configured the Trusted Publisher (GitHub Actions, achimismaili/easy-web, release.yml); this changeset forces a fresh publish attempt so @easy-web/core reaches npm alongside the rest of the family.

## 1.4.0

### Minor Changes

- bd6320c: Add `@easy-web/core`, the new base package containing theme tokens, i18n helpers, all 28 shared components (plus the new `Media` and `StructuredData` primitives), the SEO integration and `SeoHead`, the markdown remark plugin, and the new content contracts module (base types, capability interfaces, JSON-LD mappers, and the `isPublished`/`assertImplements` helpers).

  `@easy-web/cms-adapters` gains typed Decap field builders, content-type/singleton definitions, `toAstroSchema`, `buildDecapConfig`, and a manual-init `AdminPage` path that loads a generated configuration instead of a hand-written `config.yml`.

  `@easy-web/theme-core`, `@easy-web/i18n`, `@easy-web/content-blocks`, `@easy-web/seo` and `@easy-web/markdown` become deprecated compatibility packages: every export they previously shipped keeps working unchanged, now re-exported from `@easy-web/core`. No existing import path breaks in this release; deprecated APIs point at their `@easy-web/core` replacement. Removal of the compatibility packages is planned for a future 2.0 once every site (including `darts.tv-1927.de`) has migrated.
