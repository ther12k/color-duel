# Color Duel

A web-first SVG coloring game. Color the Studio collection at your own pace in Solo, choose your own colors in Studio, or race a local bot in Arena. No account, ad SDK, online opponent, or Studio service is needed.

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

Open the Gallery card, choose **Start Solo**, select a number and activate a matching shape by tap, click, Enter, or Space. Reload and use **Resume Solo**, or reopen completed art in **Album**. Solo and Studio each keep a current draft and a finished copy on this device. **Play Again** and **New** start empty, and the next fill saves the new draft in place of any previous draft. Finishing a new draft doesn't replace an existing finished copy unless you choose **Replace finished**. Arena duels always start empty and save only your fills separately from the Album. If the result says your progress was not saved, choose **Retry save** before leaving.

**Daily** rotates the catalog's short pictures (up to 60 regions) by calendar date in `Asia/Jakarta`. The schedule is shared by devices running the same catalog revision and uses the device clock, not a server. Daily resumes on the same date and artwork version, separate from the Album. Completing by midnight earns that day in the streak; finishing an older board still counts as a picture, not a Daily streak day. Daily offers no prizes.

After you finish a picture, start or resume the suggested next artwork in Solo. The Daily page shows local progress: fully player-painted completions, different artworks completed, and second starts (the first successfully loaded fresh start of a different Solo/Studio/Daily artwork after a completion). Idle duels, partial boards, reopened finished pictures and resumed drafts don't count as second starts. Device-only active dates are recorded on successful new or resumed Solo/Studio/Daily launches so D1/D7 returns can be evaluated relative to the first recorded date; there is no off-device collection or inferred retention rate. **Retry activity save** retries local event writes separately from paint saves. Clearing site data clears both; blocked writes cannot survive closing the page.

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

## Review generated artwork locally

```sh
bun run build:art-review
bun run start:art-review
```

Use only on loopback. This build adds eleven Sunburst drafts to Gallery, Solo, Studio and Smart Duel, including six Hard pictures with 250–400 regions each. Only the two review pictures with at most 60 regions rotate in Daily; the Hard packs are not eligible for the short rotation. The review build uses `dist-art-review/`, never the default `dist/`. To capture desktop and touch review screenshots, stop the server and run `bun run test:e2e:art-review --workers=2`. See the [Sunburst provenance and hold](docs/artwork-provenance.md#sunburst-review-candidate) before distributing anything.

## Boundaries

- `server/`: Lugas owns the typed catalog, versioned assets and scoped SPA navigation. The build is file-backed (`dist/` alongside `dist-server/`), not a single executable.
- `contracts/`: the portable catalog/pack contract, independent of React or Studio. See [pack/API v1](contracts/README.md) and [OpenAPI](contracts/openapi.yaml).
- `src/game/`: explicit clock/seed round rules. There is no currency or reward route; future reward grants must be validated and settled on the server. The ads interface is off by default.
- [Artwork rights and release hold](docs/artwork-provenance.md) · [Lugas feedback](lugas-feedback-ledger.md).

**Out of scope:** public release/deploy, ads, stores, APK/Android, online opponents, ranks/rewards and accounts. Human visual approval and rights review remain release gates.
