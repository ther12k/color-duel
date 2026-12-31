import { strict as assert } from 'node:assert';
import { renderToStaticMarkup } from 'react-dom/server';
import { ColoringCanvas } from '../src/components/duel/ColoringCanvas';
import { loadArtworkPack, loadArtworkPlayData } from '../src/lib/artworkRepository';

const id = process.argv[2] ?? 'qa-composition';
const origin = process.argv[3] ?? 'http://127.0.0.1:4173';
const { entries } = await loadArtworkPack(origin);
const entry = entries.find((candidate) => candidate.id === id);
assert(entry, `${id} missing in catalog`);
const artwork = await loadArtworkPlayData(entry, origin);
assert.equal(artwork.regions.length, entry.regionCount);
assert.equal(artwork.category, entry.category);
assert(artwork.underpainting?.paths.length);
const render = (filledRegionIds: string[]) => renderToStaticMarkup(<ColoringCanvas artwork={artwork} filledRegionIds={filledRegionIds}
  selectedColorIndex={1} mode="solo" isPeeking={false} hintActiveForColor={null}
  wrongClickPos={null} correctClickPos={null} zoomLevel={1} onRegionClick={() => {}} />);
const before = render([]);
const after = render(['r-00001']);
assert.match(before, /<text[^>]*>1<\/text>/);
assert.doesNotMatch(before, /<path id="region-r-00001"[^>]* fill="transparent"/);
assert.match(after, /<path id="region-r-00001"[^>]* fill="transparent"/);
assert.doesNotMatch(after, /<text[^>]*>1<\/text>/);
assert.match(after, /<text[^>]*>2<\/text>/);
assert.match(after, /<text[^>]*>3<\/text>/);
assert.match(after, /fill="#4C7FE8"[^>]* stroke="#29383E" stroke-width="1.2"/);
assert.match(after, /<path id="region-r-00002"[^>]* stroke="none"/);
assert.match(after, /<path d="M 40,290 L 40,230"[^>]* stroke="#7A8C94" stroke-width="0.85" stroke-dasharray="3 2.2"/);
console.log(`Real Lugas → parser → SVG: ${id} ${entry.version}, exact mask, remaining labels, strokes and subdivision verified`);
