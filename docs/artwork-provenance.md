# Artwork provenance and release hold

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

### GPT Image amendment — blocked on Oracle

There was no built-in image tool in this session. The bundled Image CLI made a real `gpt-image-2` request (1024×1024, medium quality) to Oracle's configured OpenAI-compatible `https://9router.halotec.my.id/v1/images/generations`; it returned **HTTP 502 Bad Gateway**, including SDK retries. The configured `GET /v1/models` also returned 502. No alternate authenticated GPT Image route was available to verify. **No image, generated Studio pack, or simulated output ships.**

Submitted prompt: “Square flat-color master for a color-by-number game: an original red panda holding a teacup beside a single broad-leaf plant. Easy composition with 12–20 clearly separated closed, opaque regions, large simple silhouettes, a limited flat palette, no gradients, shading, tiny marks, text, signature, watermark, or existing characters. Use adjacent contrasting colors, no heavy outlines, and a plain solid background. Design for automatic region segmentation.”

When a GPT Image route is available, submit that prompt plus a medium lotus pond with a frog and a hard observatory among mountain ridges (both flat, closed regions and no text or existing characters). Before adding any image, record the actual prompt, returned provider/model identity and source hash, compile the raster master in Studio, validate the runtime export, and get human visual approval before publication.

## Slice 1

**QA Composition Golden** (`qa-composition` / `0.1.5`) — artwork by Rizky (`ther12k`). Rizky confirmed ownership ("qa-composition rights are mine") on 31 December 2026, 20:43 WIB, in the [issue handoff](https://github.com/ther12k/color-duel/issues/1). The Slice 1 Oracle brief authorizes use and redistribution of this artwork and its derivative line-art card in this repository. Human visual approval by Rizky is still required before publication. No commercial launch, ads, or store distribution is authorized.

- Source: Arwork Studio's `mini-services/color-duel-studio/tests/golden-packs/qa-composition.zip`, Studio revision `e32e6d0743b14b370faed8dd691ee15a5da61965`, produced by `scripts/generate_golden_packs.py` in that service.
- Archive SHA-256: `c9217d92211515d024bb7c14ed5a0d55607d91984a06d86edbe8f0bbe10b9db7`.
- The four runtime JSON files are unchanged; Studio's embedded draft QA and historical authoring checksums are preserved. They are not a release approval or the runtime digest.
- The derived line-art SVG is generated from the exported geometry and its boundary classifications by `buildCard` in `contracts/pack.ts`.
- Lean runtime SHA-256: `1961983560d2120506e84c9fc3eb1403e62f10809d991fdd202494f4af60c982`. Distribution `releaseHash`: `8839bfed19dfb01514638ec37dcc5d14152dac0e3c25dc938bdfb81bc64e5c1a`.

The existing game fork has mixed-origin code and neither the fork nor its upstream declares a license. The artwork authorization does not clear those rights. Confirm the existing code chain and third-party notices before any public pilot or commercial redistribution. This development PR stays in the existing fork, as directed; do not copy it into a new repository or make a release.
