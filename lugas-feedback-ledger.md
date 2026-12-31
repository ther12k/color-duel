# Lugas feedback ledger

## Slice 1 · Oracle · 31 December 2026

- The release pin is Lugas main [`7b26fe12cd08f9e7f640761666425ac2afe6af68`](https://github.com/ther12k/lugas/commit/7b26fe12cd08f9e7f640761666425ac2afe6af68), verified at kickoff. Bun `1.5.0` (`9749a871a`) was verified from the side-by-side Oracle path; the PR/CI and browser metadata identify the exact game revision.
- **New Lugas friction found: none.** Frozen Git-SHA install, TypeScript 7.0.2 `bun` export resolution, Vite 6 dev/optimized `lugas_client.js`, Vite production, and the real browser `createClient` catalog read all worked. The browser bundle did not pull in Bun server modules. No Lugas aliases, deep imports, fallback server, or upstream patches are in use.
- `bun test` uses `lugas/testing` to verify scoped navigation, ownership conflicts, HEAD, API Problem Details, immutable pack bytes and client hydration. `bun scripts/check_built_server.ts` repeats the built-process path and SVG render. Both Playwright viewports run on that same file-backed Lugas app.
- Rollup annotation warnings refer to Zod comments, not Lugas. Oracle dev port 3000 was already occupied; the Vite probe used a separate loopback port. Isolate each exact-head build: rebuilding `dist/` in place while it is being served can remove old hashed chunks. Neither is a framework workaround.

For a new framework issue: record Bun and both repository SHAs, expectation, reproduction, impact and severity; link the exact issue and Dot triage in the PR. Bump the exact main SHA and lock together after a fix merges, then rerun the same gates. Binary embedding, sync, ads and transactional rewards were not used by this slice.
