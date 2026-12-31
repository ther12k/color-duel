# Color Duel

A web-first SVG coloring game. Color the starter artwork at your own pace in Solo, choose your own colors in Studio, or race a local bot in Arena. No account, ad SDK, online opponent, or Studio service is needed.

## Play locally

Use Bun **1.5.0** and Node 22 for the web tooling. On Oracle, prepend the side-by-side Bun directory; do not switch the global version.

```sh
export PATH="$HOME/.bun-1.5/bin:$PATH"  # Oracle only
test "$(bun --version)" = 1.5.0 || exit 1
bun install --frozen-lockfile
bun run build
bun run start
```

Open `http://127.0.0.1:4173`. Run `bun run dev:api` and `bun run dev` in separate terminals for Vite live reload at `http://127.0.0.1:3000`. The dev `/api` and `/artworks` routes still use Lugas.

Open the Gallery card, choose **Start Solo**, select a number and activate a matching shape by tap, click, Enter, or Space. Reload and use **Resume Solo**, or reopen completed art in **Album**. Solo and Studio each keep a current draft and a finished copy on this device. **Play Again** and **New** start empty, and the next fill saves the new draft in place of any previous draft. Finishing a new draft doesn't replace an existing finished copy unless you choose **Replace finished**. Arena duels always start empty and save only your fills separately from the Album. If the result says your progress was not saved, choose **Retry save** before leaving. Daily is a practice signpost until a schedule exists.

## Verify

```sh
bun run validate:artwork
bun test
bun run lint
bun run build
bun scripts/check_catalog_resilience.ts
bun scripts/check_built_server.ts
bunx --no-install playwright install chromium
bun run test:e2e --workers=2
```

Playwright starts the built Lugas app on loopback (port 4173 must be free) and writes desktop and touch screenshots, a report, and run metadata. The CI artifact is keyed to the tested commit. Studio's separate QA suite stages its own archived packs against an exact game commit; it is not required to run or install this checkout.

## Boundaries

- `server/`: Lugas owns the typed catalog, versioned assets and scoped SPA navigation. The build is file-backed (`dist/` alongside `dist-server/`), not a single executable.
- `contracts/`: the portable catalog/pack contract, independent of React or Studio. See [pack/API v1](contracts/README.md) and [OpenAPI](contracts/openapi.yaml).
- `src/game/`: explicit clock/seed round rules. There is no currency or reward route; future reward grants must be validated and settled on the server. The ads interface is off by default.
- [Artwork rights and release hold](docs/artwork-provenance.md) · [Lugas feedback](lugas-feedback-ledger.md).

**Out of scope:** public release/deploy, ads, stores, APK/Android, online opponents, ranks/rewards and accounts. Slice 2 should prove the return loop with more reviewed art, a stable challenge schedule and an optional save-return reminder; measure first region, completion and voluntary returns before considering ads.
