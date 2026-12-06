---
"@easy-web/core": minor
"@easy-web/cms-adapters": minor
"@easy-web/cli": minor
---

Add opt-in editable homepage, top-level Markdown pages and consumed site/navigation
settings to the create-only CLI. Keep reusable schemas/navigation/routing behavior
in core and generate thin explicitly extensible site wiring. Compile the supported
Decap editor subset from authoritative core/site schemas plus separate adapter
metadata; retain custom validation at build time and document the explicit editor
escape hatch and manual adoption path. Reuse typed Decap field builders, support
standalone shells and composed DE/EN sites, retain Astro base paths, and reject
duplicate/reserved routes and missing settings. Existing omitted-option behavior
is preserved; content authoring and deployment remain owner-controlled.
