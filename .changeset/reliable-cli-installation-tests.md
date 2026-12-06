---
"@easy-web/cli": patch
---

Run the fixed Windows pnpm installation command through cmd.exe without Node's
deprecated shell-with-arguments mode, preserving structured CLI error output.
Serialize the subprocess-heavy CLI integration test files to avoid competing
Astro builds and repeated Windows target-safety checks.
