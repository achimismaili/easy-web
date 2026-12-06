---
"@easy-web/core": minor
"@easy-web/cli": minor
---

Allow optional `recipes.shell.siteUrl` configuration during site creation.
Validate absolute HTTP(S) URLs without credentials, query parameters or fragments
and emit the supplied value into Astro configuration. Omitted values retain the
existing placeholder, and invalid values fail before target creation.
