# Lugas feedback ledger

## Slice 1 · Oracle · 31 December 2026

- The release pin is Lugas main [`7b26fe12cd08f9e7f640761666425ac2afe6af68`](https://github.com/ther12k/lugas/commit/7b26fe12cd08f9e7f640761666425ac2afe6af68), verified at kickoff. Bun `1.5.0` (`9749a871a`) was verified from the side-by-side Oracle path; the PR/CI and browser metadata identify the exact game revision.
- **New Lugas friction found: none.** Frozen Git-SHA install, TypeScript 7.0.2 `bun` export resolution, Vite 6 dev/optimized `lugas_client.js`, Vite production, and the real browser `createClient` catalog read all worked. The browser bundle did not pull in Bun server modules. No Lugas aliases, deep imports, fallback server, or upstream patches are in use.
- `bun test` uses `lugas/testing` to verify scoped navigation, ownership conflicts, HEAD, API Problem Details, immutable pack bytes and client hydration. `bun scripts/check_built_server.ts` repeats the built-process path and SVG render. Both Playwright viewports run on that same file-backed Lugas app.
- Rollup annotation warnings refer to Zod comments, not Lugas. Oracle dev port 3000 was already occupied; the Vite probe used a separate loopback port. Isolate each exact-head build: rebuilding `dist/` in place while it is being served can remove old hashed chunks. Neither is a framework workaround.

For a new framework issue: record Bun and both repository SHAs, expectation, reproduction, impact and severity; link the exact issue and Dot triage in the PR. Bump the exact main SHA and lock together after a fix merges, then rerun the same gates. Binary embedding, sync, ads and transactional rewards were not used by this slice.

## Slice 2 · Oracle · 1 January 2027 WIB

- Same Lugas Git SHA and Bun `1.5.0` (`9749a871a`), resolved from `$HOME/.bun-1.5/bin/bun`. Frozen install, typed discovery, versioned file-backed delivery, and real client hydration cover six registered Studio exports. `check_built_server.ts` now reads each pack over Lugas HTTP before the detailed SVG smoke check.
- **No new Lugas friction or upstream issue.** Gradients/ink, the schema-1 Treehouse re-export, text reflow, Jakarta rotation, and local activity retry are app or artwork-pipeline work. The Oracle Image API gateway returned 502 independently of Lugas. Daily and progression add no server state, writable routes, tracking endpoints or package overrides.

## Sunburst review · Oracle · 1 January 2027 WIB

- Same Lugas and Bun pins. The separate review build serves the same HTTP contract and keeps rejected drafts and every held asset absent from the default build. No Lugas friction or upstream issue surfaced.
- Studio dogfood: [#2 static SVG fill rule](https://github.com/ther12k/arwork-studio/issues/2), [#3 spline partition rejection](https://github.com/ther12k/arwork-studio/issues/3). Review uses the game renderer's correct fill rule and a Studio pixel-edge fallback for the rejected treehouse. The Studio companion draft remains unmerged.
