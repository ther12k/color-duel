# Artwork provenance and release hold

## Sunburst review candidate

**HOLD — no deployment, public game release, ads, or store distribution.** This development-only candidate follows the Oracle brief for [issue #3](https://github.com/ther12k/color-duel/issues/3). The production catalog is unchanged. Only `build:art-review` and `start:art-review` expose these packs, in a separate local build. PR #5 has landed; its Hard follow-up stays draft pending Rizky's visual approval, exact-head Astra ≥95, Dot review and green CI. The publication hold also requires separate rights clearance.

Oracle's local 9router accepted five `/v1/images/generations` requests addressed to `cx/gpt-image-2.6-sunburst` (requested `1024x1024`, `n=1`; actual PNGs are `1254×1254`). The response did not declare a `model` or return a revised prompt, so the recorded model is the requested router alias, not an independently verified backend identifier. The five manifests linked below preserve the exact submitted prompt, UTC receipt time, original master SHA-256, and compilation parameters in `provenance` and `generation.settings`. Sources and original Studio exports are retained on Oracle under `~/color-duel-playable/generated/`; raw PNGs and authoring projects are not in the game build.

| Review pack (manifest and prompt) | Studio rating | Regions / colors | Generation receipt (UTC) | Master SHA-256 |
| --- | --- | --- | --- | --- |
| [Sunburst Treehouse Village](../art-review/artworks/sunburst-treehouse/0.1.0/artwork.json) | Easy (17.9) | 20 / 7 | 2026-12-31 18:27:04 | `479aea1c793c53e053d6226641a88a814aa7f6fae002d132f7ceb6d30ddcd70c` |
| [Alpine Cabin](../art-review/artworks/alpine-cabin/0.1.0/artwork.json) | Medium (25.9) | 24 / 7 | 2026-12-31 18:25:34 | `37fcab4212015381f96c3a7b67076886374f3a12900eb18efaa5a75039d0e0e7` |
| [Reef Turtle](../art-review/artworks/reef-turtle/0.1.0/artwork.json) | Medium (39.2) | 80 / 12 | 2026-12-31 18:25:44 | `be0a6442a1113ad31e43125fcc0cfb2111eaed92a15fe672aca0d3d24bf3f9b7` |
| [Garden Neighbors](../art-review/artworks/garden-neighbors/0.1.0/artwork.json) | Medium (36.0) | 65 / 10 | 2026-12-31 18:25:31 | `7270f909a2e94c6702977259176253eaca2e03f148b52fc2bb31ced49a5e30dc` |
| [City Park at Dusk](../art-review/artworks/city-park/0.1.0/artwork.json) | Hard (60.5) | 196 / 16 | 2026-12-31 18:25:53 | `48bedf737a0c956155fa97a826e336dd026348654651fae96f5a8a7c7d59b523` |

- The supplied test treehouse (`6598f66741afb14620a12cd025cd4e772e7b3fd64ed7f48649a656be9c8bac68`) was assessed and compiled. It rated Medium (102–103 regions across both backends), so it was not selected for the Easy slot. The simpler selected treehouse is a fresh generation, not a down-labeled test pack.
- Each selected master went through `compile_image`, `validate_artwork.py`, `make_export(..., include_authoring=False)`, and the Studio adapter check at [`a7eaedbb792fd329033aede1cb5d81c51cc0228e`](https://github.com/ther12k/arwork-studio/tree/a7eaedbb792fd329033aede1cb5d81c51cc0228e/mini-services/color-duel-studio). The four lean JSON files per pack are byte-identical to the runtime ZIP. `buildCard` derives the fifth file; the [review catalog](../art-review/artworks/catalog.json) pins the lean and distribution digests. Both the default and review build validate and stage only catalog-listed assets, then write the catalog last.
- The working edge is 512 px. The four spline builds retain Studio warnings for automatic, non-semantic segmentation (and small in-tolerance boundary deviations on Reef, Garden and City). The new treehouse failed strict spline partition QA; its exact `polygon-legacy` rebuild passed without relaxed tolerances. [Studio topology bug #3](https://github.com/ther12k/arwork-studio/issues/3) tracks the rejected build. [Studio SVG bug #2](https://github.com/ther12k/arwork-studio/issues/2) tracks the standalone paint/ink fill-rule mismatch. For visual approval, use the game-rendered finished screenshots plus the [generated master contact sheet](../art-review/sunburst-masters.jpg), not the faulty standalone colored/numbered SVG defaults. Automatic QA does not measure full playability or approve visual quality; check vector texture, outline and gameplay-cell alignment, and readability at phone size.
- Gallery exposes all eleven review packs. The unchanged short Daily rule (≤60 regions) includes only Sunburst Treehouse Village and Alpine Cabin from the review catalog. All eleven are playable in Solo, Studio and local Smart Duel.

### Hard-level follow-up

Three fresh generations used the same requested router alias, size, and image count; the router again returned `1254×1254` PNGs without a model or revised prompt. See the [Hard master contact sheet](../art-review/sunburst-hard-masters.jpg). Each manifest records the exact submitted prompt, receipt, master digest, and Studio build settings. Raw masters, request records, validation evidence and original runtime ZIPs are retained under `~/color-duel-playable/generated/hard/` on Oracle, outside the game build.

| Review pack (manifest and prompt) | Studio rating | Regions / colors | Generation receipt (UTC) | Master SHA-256 |
| --- | --- | --- | --- | --- |
| [Mandala Garden](../art-review/artworks/mandala-garden/0.1.0/artwork.json) | Hard (60.5) | 276 / 16 | 2026-12-31 18:48:35 | `1aaf23c5bd84ccd88505c206a1a599f205ab979861b563c69953f5b4ca50bf69` |
| [Lantern Night Market](../art-review/artworks/lantern-night-market/0.1.0/artwork.json) | Hard (68.4) | 321 / 16 | 2026-12-31 18:48:42 | `be70eb4c047faa9395abe4668fb462121c8602bf7cb797badbbd175ba8f0c4b5` |
| [Coral Reef City](../art-review/artworks/coral-reef-city/0.1.0/artwork.json) | Hard (63.9) | 252 / 16 | 2026-12-31 18:48:43 | `4f4ebbf9328a1c73efbf29d7c1f92fe7d982b439742e96ddfeac579733b389a5` |

Each selected pack uses a 640 px working edge and passed the same Studio compiler, separate bundle validator, runtime export, and adapter mount as the original five. Mandala Garden uses spline fitting with a larger minimum label radius than the first, Master-rated draft. The Night Market and Reef City spline attempts exceeded the overlap limit; the built-in exact pixel-edge backend passed without relaxing QA. As with the first batch, these automatically inferred regions can depart from the generated outlines. The ratings are Studio estimates, not completed playtests. Review the master sheet alongside the game-rendered full board, zoomed detail and finished image on desktop and touch before approving.

### Second Hard batch

Rizky requested fresh variants for [PR #6](https://github.com/ther12k/color-duel/pull/6). Three new generations through Oracle's local 9router specified `cx/gpt-image-2.6-sunburst`, `1024x1024` and `n=1`. The responses supplied `1254×1254` PNGs but no model identifier or revised prompt; the manifests record the requested alias and exact submitted prompts. The [master contact sheet](../art-review/sunburst-hard2-masters.jpg) shows, from left to right, the winter clockwork tram district, the flooded violet-stone temple with lemurs, and the warm crescent garden with a radio dish. The source PNGs, request receipts, Studio builds, validation and export evidence are retained on Oracle in `~/color-duel-playable/generated/hard2-regen/`.

| Review pack (manifest and prompt) | Studio rating | Regions / colors | Generation receipt (UTC) | Master SHA-256 |
| --- | --- | --- | --- | --- |
| [Clockwork City](../art-review/artworks/clockwork-city/0.2.0/artwork.json) | Hard (61.0) | 294 / 16 | 2026-12-31 19:56:45 | `465dc50819fa66366b7934125944639726d99095046a9521179ad25f554ebf6d` |
| [Jungle Temple Ruins](../art-review/artworks/jungle-temple-ruins/0.2.0/artwork.json) | Hard (60.9) | 279 / 16 | 2026-12-31 19:56:46 | `12404e31e6233c2f01c264248c5f460c44fe836434cd094c9c65ff433156e5f3` |
| [Galaxy Garden Observatory](../art-review/artworks/galaxy-garden-observatory/0.2.0/artwork.json) | Hard (68.6) | 286 / 16 | 2026-12-31 19:57:01 | `7f0ab84074b0713814c78442d439b02eee6dce01b35de4028de553be520f553a` |

All three use the Studio revision and validation/export pipeline documented above with the exact pixel-edge backend. Jungle Temple Ruins uses a 640 px working edge and adjusted clustering after the initial partition failed QA. Clockwork City and Galaxy Garden Observatory use 720 px; Clockwork City uses a larger minimum label radius to bring the playable count into range. No QA thresholds changed. Compare the game-rendered finished and zoomed screenshots with the masters during visual review: automatic regions can diverge from outlines, and the count and rating do not establish that every cell is easy to tap at phone fit size.

PR #6 now targets `main`, which includes PR #5. The new versions replace the three first-pass drafts without changing PR #5's eight review packs or the default collection. The version bump separates progress for the new geometry; all three remain review-only and excluded from short Daily. Keep PR #6 draft pending Rizky's visual approval, exact-head Astra ≥95, Dot review and green CI. The deployment, publication and ads hold remains in force.

## Slice 2

Rizky (`ther12k`) confirmed ownership and authorized repository use and redistribution of the compiled Treehouse example and four Arwork Studio QA packs on **1 January 2027, 00:23 WIB** (Oracle Slice 2 brief; [tracking issue #3](https://github.com/ther12k/color-duel/issues/3)). Development distribution only: Rizky's human visual approval is still required before publication. The compiler reports draft QA, not human approval. No public release, deployment, ads, or store distribution is authorized.

Source checkout: [Arwork Studio `a7eaedbb792fd329033aede1cb5d81c51cc0228e`](https://github.com/ther12k/arwork-studio/tree/a7eaedbb792fd329033aede1cb5d81c51cc0228e/mini-services/color-duel-studio). The four archived fixtures below come from `tests/golden-packs/`, first committed at `0725aab457da686da677432bfb28b1c07c2b484f`. Their four runtime JSON files ship byte-for-byte. `card-lineart.svg` is derived by `buildCard` in `contracts/pack.ts`; both runtime and distribution digests are pinned in `public/artworks/catalog.json`.

| Archive | Game ID | Studio tier / regions | Archive SHA-256 |
| --- | --- | --- | --- |
| `qa-easy.zip` | `qa-easy@0.1.0` | Easy / 60 | `20431d73c06ac3944d6b4ae0431206f1d1a5bd4835cc5d082aba4f37cd9b4627` |
| `qa-hard.zip` | `qa-hard@0.1.0` | Medium / 300 | `f40e443b5f9fec87cfe23e7af8f2e2094273ed491597547ec82449e0a9c7cc8b` |
| `qa-master.zip` | `qa-master@0.1.0` | Hard / 600 | `b4d99081a3d68c81e3bdfde30aef472f1e708dc6ac25cececa84bf14feaa172a` |
| `qa-converted-balanced.zip` | `art-0000000000000000@0.1.0` | Hard / 250 | `9d8698e5f9472ade3718c2b6c1710446e461d74e806280af7485c6ee9000a3d4` |

The Easy, Hard and Master fixtures are levels of the **same** original abstract native-vector master, not different paintings. Tier labels use Studio's measured `difficulty.rating`, not archive names or requested targets. Converted uses Studio's deliberately mocked **fixture** provider, not generated GPT output. Embedded Studio QA warnings remain intact (including small fit-tolerance and hit-test alignment warnings on the dense vector fixtures); no human approval is implied.

### Cascade Treehouse

- The rights-cleared source is `examples/compiled-treehouse/source-master.png` at the above checkout (source entered at `772ec4974fb082b06cac093cd1a89270b90e7fd1`), SHA-256 `bbd50079ea73e2df9e68675652c719a6a027b85b34e2e140d0069a39ff932776`.
- The original authoring example (`studio-treehouse@0.1.0`, 622 regions) passes Studio artifact validation but its schema-1 region/paint payload is not a lean schema-2 export. Recompiling at its original settings with the newer spline backend failed geometry validation (1.45 px² overlap with zero tolerance); neither build is shipped. No tolerances were relaxed.
- The shipped `studio-treehouse@0.2.0` is an Arwork Studio `compile_image` → `make_export` recompile of that exact raster master. It uses Studio's exact pixel-edge `polygon-legacy` backend, target 180, 16 palette colors, 48 paint colors, max edge 576, minimum region 55 px and label radius 5, with other settings at Studio defaults (all recorded in the game manifest). This build passed Studio geometry validation and both runtime contracts: 141 playable regions, 16 colors, Studio-rated Medium. It is still a draft with no semantic object assignments, pending visual review.
- Generated Studio runtime archive SHA-256 `0a571da67d9ae93cddb5ae5edb84965728f7dfdfaeceb4ab7c5814f0f14aafca` (ZIP timestamps aren't normalized). Lean runtime SHA-256 `11c7340b348790d75213656f3bbbb998eedfff56460158ecaafa7cdf37a80832`; distribution `releaseHash` `9a5770f4d87e55a381b08e93a884cd0f608973a0f423f8a61f42b7844bdbc443`.

### GPT Image amendment — historical 502 on the public route

During Slice 2, the bundled Image CLI made a real `gpt-image-2` request (1024×1024, medium quality) to Oracle's configured public 9router endpoint; it returned **HTTP 502 Bad Gateway**, including SDK retries. Its `GET /v1/models` also returned 502. No generated pack was added to Slice 2. The later local-router Sunburst run is documented separately above.

Submitted prompt: “Square flat-color master for a color-by-number game: an original red panda holding a teacup beside a single broad-leaf plant. Easy composition with 12–20 clearly separated closed, opaque regions, large simple silhouettes, a limited flat palette, no gradients, shading, tiny marks, text, signature, watermark, or existing characters. Use adjacent contrasting colors, no heavy outlines, and a plain solid background. Design for automatic region segmentation.”

## Slice 1

**QA Composition Golden** (`qa-composition` / `0.1.5`) — artwork by Rizky (`ther12k`). Rizky confirmed ownership ("qa-composition rights are mine") on 31 December 2026, 20:43 WIB, in the [issue handoff](https://github.com/ther12k/color-duel/issues/1). The Slice 1 Oracle brief authorizes use and redistribution of this artwork and its derivative line-art card in this repository. Human visual approval by Rizky is still required before publication. No commercial launch, ads, or store distribution is authorized.

- Source: Arwork Studio's `mini-services/color-duel-studio/tests/golden-packs/qa-composition.zip`, Studio revision `e32e6d0743b14b370faed8dd691ee15a5da61965`, produced by `scripts/generate_golden_packs.py` in that service.
- Archive SHA-256: `c9217d92211515d024bb7c14ed5a0d55607d91984a06d86edbe8f0bbe10b9db7`.
- The four runtime JSON files are unchanged; Studio's embedded draft QA and historical authoring checksums are preserved. They are not a release approval or the runtime digest.
- The derived line-art SVG is generated from the exported geometry and its boundary classifications by `buildCard` in `contracts/pack.ts`.
- Lean runtime SHA-256: `1961983560d2120506e84c9fc3eb1403e62f10809d991fdd202494f4af60c982`. Distribution `releaseHash`: `8839bfed19dfb01514638ec37dcc5d14152dac0e3c25dc938bdfb81bc64e5c1a`.

The existing game fork has mixed-origin code and neither the fork nor its upstream declares a license. The artwork authorization does not clear those rights. Confirm the existing code chain and third-party notices before any public pilot or commercial redistribution. This development PR stays in the existing fork, as directed; do not copy it into a new repository or make a release.
