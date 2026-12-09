# @easy-web/cli

## 0.7.4

### Patch Changes

- Updated dependencies [4eb4b46]
  - @easy-web/core@1.18.2
  - @easy-web/auth@1.18.2
  - @easy-web/cms-adapters@1.18.2

## 0.7.3

### Patch Changes

- Updated dependencies [76ab26f]
  - @easy-web/core@1.18.1
  - @easy-web/auth@1.18.1
  - @easy-web/cms-adapters@1.18.1

## 0.7.2

### Patch Changes

- Updated dependencies [1920fb4]
  - @easy-web/core@1.18.0
  - @easy-web/auth@1.18.0
  - @easy-web/cms-adapters@1.18.0

## 0.7.1

### Patch Changes

- Updated dependencies [c96605b]
  - @easy-web/core@1.17.0
  - @easy-web/cms-adapters@1.17.0
  - @easy-web/auth@1.17.0

## 0.7.0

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

### Patch Changes

- 665a4ed: Run the fixed Windows pnpm installation command through cmd.exe without Node's
  deprecated shell-with-arguments mode, preserving structured CLI error output.
  Serialize the subprocess-heavy CLI integration test files to avoid competing
  Astro builds and repeated Windows target-safety checks.
- Updated dependencies [c8b1074]
- Updated dependencies [fe2a163]
- Updated dependencies [c8b1074]
  - @easy-web/core@1.16.0
  - @easy-web/cms-adapters@1.16.0
  - @easy-web/auth@1.16.0

## 0.6.0

### Minor Changes

- 6a36cbc: Allow generated content lists to opt into schedule start-date ordering, with optional numeric overrides.

### Patch Changes

- Updated dependencies [6a36cbc]
  - @easy-web/core@1.15.0
  - @easy-web/auth@1.15.0
  - @easy-web/cms-adapters@1.15.0

## 0.5.0

### Minor Changes

- dcadcb3: Allow generated content types to opt into optional descriptive cover images, including matching CMS fields.

### Patch Changes

- Updated dependencies [dcadcb3]
  - @easy-web/core@1.14.0
  - @easy-web/cms-adapters@1.14.0
  - @easy-web/auth@1.14.0

## 0.4.0

### Minor Changes

- 84e809f: Generate optional photo galleries for content types, including CMS photo fields and accessible alt text.

### Patch Changes

- Updated dependencies [84e809f]
  - @easy-web/core@1.13.0
  - @easy-web/auth@1.13.0
  - @easy-web/cms-adapters@1.13.0

## 0.3.2

### Patch Changes

- ea4f634: Generate opt-in schedule dates in content schemas, lists, detail pages and CMS forms.
- Updated dependencies [ea4f634]
  - @easy-web/core@1.12.0
  - @easy-web/auth@1.12.0
  - @easy-web/cms-adapters@1.12.0

## 0.3.1

### Patch Changes

- 2897d5d: Add opt-in per-content-type publication gating to generated content sites.
- Updated dependencies [2897d5d]
  - @easy-web/core@1.11.0
  - @easy-web/cms-adapters@1.11.0
  - @easy-web/auth@1.11.0

## 0.3.0

### Minor Changes

- e5cf816: Add opt-in bilingual DE/EN content generation with localized CMS editing and validated page/sitemap alternates.

### Patch Changes

- c32344a: Add optional CMS-controlled numeric ordering to generated content compositions and lists.
  Admit the CLI 0.3 release in first-party recipe compatibility metadata.
- Updated dependencies [e5cf816]
- Updated dependencies [c32344a]
  - @easy-web/core@1.10.0
  - @easy-web/cms-adapters@1.10.0
  - @easy-web/auth@1.10.0

## 0.2.1

### Patch Changes

- c730c4a: Correct generated dependency minima to match emitted runtime APIs: content sites
  require core 1.6.0 for trait schemas, and content-plus-CMS sites require core and
  CMS adapters 1.9.0 for the composition helper and coupled core APIs. Keep the
  shell-only range unchanged and require 1.6.0 for the standalone CMS media recipe's
  fieldsForTraits import, and declare the markdown processor needed by its Astro 7
  configuration. Adopt the corrected
  recipe owners in the CLI and cover generated sites with packed-CLI, published
  minimum-runtime consumer checks without weakening release-age policy.
- Updated dependencies [c730c4a]
  - @easy-web/core@1.9.1
  - @easy-web/cms-adapters@1.9.1
  - @easy-web/auth@1.9.1

## 0.2.0

### Minor Changes

- 3f659ac: Connect CMS-independent content composition to deterministic site generation. Generate typed collections, example content, contract adapters, list/detail routes, navigation and SEO for a single content locale, rejecting unsupported traits and bindings explicitly. Keep logical graph contributions separate from generated file paths.

  Generated shells include their own Astro typecheck configuration and shared SEO head, with robots output owned solely by the SEO integration. Extend first-party recipe compatibility to the CLI 0.2 line; application-auth mounting remains deferred.

  Add opt-in CMS editor generation from the same top-level composition, exposing only cms-admin-bound collections. Keep core as the sole schema and Astro-config owner while composing the existing AdminPage, markdown source-image handling and explicit media preview mappings. Reject missing bindings, duplicated composition and overlapping media roots before generation. Preserve the standalone CMS recipe API.

### Patch Changes

- Updated dependencies [3f659ac]
  - @easy-web/core@1.9.0
  - @easy-web/auth@1.9.0
  - @easy-web/cms-adapters@1.9.0

## 0.1.3

### Patch Changes

- Updated dependencies [fd16e96]
  - @easy-web/core@1.8.0
  - @easy-web/auth@1.8.0
  - @easy-web/cms-adapters@1.8.0

## 0.1.2

### Patch Changes

- Updated dependencies [9d6a2f2]
- Updated dependencies [9d6a2f2]
  - @easy-web/core@1.7.1
  - @easy-web/cms-adapters@1.7.1
  - @easy-web/auth@1.7.1

## 0.1.1

### Patch Changes

- Updated dependencies [b3929b2]
- Updated dependencies [7ffb156]
  - @easy-web/cms-adapters@1.7.0
  - @easy-web/core@1.7.0
  - @easy-web/auth@1.7.0

## 0.1.0

### Minor Changes

- 38a58ef: Implement config-driven site creation with additive package fragments, isolated Git staging, exact output validation and one commit. Reject unsupported shared Astro configuration before generation.

### Patch Changes

- Updated dependencies [91878a0]
  - @easy-web/core@1.6.0
  - @easy-web/auth@1.6.0
  - @easy-web/cms-adapters@1.6.0
