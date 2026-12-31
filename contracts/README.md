# Pack and HTTP v1

`GET /api/v1/catalog` is the sole discovery endpoint. It returns a schema version, a revision string, and one row per immutable artwork identity (`id`, `version`). It revalidates; artwork URLs and hashed frontend assets are immutable. A native client can use this endpoint and fetch the listed bytes without JavaScript, accounts or a Studio server. Use HTTPS outside loopback. The catalog contains no saves or writable operations. Unknown API/asset paths return RFC 9457 Problem Details with `code: NOT_FOUND` even for HTML accept headers.

## Lean geometry

The supported wire format is `color-duel-detailed-vector-1`: manifest schema 1, geometry and paint schema 2, lean runtime export. Each versioned folder contains `artwork.json`, `regions.json`, `paint.json`, `palette.json`, and a generated `card-lineart.svg`. The [shipping example](../public/artworks/qa-composition/0.1.5) and [`pack.ts`](pack.ts) are executable fixtures and validator respectively.

- Identity, viewBox, counts and palette/edge references agree across files. Never publish changed bytes at a reused identity. Validate before switching the catalog, retaining the old version for rollback.
- Region geometry preserves absolute SVG `M/L/C/Q/Z`, ordered paths, bounding boxes, authored anchors, and `evenodd`/`nonzero` semantics for both paint and hit testing. A palette ID references a swatch; its `number` is the displayed selector, not its ID or list position.
- Draw source paint in stack order, then region masks, then source ink/edge/labels. A correct fill clears that region's mask only. Subdivision boundaries are dotted; a finished view uses actual paint. The sample qualifies solid stacked paint, source strokes, mixed fill rules and both edge classes. Studio QA may mount other effects on loopback; this is not permission or full visual qualification to ship those packs.
- Display difficulty follows catalog override, manifest string or `difficulty.rating`, then `difficultyLabel`, then `medium`. Store the authored tier separately; `master` displays as Hard. Unknown additive properties may be ignored except on appearance instructions where unsupported behavior must fail closed.
- Compute `contentHash = SHA-256(raw regions.json + raw paint.json + raw palette.json)` without separators. `releaseHash` is SHA-256 of sorted `filename sha256` lines with trailing newlines, covering all five files. The source archive hash is provenance, not either runtime digest. The lean regions bytes must not be checked against inherited authoring checksums.

## Rounds and saves

The client rules take a versioned round identity, mode, independent seed, pack identity, timestamps, and ordered selection/fill/tick/finish events. Duplicated fills don't score; a deadline beats a fill at the same instant. Solo/Studio are untimed and finish only after all masks are filled; restored fills never score. Duel is local, unranked, and always starts fresh. The bot starts after 3 seconds and advances every 5 seconds independently of player actions. An idle finish is no contest. A round cannot grant or validate anything of value.

The album is separate, device-local and keyed by artwork ID/version/runtime digest and mode. Only valid player fills are recorded. There is no cross-version save migration. Legacy saves remain untouched; unambiguous same-version Studio custom paints may be read when all IDs and counts agree. Slice 2 or later must define authoritative server-side validation and idempotency before adding rewards, accounts or sync.
