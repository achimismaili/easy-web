# AGENTS.md — easy-web

> **For AI agents working in this repo.**
> Baseline `@easy-web/*` package monorepo. Publishes the shared library every site instance consumes.

## Project identity

- **Purpose**: Shared package family for the ismaili.de web ecosystem - one base package (`@easy-web/core`: theme tokens, i18n, SEO, components and content contracts) plus add-ons for CMS, Static Web Apps, MSAL auth and brand assets, and a create-only CLI.
- **Type**: pnpm + Turborepo monorepo. Node is pinned via Volta and pnpm via `packageManager`, both in the root `package.json` — read the values there rather than from this file.
- **Publishes to**: npm public registry. Packages namespaced `@easy-web/*`.
- **Consumed by**: every instance repo (`dev.ismaili.de`, `harleyrentflorida.de`, future sites).

## Upgradeability-first acceptance criteria

**Upgradeability is the first priority, before completeness of generated output
or resemblance to a migrated site.** The CLI establishes maintainable architecture,
not a finished website. Developers still own content, customization, integration
configuration, dependency updates and deployment.

- Within a supported stable major, preserve public imports, component contracts,
  supported content and documented behavior in minor/patch releases. New
  requirements, removed paths or changed field semantics are breaking changes;
  major changes need explicit migration guidance. State pre-1.0 policies separately.
- Keep reusable behavior package-owned. Generate thin site configuration,
  composition and typed mappings, not copies of shared algorithms that cannot
  receive fixes through dependency updates. Create-only semantics do not excuse
  requiring regeneration for ordinary upgrades.
- Reuse and explicitly extend core entity/capability contracts across storage,
  schemas, CMS and UI controls. Keep typed property semantics consistent for
  sorting, filtering and grouping; restricted CLI profiles must not limit the
  framework. Do not silently discard extension fields or introduce a competing
  model tailored to one site.
- For the editable-site profile, core/site schemas remain authoritative at build
  time and CMS-independent. Editor checks are a documented supported subset:
  custom refinements may allow a save that later fails the build. Keep editor
  metadata adapter-owned, document explicit custom configuration warnings, and
  never disable core validation or inspect Zod internals to imply equivalence.
- Keep non-core integrations explicitly selectable and removable after creation.
  Removing one may remove its own wiring, but must not require rewriting unrelated
  core contracts. Allow third-party implementations through public interfaces.
- Apply the same contract, design-pattern and upgrade standards to shared/premium
  components. Prefer a local component for a narrow exception. Dataverse,
  SharePoint and exchange-format mappings are concrete adapter work, not a promise
  of universal compatibility or a reason for speculative core abstractions.
- Before accepting any feature (including Party200 migration work), assess
  upgradeability, extension boundaries, add/remove behavior and benefit versus
  complexity/technical debt. Verify changed compatibility boundaries with an
  unchanged older consumer upgraded through dependencies; fresh generation alone
  is not upgrade evidence. Simplify, defer or keep local anything that fails.
- A justified artifact-specific upgrade exception must name its supported boundary,
  rationale and exact manual action in both the how-to and upgrade documentation.
  Do not treat exceptions as permission to weaken ordinary compatible upgrades or
  copy reusable algorithms into sites without a maintainable ownership boundary.

