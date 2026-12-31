import { z } from 'zod';

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
const version = z.string().regex(/^\d+\.\d+\.\d+$/);
const count = z.number().int().positive();
const text = z.string().trim().min(1);
const bounds = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const viewBox = bounds.refine(([, , width, height]) => width > 0 && height > 0);
const commandSize = { M: 2, L: 2, C: 6, Q: 4, Z: 0 } as const;
const svgNumber = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/i;
const path = z.string().refine((source) => {
  if (!source.startsWith('M')) return false;
  let offset = 0;
  let size = 0;
  let command = '';
  let coordinates = 0;
  let drawable = false;
  for (const match of source.matchAll(/[MLCQZ]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/g)) {
    if (!/^[,\s]*$/.test(source.slice(offset, match.index))) return false;
    const token = match[0];
    offset = match.index + token.length;
    if (svgNumber.test(token)) {
      if (!size || !Number.isFinite(Number(token))) return false;
      coordinates++;
      continue;
    }
    if (size && (!coordinates || coordinates % size !== 0)) return false;
    drawable ||= size > 0 && (command !== 'M' || coordinates > size);
    coordinates = 0;
    command = token;
    size = commandSize[token as keyof typeof commandSize];
  }
  drawable ||= size > 0 && (command !== 'M' || coordinates > size);
  return drawable && (!size || coordinates > 0 && coordinates % size === 0) && /^[,\s]*$/.test(source.slice(offset));
}, 'Expected absolute M/L/C/Q/Z path data');
const fillRule = z.enum(['evenodd', 'nonzero']);
const hex = z.string().regex(/^#[\da-f]{6}$/i);
const tier = z.union([text, z.object({ rating: text })]);

export const packFiles = ['artwork.json', 'regions.json', 'paint.json', 'palette.json', 'card-lineart.svg'] as const;
export type PackFile = typeof packFiles[number];
export type PackBytes = Record<PackFile, ArrayBuffer>;

export const catalogEntry = z.object({
  id, version, title: text, category: text,
  difficulty: tier.optional(), regionCount: count, paletteCount: count,
  contentHash: digest, releaseHash: digest,
  manifest: z.string(), thumbnail: z.string(),
  levels: z.array(z.object({ id, version })).optional(),
}).refine((entry) => entry.manifest === `/artworks/${entry.id}/${entry.version}/artwork.json`
  && entry.thumbnail === `/artworks/${entry.id}/${entry.version}/card-lineart.svg`, 'Pack URLs must match identity');

export const catalogHeader = z.object({ schemaVersion: z.literal(1), revision: text });
export const catalogEnvelope = catalogHeader.extend({ artworks: z.array(z.unknown()) });
export const catalogSchema = catalogHeader.extend({ artworks: z.array(catalogEntry).min(1) });
export type CatalogEntry = z.infer<typeof catalogEntry>;

export const manifestSchema = z.object({
  schemaVersion: z.literal(1), format: z.literal('color-duel-detailed-vector-1'), id, version,
  title: text, description: z.string().optional(), category: text, viewBox,
  difficulty: tier.optional(), difficultyLabel: text.optional(), regionCount: count, paletteCount: count,
  exportKind: z.literal('runtime'),
  assets: z.object({ regions: z.literal('regions.json'), paint: z.literal('paint.json'), palette: z.literal('palette.json') }),
  rendering: z.object({ model: z.literal('vector-underpainting-with-region-masks'), geometrySchema: z.literal(2), labelMinScreenPx: z.number().positive().optional(), zoomRecommended: z.number().positive().optional() }),
  runtime: z.object({ leanGeometry: z.literal(true), contentHash: digest }),
  contentHash: digest,
});

const edgeStyle = z.object({
  stroke: hex, strokeWidth: z.number().nonnegative(),
  dash: z.string().regex(/^(?:none|(?:\d*\.)?\d+(?:(?:\s*,\s*|\s+)(?:\d*\.)?\d+)*)$/).optional(),
});
export const geometrySchema = z.object({
  schemaVersion: z.literal(2), geometrySchema: z.literal(2), artworkId: id, artworkVersion: version, viewBox,
  regions: z.array(z.object({
    id, paletteId: count, objectId: z.string().optional(), d: path, fillRule, bbox: bounds,
    label: z.object({ x: z.number(), y: z.number(), fontSize: z.number().positive().optional(), minScreenPx: z.number().positive().optional() }),
  })).min(1),
  edges: z.array(z.object({ id, d: path, kind: z.enum(['artwork', 'subdivision']), leftRegion: id.nullable(), rightRegion: id.nullable() })).optional(),
  boundaryStyle: z.object({ artwork: edgeStyle.nullish(), subdivision: edgeStyle.nullish() }).optional(),
});
export type BoundaryEdge = NonNullable<z.infer<typeof geometrySchema>['edges']>[number];
export type EdgeStyles = NonNullable<z.infer<typeof geometrySchema>['boundaryStyle']>;

const unit = z.number().min(0).max(1);
const stop = z.object({ offset: unit, color: hex });
export const paletteSchema = z.array(z.object({
  id: count, number: count, name: z.string().optional(), hex,
  paint: z.object({ type: z.literal('linearGradient'), stops: z.array(stop).min(2) }).optional(),
})).min(1);

const paintPath = z.object({
  d: path, z: z.number().optional(), fill: z.union([hex, z.literal('none'), z.string().regex(/^url\(#[a-zA-Z0-9_-]+\)$/)]),
  fillRule: fillRule.optional(), stroke: z.union([hex, z.literal('none')]).optional(), strokeWidth: z.number().nonnegative().optional(),
  opacity: unit.optional(), fillOpacity: unit.optional(), strokeOpacity: unit.optional(), shapeId: z.string().optional(), objectId: z.string().optional(), filled: z.boolean().optional(),
}).strict();
const gradientBase = z.object({
  id, ref: z.string().optional(), units: z.enum(['userSpaceOnUse', 'objectBoundingBox']),
  stops: z.array(stop.extend({ opacity: unit.optional() })).min(2),
});
const gradient = z.discriminatedUnion('type', [
  gradientBase.extend({ type: z.literal('linear'), x1: z.number(), y1: z.number(), x2: z.number(), y2: z.number() }).strict(),
  gradientBase.extend({ type: z.literal('radial'), cx: z.number(), cy: z.number(), r: z.number().positive(), fx: z.number().optional(), fy: z.number().optional() }).strict(),
]);
export const paintSchema = z.object({
  schemaVersion: z.literal(2), artworkId: id, viewBox,
  paths: z.array(paintPath).min(1), inkPaths: z.array(paintPath).default([]), gradients: z.array(gradient).default([]),
});
export type SourceGradient = z.infer<typeof gradient>;

export function assertUnique(values: readonly (string | number)[], name: string) {
  if (new Set(values).size !== values.length) throw new Error(`Duplicate ${name}`);
}

export const decode = (bytes: ArrayBuffer) => JSON.parse(new TextDecoder().decode(bytes)) as unknown;

async function sha256(parts: readonly ArrayBuffer[]) {
  const buffer = new Uint8Array(parts.reduce((length, part) => length + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    buffer.set(new Uint8Array(part), offset);
    offset += part.byteLength;
  }
  const hash = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function releaseHash(files: PackBytes) {
  const lines = await Promise.all([...packFiles].sort().map(async (file) => `${file} ${await sha256([files[file]])}\n`));
  return sha256([new TextEncoder().encode(lines.join('')).buffer]);
}

export async function readPack(entry: CatalogEntry, files: PackBytes, { shipping = false } = {}) {
  const manifest = manifestSchema.parse(decode(files['artwork.json']));
  const geometry = geometrySchema.parse(decode(files['regions.json']));
  const paint = paintSchema.parse(decode(files['paint.json']));
  const palette = paletteSchema.parse(decode(files['palette.json']));
  if (manifest.id !== entry.id || geometry.artworkId !== entry.id || paint.artworkId !== entry.id
    || manifest.version !== entry.version || geometry.artworkVersion !== entry.version) throw new Error('Pack identity mismatch');
  if (geometry.viewBox.join() !== manifest.viewBox.join() || paint.viewBox.join() !== manifest.viewBox.join()) throw new Error('Pack viewBox mismatch');
  if (geometry.regions.length !== entry.regionCount || manifest.regionCount !== entry.regionCount
    || palette.length !== entry.paletteCount || manifest.paletteCount !== entry.paletteCount) throw new Error('Pack counts mismatch');
  assertUnique(geometry.regions.map((region) => region.id), 'region ID');
  assertUnique(palette.map((swatch) => swatch.id), 'palette ID');
  assertUnique(palette.map((swatch) => swatch.number), 'displayed number');
  const regionIds = new Set(geometry.regions.map((region) => region.id));
  const paletteIds = new Set(palette.map((swatch) => swatch.id));
  if (geometry.regions.some((region) => !paletteIds.has(region.paletteId))) throw new Error('Unknown palette ID');
  assertUnique((geometry.edges ?? []).map((edge) => edge.id), 'edge ID');
  if (geometry.edges?.some((edge) => [edge.leftRegion, edge.rightRegion].some((side) => side !== null && !regionIds.has(side)))) throw new Error('Unknown edge region');
  if (shipping && paint.inkPaths.length && paint.inkPaths.some((ink) => paint.paths.some((shape) => (ink.z ?? Infinity) < (shape.z ?? Infinity)))) {
    throw new Error('Runtime overlay ink must be authored above the underpainting');
  }
  assertUnique(paint.gradients.map(({ id }) => id), 'gradient ID');
  const gradients = new Set(paint.gradients.map(({ id }) => `url(#${id})`));
  if ([...paint.paths, ...paint.inkPaths].some(({ fill }) => fill.startsWith('url(') && !gradients.has(fill))) throw new Error('Unknown paint gradient');
  if (buildCard(geometry) !== new TextDecoder().decode(files['card-lineart.svg'])) throw new Error('Missing or stale line-art card');
  const runtimeHash = await sha256([files['regions.json'], files['paint.json'], files['palette.json']]);
  if ([entry.contentHash, manifest.runtime.contentHash, manifest.contentHash].some((hash) => hash !== runtimeHash)) throw new Error('Runtime digest mismatch');
  if (await releaseHash(files) !== entry.releaseHash) throw new Error('Release digest mismatch');
  return { manifest, geometry, paint, palette };
}

export function buildCard(geometry: z.infer<typeof geometrySchema>) {
  const [left, top, width, height] = geometry.viewBox;
  const paths = geometry.edges?.length
    ? geometry.edges.map((edge) => `  <path d="${edge.d}"${edge.kind === 'subdivision' ? ' stroke-dasharray="2 2"' : ''}/>`)
    : geometry.regions.map((region) => `  <path d="${region.d}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${geometry.viewBox.join(' ')}" fill="none" stroke="#334155" stroke-width="1.5" stroke-linejoin="round">\n  <rect x="${left}" y="${top}" width="${width}" height="${height}" fill="#fffcf5" stroke="none"/>\n${paths.join('\n')}\n</svg>\n`;
}
