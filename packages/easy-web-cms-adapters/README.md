# @easy-web/cms-adapters

Decap CMS integration package for the [easy-web](https://github.com/achimismaili/easy-web) ecosystem. It provides typed content definitions, Decap config generation, the standalone admin page, and an opt-in Astro integration for previewing source assets.

## What's included

- **`AdminPage` Astro component** — standalone HTML page with no site layout or MSAL. Generated-config mode defaults to Decap CMS 3.16.3; legacy no-config mode remains on 3.14.0.
- **Typed content definitions** — one model generates the Decap form, Astro schema, and TypeScript data type.
- **`easyWebCmsPreviewAssets()`** — serves source images in development and emits bounded CMS preview renditions in production.
- **Legacy frontmatter types and config scaffold utilities** — retained for 1.x compatibility.

## Usage

## Content-aware CLI generation

`createCmsContentSiteRecipes(composition, options)` composes core's shell/content
recipes with a `cms.decap-editor` recipe. Use the CLI's top-level `composition`
and `recipes.cms` backend/media settings; do not nest another composition inside
the CMS options. Add `cms-admin` to each editable content type.

Core retains the only collection schema, content routes and Astro config. The CMS
recipe emits settings and a standalone `/admin/` route using `AdminPage`, with
`buildContentCompositionDecapConfig` deriving its forms from the recorded
composition at build time. Non-bound collections stay out of the editor.
Pass admitted shell options as the optional third argument to
`createCmsContentSiteRecipes(composition, options, shellOptions)` when generating
an editable shell. With `shellOptions.editablePages: true`, the generated admin
calls `buildEditableSiteDecapConfig(siteSchemas, locales, options, siteEditorFields)`
to compile editor metadata against the authoritative core/site schemas.
The generated core layout consumes the validated values.
`createCmsShellRecipes(shellOptions, options)` supplies the same editor without
requiring an unrelated content collection. These page-editing APIs require the
forthcoming core/CMS `^1.16.0` release. Theme and header configuration do not
become CMS fields; existing two-argument calls preserve their previous behavior.
Optional fourth-argument presentation settings are keyed by content-type ID.
They select lightbox and cover fallback in generated UI without adding those
choices to the entity composition or the CMS's storage contract.

`buildSchemaDecapConfig` exposes the same supported editor subset for explicit
definitions. It is not an arbitrary Zod converter: custom refinements run at
build time and may reject content the editor saved. Unsupported exported
constraints and missing/mismatched field mappings fail explicitly. Existing
`buildDecapConfig` plus `AdminPage config={...}` remains the advanced explicit
configuration path; it bypasses editor mapping checks, never core validation.
See [extensions, warnings, removal and manual adoption](../../apps/docs/src/content/docs/guides/upgrading-editable-sites.mdx).

This generator supports the same single-locale or DE/EN title/slug/body, optional
summary/image/order slice as core; it does not narrow the existing standalone
`cmsMediaRecipe` API or its supported traits.

Generated content-plus-CMS sites require core and CMS adapters `^1.9.0`, the first
release exporting `buildContentCompositionDecapConfig` and its coupled core recipe
APIs. Selecting `order` or DE/EN content raises both floors to `^1.10.0` for
the ordering or localization APIs. Lightbox generation uses core/CMS `^1.15.0`.
These are runtime minima, independent
of the version of the creation tool. The standalone media recipe needs core
`^1.6.0` for its emitted `fieldsForTraits` API; selecting `order` raises its CMS
adapter floor to `^1.10.0` for the optional numeric field behavior.
It also declares `@astrojs/markdown-remark`, required by its emitted remark-plugin
configuration on Astro 7 rather than relying on the host to install it.

The optional CMS `order` field accepts finite integers, including negative and
zero values, without configured minimum or maximum bounds. Omitted values sort
last in generated content lists.

The first media root owns uploads and sample images; every explicit root gets a
preview mapping. Duplicate/overlapping roots fail validation. The shell composes
the shared markdown processor, preview integration and SEO without merging
generated JavaScript. `shell.noIndex` remains effective, and `/admin/` is always
excluded from search. None of this supplies preview-host authentication.

Backend settings contain public identifiers only. Cloud provisioning, repository
permissions and Entra setup remain external. Saves target the selected backend
branch (default `main`); no editorial workflow is enabled.

## Source-asset previews

Definitions with `mediaFolder: 'src/assets/...'` and `publicFolder: '/src/assets/...'` intentionally produce Astro `ImageMetadata`. Frontend pages therefore keep optimized `/_astro/...` URLs. Decap, however, requests `public_folder` literally. Enable explicit source-to-public mappings when editors need those previews:

```ts
import { defineConfig } from 'astro/config';
import { easyWebCmsPreviewAssets } from '@easy-web/cms-adapters';

export default defineConfig({
  integrations: [
    easyWebCmsPreviewAssets({
      folders: [
        { source: 'src/assets/galleries', publicPath: '/src/assets/galleries' },
      ],
    }),
  ],
});
```

Party200 maps both `src/assets/images` and `src/assets/galleries`; Harley maps its one `src/assets/images` folder. The pilot stores editor images under `public/images`, so it does not need this integration.

During local development, owned paths serve contained original browser images with `no-store` and `nosniff` headers. Production builds emit renditions at the same `/src/assets/...` paths: raster images are auto-oriented, fitted inside 1600x1600 without enlargement, and retain their extension; SVG and GIF files pass through unchanged. Inputs over 25 MiB, outputs over 5 MiB, videos (including MOV), unknown formats, malformed images, symlink escapes, and collisions are skipped or rejected as appropriate. Source and public suffixes must match exactly, and overlapping ownership is forbidden.

Install `sharp@^0.35.0` in consumers that enable the integration. Sharp is an optional peer and is loaded only when the integration emits a build. No raw source tree is mirrored.

## Other usage

See the documentation site and `docs/entra-cms-setup.md` in your instance repo for content definitions and Entra ID app registration guidance.

```ts
import AdminPage from '@easy-web/cms-adapters/components/AdminPage.astro';
```

`AdminPage` uses the compiled helpers shipped in `dist`, so packed consumers do not need unpublished TypeScript sources. Build the package before consuming it directly from a workspace checkout.

### Editor notice and admin footer

An instance can expose one public, editor-managed notice and a list of footer links around Decap's dedicated mount. Define the singleton once, use the same definition for Decap and Astro validation, and pass the validated entry to `AdminPage`:

```ts
import {
  defaultAdminContent,
  defineSingleton,
  fieldSets,
} from '@easy-web/cms-adapters';

export const admin = defineSingleton({
  name: 'admin',
  label: 'Editor notice and footer',
  file: 'src/content/data/admin.json',
  fields: fieldSets.admin({ uiLocale: 'en' }),
});

export const initialAdminContent = defaultAdminContent({ uiLocale: 'en' });
```

```astro
---
import AdminPage from '@easy-web/cms-adapters/components/AdminPage.astro';
import { getEntry } from 'astro:content';

const adminEntry = await getEntry('admin', 'admin');
if (!adminEntry) throw new Error('Missing admin singleton');
---

<AdminPage config={config} lang="en" admin={adminEntry.data} />
```

`notice.level` is typed as `info | warning | critical`, so editors get a constrained select and developers get IDE completion. Notice copy is plain text; the optional notice link and footer links allow only root-relative paths or `https://` URLs. The generated default links to the website, `/version`, the editor-focused Decap features page, and the singleton editor at `/admin/#/edit/site_config/admin`.

The selected `uiLocale` controls the CMS labels and starter copy only. It does not create multilingual notice data. Values rendered around Decap are publicly visible on `/admin` and are not protected by the CMS login; never place confidential information there. Changes become visible after the next successful site deployment.

## Deprecated scaffold API

The old `src/scaffold/generate-config.ts` and `src/scaffold/config-template.yml` scaffold path, together with the hand-written interfaces under `src/types/`, is deprecated. Define content once with `field`, `fieldSets`, `defineContentType`, and `defineSingleton`; then use `buildDecapConfig` for Decap configuration and `toAstroSchema` for Astro validation.

The deprecated API remains available throughout the 1.x line for compatibility and is removed in 2.0.

The following imports are legacy examples:

```ts
import type { BlogFrontmatter } from '@easy-web/cms-adapters';
import { generateDecapConfig } from '@easy-web/cms-adapters';
```

## Architecture

Part of the `@easy-web/*` package family. See [ADR 0006](https://github.com/achimismaili/websites/blob/main/docs/decisions/0006-cms-agnostic-adapter-pattern.md) for the design rationale.