These are required standards, not evidence that every existing profile meets them.
See [Upgradeability-first standards](apps/docs/src/content/docs/architecture/index.mdx#upgradeability-first-standards)
for responsibilities and the review gate. Ecosystem-wide ADRs remain in `websites/`.

## Ecosystem context

This repo is **one of several siblings** in the ismaili.de web ecosystem. All repos live under `E:\code\it-ci\` in this workspace:

| Repo | Role |
| :--- | :--- |
| `websites/` | Meta-repo with architecture docs, ADRs, pipeline templates — **canonical source of truth** for ecosystem decisions. See its `AGENTS.md` for the full ecosystem map. |
| `easy-web/` | **This repo.** Baseline package monorepo. Changes here propagate to every instance via npm dependency bump. |
| `dev.ismaili.de/` | Pilot instance — first real consumer. New `easy-web` features land here first for validation before customer rollout. |
| `harleyrentflorida.de/` | Customer instance — Harley-Davidson rental site, deployed to a decoupled customer Azure tenant. |
| `WebSites-archive/` | Read-only legacy archive. Do not modify. |

**Why this repo matters**: per the ecosystem's Core Value Proposition (see [`websites/AGENTS.md`](../websites/AGENTS.md)), a fix or feature added here benefits **every instance simultaneously**. A copy-pasted fix in one instance helps no one else. This makes `easy-web` the highest-leverage repo in the ecosystem.

## Critical implementation constraints (read before touching auth components)

> **All auth-dependent React components on a given page must live inside a single React island (`<AuthProvider client:only="react" config={...}>` or a per-instance `<AuthShell>` wrapper). React Context does not cross Astro island boundaries.**

This constraint lives inside this repo's own `packages/auth/src/components/AuthProvider.tsx` source as a docstring, and is codified ecosystem-wide in [ADR 0010 — React Auth Components Within a Single Astro Island](../websites/docs/decisions/0010-react-auth-single-island.md). Two sibling `client:*` directives = two independent React roots = two `MsalProvider` instances = two `PublicClientApplication` instances = corrupted `sessionStorage` token cache.

When changing anything in `packages/auth/`:
- **Preserve the `useRef` singleton** in `AuthProvider.tsx` — it guarantees one `PublicClientApplication` per React root. Note: this guards against accidental double-mount *within one root*, not against two roots on the same page. The island-boundary rule (ADR 0010) still applies.
- **Do not export a default `<AuthProvider>` that auto-mounts** — instances must explicitly choose the island boundary.
- **Document any new auth- or Graph-consuming component** (`useAuth`, `useMsal`, `useGraphClient`, etc.) with the same constraint warning the existing components carry.
- **The barrel `src/index.ts` exports all public APIs** — `AuthProvider`, `LoginButton`, `ProtectedContent`, `UserAvatar`, `useAuth`, `useGraphClient`, `useSharePointList`, `useSharePointFiles`, the Graph utilities, and the SharePoint UI components (`SharePointGallery`, `SharePointFileList`, `SharePointListView`). Do not silently change consumer import paths in already-published versions without a semver-major bump.
- **The dual-island bug ADR 0010 describes was hit and fixed in the pilot on 2026-06-10** (`dev.ismaili.de` commit `5af3390`, "auth-demo uses single island"). The package's `useRef` singleton was not enough — the integrator had mounted `<AuthShell>` in `Base.astro` *and* a second `<AuthProvider>`-bearing island on the same page. If you ship a higher-level convenience wrapper here that absorbs Pattern 2's per-instance shell, make sure it does not encourage page-level mounts on layouts that already provide one.

## Workspace layout

### Base vs add-ons

Since ADR 0018 the family has one **base** package and optional **add-ons**:

- **Base:** `@easy-web/core`. One install gives a working site: theme tokens, i18n, SEO, the markdown plugin, all 31 Astro components, and the content contracts (`Item`, `Page`, `Article`, `Event`, `Organization`, `Person`, `Product`, the capabilities `HasImage` / `HasPhotos` / `HasBody` / `Linkable`, and `assertImplements`). New shared components, tokens and i18n helpers go here.
- **Add-ons:** `@easy-web/cms-adapters` (Decap plus the typed field builders that generate forms and schemas), `@easy-web/swa`, `@easy-web/auth`, `@easy-web/brand`.
- **Deprecated compatibility packages:** `@easy-web/theme-core`, `@easy-web/i18n`, `@easy-web/content-blocks`, `@easy-web/seo`, `@easy-web/markdown`. They hold no implementation any more, only `@deprecated` re-exports of core subpaths. Never add code to them. They stay for all of 1.x and are removed in 2.0, once every site (darts included) has migrated.

**Core status:** `@easy-web/core` is published on npm and released through the normal OIDC flow like the rest of the family. *Bootstrapping a brand-new package* below still applies to any future new package.

| Path | Purpose |
| :--- | :--- |
| `packages/core/` | `@easy-web/core` - **base package**. Subpaths `./contracts` (also the root export), `./theme`, `./i18n`, `./seo`, `./markdown`, `./components/*`, `./schemas/*`, `./styles/tokens.css`, `./styles/fonts.css`. Component prop types live in `src/contracts/props.ts`, UI labels (German and English) in `src/components/labels.ts` |
| `packages/seo/` | `@easy-web/seo` - **deprecated compatibility package**. Re-exports `@easy-web/core/seo` (the `easyWebSeo()` integration) and `@easy-web/core/components/SeoHead`. See [ADR 0012](../websites/docs/decisions/0012-shared-seo-primitives-in-easy-web.md) for the SEO model itself, which now lives in core. |
| `packages/theme-core/` | `@easy-web/theme-core` - **deprecated compatibility package**. Re-exports `@easy-web/core/theme`; its `tokens.css` / `fonts.css` import the core stylesheets |
| `packages/i18n/` | `@easy-web/i18n` - **deprecated compatibility package**. Re-exports `@easy-web/core/i18n` |
| `packages/easy-web-content-blocks/` | `@easy-web/content-blocks` - **deprecated compatibility package**. Its 28 components and the `galleries` / `notFound` schemas are re-exports of `@easy-web/core/components/*` and `@easy-web/core/schemas/*` |
| `packages/auth/` | `@easy-web/auth` — **add-on**. MSAL.js auth + Microsoft Graph + SharePoint integration. Auth: `<AuthProvider>`, `useAuth`, `<LoginButton>`, `<ProtectedContent>`, `<UserAvatar>`. SharePoint: `useGraphClient`, `useSharePointList`, `useSharePointFiles`, `<SharePointGallery>`, `<SharePointFileList>`, `<SharePointListView>`, plus low-level Graph helpers (`createGraphClient`, `getSite`, `getListItems`, `getDocumentLibraryFiles`, `getFileContent`, `getImageThumbnails`). |
| `packages/easy-web-brand/` | `@easy-web/brand` — **add-on**. brand asset generation (favicons, icons) plus the `easy-web-brand` CLI |
| `packages/easy-web-markdown/` | `@easy-web/markdown` - **deprecated compatibility package**. Re-exports the remark plugin from `@easy-web/core/markdown` |
| `packages/easy-web-swa/` | `@easy-web/swa` — **add-on**. AstroIntegration merging a sentinel-marked `staticwebapp.config.json` slice for shared 404 handling on Azure Static Web Apps |
| `packages/easy-web-cms-adapters/` | `@easy-web/cms-adapters` - **add-on**. Decap CMS integration per ADR 0006: typed content definitions (`field`, `fieldSets`, `defineContentType`, `defineSingleton`), generators (`toAstroSchema`, `buildDecapConfig`, `InferData`), the `AdminPage` component (takes a generated `config`). The older `generateDecapConfig*` and frontmatter types are superseded |
| `packages/easy-web-cli/` | Independent `@easy-web/cli`; `src/create/` owns config input, recipe composition and Git-backed staging. `create --config` generates new empty targets offline with a placeholder lockfile; `--install` explicitly runs pnpm through ambient registry configuration. No cloud operations. |
| `apps/showcase/` | Live component gallery on the contract-based components; reference consumer of core |
| `apps/docs/` | Starlight documentation site (core reference, content-types guide, migration guide) |
| `apps/contract-fixture/` | Test site for the per-site conformance gate: definitions plus `assertImplements`, must fail on broken contracts |
| `apps/compat-fixture/` | Test site proving the deprecated compatibility packages still build unchanged |
| `examples/` | Reference instances consuming the packages locally for development (empty placeholder) |
| `scripts/` | Workspace-level tooling (release, validation) |
| `docs/` | Repo-local notes; canonical docs live in `websites/docs/` |

Package versions are deliberately not listed here. All `@easy-web/*` packages
except `@easy-web/cli` form a fixed version group released together. The CLI has
its own version line. A fixed-family package manifest records the repository
version; the npm badge in `README.md` reports a registry version, not proof of a
complete family publish. See [the contributing guide](CONTRIBUTING.md#package-versions-dependencies-and-releases)
for exact membership and publication verification. A hand-maintained version column in this file drifted
for several releases before it was removed.

Core SEO's opt-in public build-information implementation lives in
`packages/core/src/seo/build-info.ts` (artifact resolution),
`build-info-manifest.ts` (closed contract/serializer), and
`routes/version.astro` plus `routes/version-json.ts` (prerendered outputs).
The contract fixture's `scripts/assert-build-info.mjs` checks the real HTML/JSON
artifacts and crawl exclusions. Never add environment or infrastructure metadata
to this public contract; crawler directives are not authorization.

## Pilot-first workflow

Every change to a real package follows the same path:

1. Implement / fix in this repo (the package).
2. Validate by consuming the change in [`dev.ismaili.de`](../dev.ismaili.de/) (the pilot — battle-tests new packages first).
3. Publish via the existing release flow (Changesets + GitHub Actions, gated on merged changesets).
4. Once validated, customer instances ([`harleyrentflorida.de`](../harleyrentflorida.de/)) pick up the new version via Renovate-driven dependency bump PRs (future) or manual bump (current).

**Do not skip the pilot.** The pilot exists to catch integration issues before customer sites are touched. Always test against `dev.ismaili.de` before publishing.

## Publishing packages

> **Agents: never run `pnpm publish` directly.** Publishing is automated via GitHub Actions and Changesets. Use the changeset workflow instead.

### How the release workflow works

GitHub Actions workflows handle the full release pipeline:
1. **CI** (`.github/workflows/ci.yml`) — runs on every push to `main`: lint, typecheck, test, build.
2. **Release** (`.github/workflows/release.yml`) — Changesets action opens/updates the "Version Packages" PR on `main`, and publishes to npm when that PR is merged. Uses **npm Trusted Publishing via OIDC** — the workflow passes no `NPM_TOKEN` into the publish step. See *npm Trusted Publisher configuration*, *Release-workflow configuration invariants*, and *Required GitHub repo permissions* below.

> **Correction (2026-08-29).** Until the `@easy-web/*` scope rename, this document claimed "no `NPM_TOKEN` secret is set or read". **Both halves were false.** An `NPM_TOKEN` repo secret does exist — `gh secret list --repo achimismaili/easy-web` reports it, last updated `2026-08-05` — and `release.yml` passed it into the `changesets/action@v1` step's `env:` block. Since that action checks `process.env.NPM_TOKEN` *first* and, when it is set, writes an authenticated `.npmrc` and takes the token path, it never reached its OIDC branch. **Every release published up to that point therefore very likely used the classic token, not Trusted Publishing, despite this document asserting otherwise.** The `env:` reference has been removed so OIDC can actually engage. Deleting the repo secret itself is tracked separately; until that happens, the secret still exists and must not be re-referenced from any workflow.

### npm Trusted Publisher configuration

**Every `@easy-web/*` package already has a Trusted Publisher registered on npm** pointing at this repo's release workflow. This is a one-time, already-done setup. Do not re-register, and do not fall back to `NPM_TOKEN` / `NODE_AUTH_TOKEN` — neither is passed to the release job. `NODE_AUTH_TOKEN` has never been set; an `NPM_TOKEN` repo secret does still exist (predates the move to OIDC) but is no longer referenced by any workflow and is slated for deletion — see the *Correction (2026-08-29)* note above.

TP registration parameters (identical for every package):

| Field | Value |
| :-- | :-- |
| Publisher | GitHub Actions |
| Owner / repository | `achimismaili/easy-web` |
| Workflow filename | `release.yml` |
| Environment | *(none — the release job does not declare an `environment:`)* |

### Release-workflow configuration invariants (four traps that silently break OIDC publishing)

Traps (1)–(3) all surface as the *same* E404. Trap (4) produces no error at all — it is the most dangerous of the four.

The OIDC-authenticated publish path is fragile. On 2026-07-02 we spent hours re-diagnosing three compounding causes of the same symptom: `E404 Not Found - PUT https://registry.npmjs.org/@achimismaili%2f<package>` at the `pnpm changeset publish` step, while Sigstore correctly signed a provenance envelope for the correct workflow identity. If a future agent sees that error, **check these first, in order, before assuming the Trusted Publisher is wrong** — and check (4) even when there is no error to explain:

1. **`actions/setup-node` must NOT have `registry-url:`.** When set, setup-node writes `.npmrc` with `_authToken=${NODE_AUTH_TOKEN}`. Since `NODE_AUTH_TOKEN` is intentionally unset for OIDC, the placeholder expands to empty string — but npm CLI treats "any auth in `.npmrc`" as "auth is configured" and skips the OIDC exchange entirely. The publish PUT then goes out unauthenticated → 404. There is a warning comment in `release.yml` at the setup-node step; do not delete it, and do not add `registry-url:` back.
2. **System npm CLI must be ≥ 11.5.1.** The OIDC token-exchange endpoint (`/-/npm/v1/oidc/token/exchange/package/{url-encoded-pkg-name}`) was introduced in npm CLI 11.5.1 in July 2025. Node 22 LTS still ships with npm 10.x, which doesn't know about the endpoint. `pnpm publish` delegates to system `npm publish` under the hood, so this affects pnpm 10 too. The workflow includes an explicit `npm install -g npm@latest` step before `pnpm install` for this reason. Do not remove it.
3. **Provenance opt-in belongs in `publishConfig.provenance: true` per package.json, NOT as `NPM_CONFIG_PROVENANCE: true` env var on the changesets step.** The env-var form invokes an older code path that signs the Sigstore envelope out-of-band (visible in the transparency log) but does not force the OIDC-authenticated publish path. When we set it as an env var, provenance succeeded while auth silently failed. Set `publishConfig.provenance: true` in each package that opts in; leave the env var out. **All 11 packages now set it** — keep it that way when adding a package.
4. **`NPM_TOKEN` must NOT appear in the changesets step's `env:` block.** Unlike (1)–(3), this trap emits **no error**: `changesets/action@v1` checks `process.env.NPM_TOKEN` before anything else and, when it is set, writes an authenticated `.npmrc` and publishes with the classic token — never reaching its OIDC branch. The release goes green, packages appear on npm, and Trusted Publishing is silently bypassed. Removed on 2026-08-29; there is a warning comment at that `env:` block, do not delete it and do not re-add the variable.

Empirical anchors:
- `@easy-web/content-blocks@0.6.1` is the first easy-web package published via this workflow with a Sigstore attestation attached (`dist.attestations` populated on the registry). Every prior version across all seven packages was manually published with a classic token — those tarballs have `attestations = null`. If you ever see `attested: false` on a newly-published version, the release ran outside this workflow.
- **Caveat added 2026-08-29:** an attached attestation proves the *signing* identity, not the *authentication* path. Because trap (4) was live for every workflow release to date, those publishes were almost certainly authenticated with the classic `NPM_TOKEN` while still producing a valid provenance envelope — exactly the split-brain failure mode described in trap (3). Treat "has attestation" as necessary but **not** sufficient evidence that Trusted Publishing was used.

If a publish attempt still fails after checking (1)–(4), then investigate npm-side transient errors, TP-registration drift, or version regressions in `changesets/action@v1`. Only after those are ruled out should re-registration of the Trusted Publisher be considered.

### Required GitHub repo permissions

- **Settings → Actions → General → Workflow permissions → "Allow GitHub Actions to create and approve pull requests"** must be enabled so `changesets/action@v1` can open the "Version Packages" PR after force-pushing the `changeset-release/main` branch. If this is disabled, the branch is still produced correctly on every push to `main`, but the PR must be opened manually: `gh pr create --repo achimismaili/easy-web --base main --head changeset-release/main --title "chore: version packages"`. The workflow's own `permissions:` block declares `contents: write`, `pull-requests: write`, and `id-token: write`, which is necessary but not sufficient on its own — the repo-level setting is a second gate.

### Bootstrapping a brand-new package (first-time publish)

The OIDC Trusted Publisher workflow handles all subsequent publishes automatically. But the **very first publish** of a new package requires a one-time manual bootstrap because the package namespace does not yet exist on the npm registry, and OIDC Trusted Publishing cannot create a package that has never been published before.

Bootstrap procedure (done once per new package):

1. Navigate to the package directory: `cd packages/<new-package-name>`
2. Build the package: `pnpm run build`
3. Authenticate with npm via the web device flow — this opens a browser URL you visit to complete login (Windows Hello / passkey supported):
   ```pwsh
   npm login --auth-type=web
   # Prints: "Login at: https://www.npmjs.com/login?next=/login/cli/<id>"
   # Press ENTER → browser opens → authenticate → terminal shows "Logged in"
   ```
4. Publish the bootstrap version with `--no-provenance` (provenance requires CI; subsequent versions via GHA will have it):
   ```pwsh
    npm publish --access public --no-provenance
    # Prints: "Authenticate your account at: https://www.npmjs.com/auth/cli/<id>"
    # Press ENTER → browser opens → authenticate with Windows Hello → "+ @easy-web/<pkg>@<version>"
   ```
5. Register the Trusted Publisher on npmjs.com for the new package (one-time, same parameters as all other packages — see *npm Trusted Publisher configuration* above).
6. All future releases happen automatically via the Changesets workflow — no manual steps needed.

> **Why `--no-provenance` for the bootstrap?** Provenance attestation requires the OIDC token exchange that only the GitHub Actions environment provides. The bootstrap publish skips it. The Trusted Publisher configuration enables OIDC for all subsequent releases, which will have full provenance attestation.

### Publishing via Changesets

**Workflow**:
1. Make your changes to packages.
2. Run `pnpm changeset` to create a changeset file describing the change (version bump + changelog entry).
3. Commit the changeset file.
4. Push to `main`.
5. Changesets action creates a "Version Packages" PR that bumps versions and updates CHANGELOGs.
6. Merge the PR.
7. GitHub Actions publishes all changed packages to npm automatically.

### Version bump checklist (for agents)
1. Make your code changes in `packages/<name>/src/`.
2. Run `pnpm changeset` and follow the prompts (select packages, choose semver bump type, write changelog entry).
3. Commit the generated `.changeset/*.md` file.
4. Push to `main`.
5. **Do not** manually edit `package.json` versions — Changesets handles that.
6. **Do not** run `pnpm publish`, set `NPM_TOKEN`, or set `NODE_AUTH_TOKEN` — GitHub Actions publishes via the already-configured npm Trusted Publishers (see *npm Trusted Publisher configuration* above).
7. **Do not** re-add `registry-url:` to `actions/setup-node`, `NPM_CONFIG_PROVENANCE:` to the changesets step env, or `NPM_TOKEN:` to that same env block — see *Release-workflow configuration invariants* above.

### Publishing coordinates
- Registry: npm public registry (`https://registry.npmjs.org/`)
- All packages are namespaced `@easy-web/*`
- pnpm is pinned in three places that must agree: `packageManager` in every workspace `package.json`, and the `version:` input of the pnpm setup step in **both** workflows. Bumping pnpm means updating all of them in the same commit — the action rejects a mismatch with `ERR_PNPM_BAD_PM_VERSION`. The current value lives in those files; it is deliberately not repeated here.

## What to change here

✅ **In scope**:
- New shared components that more than one instance would benefit from.
- Bug fixes to existing `@easy-web/*` packages.
- Theme-token additions, new locales, new content blocks, new auth components.
- New packages, when a clear cross-instance need exists.
- Tests, types, lint configuration, build pipeline.

## What NOT to change here

❌ **Out of scope**:
- Site-specific content, branding, or copy — that belongs in the instance repo.
- One-off components used by exactly one instance — keep those local to the instance unless they generalize.
- Pipeline templates shared across all sites — those live in `websites/pipelines/` per ADR 0004.
- Architecture decisions, ADRs, ecosystem-wide policy — those live in `websites/docs/decisions/`.

## Standard commands

```pwsh
pnpm install                       # bootstrap workspace
pnpm lint                          # turbo run lint across all packages
pnpm typecheck                     # turbo run typecheck across all packages
pnpm test                          # turbo run test --passWithNoTests across all packages
pnpm build                         # turbo run build across all packages
pnpm --filter @easy-web/auth test    # target a single package
pnpm changeset                     # create a changeset for release
```

## Related docs

* [`docs/architecture.md`](docs/architecture.md) - package graph, propagation path, release flow and the single-source SEO model, as Mermaid diagrams.

- `README.md` — human-readable project overview, including the package inventory at their published versions.
- [`websites/AGENTS.md`](../websites/AGENTS.md) — full ecosystem map and decision tree for AI agents.
- [`websites/docs/repos/easy-web.md`](../websites/docs/repos/easy-web.md) — canonical role description (may lag behind reality; verify against this repo's actual contents).
- [`websites/docs/decisions/`](../websites/docs/decisions/) — full ADR set. ADRs especially relevant to this repo:
  - [0002 — Astro as Baseline Framework](../websites/docs/decisions/0002-astro-as-baseline-framework.md)
  - [0003 — Core Packages and Thin Scaffold CLI](../websites/docs/decisions/0003-core-packages-plus-thin-scaffold.md)
  - [0006 — CMS-Agnostic Adapter Pattern](../websites/docs/decisions/0006-cms-agnostic-adapter-pattern.md)
  - [0010 — React Auth Components Within a Single Astro Island](../websites/docs/decisions/0010-react-auth-single-island.md)
