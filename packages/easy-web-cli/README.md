# @easy-web/cli

Phase-1 create-only CLI. Generation is offline by default; installation is explicit.

The CLI establishes a maintainable, upgradeable website structure; it does not
finish the website. Content, custom features, integration setup and deployment
remain developer-owned. Compatible package updates should not require rerunning
the generator: shared behavior belongs in packages, while generated configuration
and composition remain site-owned. Core content contracts must stay extensible
across CMS/storage/UI, and non-core integrations must remain removable.
See the [upgradeability-first standards](../../apps/docs/src/content/docs/architecture/index.mdx#upgradeability-first-standards).
There is no existing-site regeneration or automatic upgrade command.

Editable profiles use package-owned core schemas/runtime helpers and build-time
CMS compilation, with explicit site schema extensions and editor-only mappings.
Editor checks cover only supported constraints; core validation remains
authoritative, including after CMS removal. Advanced explicit editor configuration
can save invalid data that fails the build. See the
[manual adoption and upgrade guide](../../apps/docs/src/content/docs/guides/upgrading-editable-sites.mdx)
for the exact source/derived boundary and future-update design; no updater exists.

```sh
easy-web create --config ./create.json --json
# Equivalent explicit offline form:
easy-web create --config ./create.json --no-install
# Opt in to dependency resolution through pnpm's ambient registry configuration:
easy-web create --config ./create.json --install
```

```json
{
  "target": "./new-site",
  "recipes": {
    "shell": { "siteName": "Example Site", "siteUrl": "https://example.com", "defaultLocale": "en", "noIndex": false },
    "auth": {}
  }
}
```

Shell is always selected; omit `auth` or `cms` to exclude them. Recipe options are
parsed with the package-owned schemas. CMS editor generation uses the top-level
content composition, as shown below. Arbitrary multi-recipe JS config merging is
not supported in Phase 1. Package dependencies, devDependencies and
scripts merge additively in resolver order; the later value wins a key collision.

Optional `recipes.shell.siteUrl` sets Astro's public `site` URL during creation.
Use an absolute HTTP(S) URL without credentials, query parameters or a fragment.
This is public configuration, not content or deployment provisioning. If omitted,
the existing `https://replace-with-your-domain.example` placeholder is preserved;
replace it before publishing the site. Invalid URLs fail before target creation.

### Editable pages and configurable presentation

Set `recipes.shell.editablePages: true` for an editable homepage, Markdown pages
and site/navigation settings. It works without other content collections; add
the usual `recipes.cms` backend/media configuration to expose them in Decap.
No site-wide authentication is added.

```json
{
  "target": "./new-site",
  "recipes": {
    "shell": {
      "siteName": "Example Site",
      "siteUrl": "https://example.com",
      "editablePages": true,
      "headerVariant": "flyout",
      "theme": {
        "light": { "primary": "#245788", "onPrimary": "#ffffff" },
        "dark": { "primary": "#8ab9ea", "onPrimary": "#111827" },
        "fonts": { "sans": ["Example Sans", "system-ui", "sans-serif"] }
      }
    }
  }
}
```

The generated `src/site-content/` contains `home/<locale>.md`, `pages/*.md`
(or `pages/<locale>/*.md` for DE/EN), and `settings/site.json` plus
`settings/navigation.json`. Pages use title, summary, slug and Markdown body;
their slugs become top-level URLs such as `/contact/`. The second locale uses
its prefix, such as `/en/contact/`, and `translationKey` pairs translated pages.
Duplicate slugs/translations and routes reserved by the shell or configured
collections fail the build. The homepage is a fixed CMS file, not a deletable
folder entry. Site name, main/legal navigation and optional skip-link labels
are consumed by the layout, not unused editor forms. Missing settings fail
explicitly. Legal links initially remain empty: the site owner supplies legal
content and navigation.

`headerVariant` selects `standard` (the unchanged default), `centered`,
`hide-on-scroll` or `flyout`; only flyout renders nested navigation. `theme.light`
and `theme.dark` accept hexadecimal values for the existing semantic color tokens:
`surface`, `onSurface`, `surfaceMuted`, `primary`, `onPrimary`, `border`, `muted`,
`danger`, `onDanger`, `accent` and `link`. `theme.fonts.sans` and `.mono` accept
ordered font-family arrays; these select installed fonts, not download them.
Theme configuration generates `src/styles/site.css`, retaining unconfigured
tokens and system/explicit light/dark switching. Colors, fonts and header choice
remain CLI/site configuration, not CMS fields. The owner must check contrast
and provide any custom font assets.

Set `recipes.content.presentation.<content-type-id>.photosLayout: "lightbox"`
to use the shared accessible lightbox for a photo-bearing content type.
The sibling `imageFallback: "first-photo"` requires `photos` plus
`image` with `imageOptional: true`; explicit covers win, otherwise the first photo
supplies cards, detail cover and SEO image. Empty photo lists still render no
cover. Omission preserves the existing plain grid and no-fallback behavior.
These are recipe presentation choices, not fields in the entity composition.
Unknown content IDs or incompatible trait selections fail before target creation.

Page editing without CMS needs core `^1.10.0`; lightbox generation needs core
`^1.15.0`. CMS page editing and nonstandard headers require the forthcoming
`^1.16.0` family APIs. Do not install those new profiles from the registry before
that release is available. Default profiles retain their existing runtime floors.
All options remain create-only: they never rewrite an existing site, deploy,
provision resources or author production content.

Generated runtime minima follow the APIs emitted by the selected recipes:
shell-only uses core `^1.5.0`; single-locale unordered content collections require core
`^1.6.0` (trait schemas); single-locale unordered content plus CMS requires core and CMS
adapters `^1.9.0` (`buildContentCompositionDecapConfig` and its coupled core
APIs). Bilingual DE/EN or ordered content requires core and, when enabled, CMS adapters
`^1.10.0` for the newly emitted APIs. Ordinary
installation must satisfy these ranges without release-age exclusions or other
policy bypasses. The CLI's own dependencies are creation-time dependencies, not
proof that the generated site's runtime ranges are sufficient.

## Content-aware generation

An optional top-level `composition` selects content independently of CMS. The CLI
resolves a deterministic capability graph and runs package-owned recipes; it does
not clone a site, copy a pilot, or read a customer repository.

```json
{
  "target": "./new-site",
  "recipes": {
    "shell": { "siteName": "Example Site", "defaultLocale": "en", "noIndex": true }
  },
  "composition": {
    "contentLocales": ["en"],
    "contentTypes": [{
      "id": "entries",
      "primary": true,
      "labels": { "en": "Entries" },
      "routes": { "en": "/entries/" },
      "traits": ["title", "slug", "summary", "image", "body"],
      "bindings": ["list", "detail", "navigation"]
    }]
  }
}
```

Content generation supports one locale matching `shell.defaultLocale`, or the
opt-in DE/EN pair with a distinct label and route for each locale. It supports
one or more content types, required `title`/`slug`/`body`, optional
`summary`/`image`/`photos`/`order`/`schedule`, and `list`/`detail` plus optional `navigation` bindings. At
most one type can be `primary`; that marker describes its graph role, not a
homepage renderer. Routes use non-reserved lowercase path segments and must not
overlap. Unsupported locale combinations, traits, homepage bindings, and
combining this composition with application auth fail as invalid input, before
target files are created. Existing single-locale and shell-only/auth behavior
remains unchanged.

### Make cover images optional

The `image` trait normally requires a cover on every entry. To allow entries
without one, add `"imageOptional": true` to that content type alongside the
`image` trait. A missing, null, empty string or empty list produces no cover.
Hand-authored content can use an `{ src, alt }` object; the optional CMS field
stores zero or one such object in a list. A present image requires a local Astro
image and non-blank alt text. Lists and details omit missing covers; photos never
become a fallback cover. The generated example uses the CMS-compatible list form.

Content-only sites retain the core `^1.6.0` floor (or the higher floor required
by other options). With CMS, this option requires core and CMS adapters
`^1.14.0`, the first family release containing the updated editor helper.

### Add photos to a content type

Add `"photos"` to a type's traits to render its photos as a static, uncropped
grid after the detail body. Each entry has a `photos` list of `{ src, alt }`
objects; every photo needs a local Astro image and non-blank alt text. Missing,
null or empty lists render no gallery. The CMS editor offers an optional list
with image and alt fields. The generated synthetic example uses the same media
root as other images. Photos do not supply a cover, card image or social image;
select `image` separately for those. The generated editor does not expose
captions or gallery layout options. Photos retain the core `^1.6.0` and CMS
`^1.9.0` runtime floors.

### Order entries

When selected, `order` is optional per entry and accepts finite integers,
including negative and zero values. Missing values sort last; ties sort by slug
in the content locale, then by the collection ID. CMS forms expose an optional,
unbounded integer field. Bilingual or ordered consumers require core `^1.10.0`
and, when selected, CMS adapters `^1.10.0`; those floors assume both features
first ship together in 1.10.0. Other content-only compositions retain `^1.6.0`,
and CMS compositions without either feature retain `^1.9.0`.

### Add dates to a content type

Add `"schedule"` to a type's `traits` to require `startDate` and allow an optional
`endDate`. For example, `"traits": ["title", "slug", "body", "schedule"]`
works with any chosen type ID and routes. Dates are calendar dates in
`YYYY-MM-DD` form; quote dates to validate the original calendar value. Unquoted
YAML dates are also accepted, but the YAML parser may normalize an invalid date
before validation. An empty or null end date means no end; an invalid quoted
date, missing start or end before start fails the build. The generated example
uses synthetic dates.

Lists and details show locale-formatted dates with semantic `<time>` elements
in UTC; labels are German for German locales and English otherwise.
The existing CMS trait fields expose a required start and optional end with
date-only UTC widgets. Schedule dates do not filter or sort content: default slug
ordering and the opt-in `order` trait remain unchanged unless the list explicitly
opts in below. The feature does not
provide event times, time zones, recurrence, upcoming-event filtering or automatic
schedule-based publishing. Publication gating is a separate option below.
Schedule alone uses the existing core `^1.6.0` and CMS `^1.9.0` runtime floors.

### Order a generated list by schedule start

Add `"listOrder": "schedule-start"` to a content type that selects `schedule`.
Its generated list sorts by ascending `startDate` (a calendar day), then by
locale-aware slug and collection ID. This is a list setting, not a filter or
an ordering imposed on other views. Publication and locale filters still apply
before sorting.

If the type also selects `order`, entries with an integer order come first in
ascending numeric order. Equal orders, and entries without an order, sort by
start date before slug and ID. Assigning only some entries an order therefore
moves them ahead of all unordered entries; assign every entry an order for full
manual control. Without `listOrder`, the existing numeric or default slug ordering
is unchanged. This option requires no additional generated runtime dependency.

### Opt in to publication gating

Set `"publish": "missing-date-means-draft"` on an individual content type in
`composition.contentTypes` to hide entries without a publication date. Alternatively,
`"missing-date-means-published"` shows undated entries. Both hide future dates and
show dates at or before evaluation time. Omit `publish` to keep the unfiltered
behavior. This option requires core `^1.11.0` and, with CMS, CMS adapters
`^1.11.0`.

The generated optional `publishDate` accepts dates, date strings, empty strings
and null; invalid dates and other types fail the build. CMS supplies a date-only UTC widget.
The draft policy also hides the undated generated example until a date is added.
Generated lists, detail routes and translation links filter independently for each
content type, using one instant captured when the static build is configured.
Development evaluates the current time on each read. On a static site, schedule a
rebuild after a date is reached; HTML does not update itself. Gating is not access
control. Any additional feeds, search indexes or custom routes must apply the same
rule and build instant themselves. Changing the generated build configuration or
switching to server rendering requires reviewing this behavior.

To opt in to bilingual content, declare both complete locale entries and make
the shell's default match the first locale:

```json
{
  "recipes": {
    "shell": { "siteName": "Example Site", "defaultLocale": "de" }
  },
  "composition": {
    "contentLocales": ["de", "en"],
    "contentTypes": [{
      "id": "entries",
      "primary": true,
      "labels": { "de": "Einträge", "en": "Entries" },
      "routes": { "de": "/beitraege/", "en": "/entries/" },
      "traits": ["title", "slug", "summary", "body"],
      "bindings": ["list", "detail", "navigation", "cms-admin"]
    }]
  }
}
```

The generated collection stores localized entries under
`src/content/<type>/<locale>/`, including required `locale` and
`translationKey` fields. Slugs, title, summary and markdown body belong to each
locale's entry. Each locale gets the exact list/detail routes in the composition,
localized navigation and language switching. Detail hreflang links are emitted
only for matching translation keys; an untranslated entry switches to that
locale's list instead of inventing a detail URL. Canonicals use the actual
locale route, and the opt-in SEO reconciliation validates built canonicals and
reciprocal head links before adding the same alternates to the sitemap. Localized
links and SEO URLs honor Astro's configured `base` path and trailing-slash mode.

Core owns schema, sample-content and page generation. The generated definitions
record the composition and export Astro collections built from the shared trait
schemas. Typed adapters map `summary` to the Card contract's `description`, resolve
`href` from the configured route and slug, and prove capability conformance with
`assertImplements`. Detail pages use the rendered-body contract; image-enabled
sites declare Sharp and supply a local example asset handled by Astro.
The graph reports content roles and presentation bindings separately from files.

After creation, run `pnpm install`, replace the placeholder `site` URL in
`astro.config.mjs` if `shell.siteUrl` was omitted, then run `pnpm typecheck` and `pnpm build`. The generated shell
includes a strict Astro `tsconfig.json`, `@astrojs/check`, shared tokens and
`SeoHead`. The SEO integration owns `robots.txt`; `noIndex: true` emits no sitemap,
disallows crawling and adds noindex metadata to generated pages. This is not
authentication and does not enforce a deployment environment's access policy.
Definitions and pages are generated source: editing the recorded trait list alone
does not regenerate schemas or routes. The CLI still has no modify/update command.

### Add CMS to the same content composition

Add `cms-admin` to the bindings of each editable content type and add these recipe
options alongside `recipes.shell`:

```json
{
  "cms": {
    "backend": {
      "repo": "YOUR_ORG/YOUR_PROJECT/YOUR_REPOSITORY",
      "tenantId": "YOUR_TENANT_ID",
      "appId": "YOUR_PUBLIC_APP_ID",
      "branch": "main"
    },
    "mediaRoots": ["src/assets/images"],
    "uiLocale": "en"
  }
}
```

Do not repeat `composition` inside `recipes.cms`. Core still owns the collection
schemas, routes, example content and the only `astro.config.mjs`. The CMS add-on
reads the recorded composition at build time to generate Decap forms in the
standalone `/admin/` page, using the existing `AdminPage` component. Only content
types with `cms-admin` appear in the editor; no binding means no editor exposure.
CMS without a bound type, or a CMS binding without the add-on, is rejected.

For a bilingual composition, Decap creates separate DE and EN collections under
the matching locale folders. Both sets of entries use the same `translationKey`
field as the Astro collection, and collection labels use the locale-specific
composition labels. The CMS editor's `uiLocale` controls the editor's field
labels independently of content locales.

The first media root owns editor uploads and the generated example image; all
configured roots get explicit source-asset previews. Roots must be distinct and
non-overlapping. Astro's markdown processor handles Decap's `/src/assets/...`
body-image URLs, while public pages retain optimized assets. The shared SEO
integration and `shell.noIndex` policy remain intact; the editor is always
noindex and excluded from the sitemap. These crawler settings are not authentication.

This writes public backend identifiers, never credentials. Configure the Azure
DevOps repository, public Entra application and permissions separately; generation
does not provision, authenticate, deploy or validate a live CMS login. Saves use
the configured branch (default `main`) without enabling an editorial workflow.

The published standalone `cmsMediaRecipe` API remains available with its older
nested composition and full trait support. That recipe owns a complete config and
schema and is not composable with the CLI shell; use the top-level composition
path above for generated content sites.

## Target and validation boundary

Targets must have an existing parent and be nonexistent or empty, including hidden
and ignored content. Linked paths/junctions and unsafe output paths are rejected.
An existing clean Git root/worktree with an empty committed HEAD tree and index
uses a new task branch/worktree; its returned `target` differs from the input, and
the caller HEAD/index/files are preserved. Fresh targets use isolated staging,
exclusive publication and one initial commit. Git identity must already be
available; the CLI never changes Git configuration.

Validation checks exact recipe output sets, JSON/JS syntax, package schemas,
recipe validators, dependency sources and an additions-only allow-listed index.
Dependency values must be registry-compatible version ranges; URL, Git, local-file
and workspace sources are rejected before target writes.

With no flag or `--no-install`, the CLI does not invoke a package manager or make a
network request. It commits a deterministic Phase-1 `pnpm-lock.yaml` placeholder
containing lockfile version/settings and importer specifiers, but no resolved package
snapshots. This is deliberately not represented as a fully resolved lockfile: run
`pnpm install` separately before typechecking or building. Missing offline artifacts
cannot occur with this self-contained placeholder approach, so the reserved exit-4
scenario is unreachable in Phase 1; a future bundled-metadata resolver must fail with
exit 4 before writes when its verified artifact is absent.

With `--install`, the same source validation and committed generation happen first,
then the CLI runs `pnpm install` in the returned target. It passes no registry flag or
hardcoded URL, so pnpm honors the user's ambient `.npmrc`/proxy configuration. The
install may complete/update the placeholder lockfile after the creation commit.
Generated-site type/build/E2E checks remain outside this command. Auth files
are generated as declared; wiring the auth mount and React integration is not
performed by this composer. Graph JSON and Mermaid are returned in diagnostics,
not extra generated files. Retain the returned task worktree until human review.

Decision, Git rollback boundary and deferred roadmap: ADR 0019 in the websites meta-repo
(`docs/decisions/0019-create-only-easy-web-cli.md`). Operator summary with a real
resolved graph diagram: `docs/architecture/create-cli-phase-1.md` there. To undo a
successful run, remove the returned task worktree and delete its branch; the CLI never
resets or rewrites history.

Exit codes: 0 success, 3 invalid config/target/composition, 4 generation/Git/staging
failure. `--json` emits versioned diagnostics on stderr and a result on stdout.
