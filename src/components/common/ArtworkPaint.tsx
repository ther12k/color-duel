import { Artwork, UnderpaintingPath } from '../../types/game';
import { paintIdFor, finishedFillFor } from '../../lib/paints';

/**
 * Shared <defs> content: one namespaced linearGradient per palette group that
 * declares stops. Include once inside any SVG that renders artwork finishes.
 */
export function ArtworkGradientDefs({ artwork }: { artwork: Artwork }) {
  return (
    <>
      {artwork.palette
        .filter((p) => p.stops && p.stops.length >= 2)
        .map((p) => (
          <linearGradient key={p.number} id={paintIdFor(artwork.id, p.number)} x1="0" y1="0" x2="1" y2="1">
            {p.stops!.map(([offset, color], i) => (
              <stop key={i} offset={offset} stopColor={color} />
            ))}
          </linearGradient>
        ))}
      {artwork.underpainting?.gradients?.map((gradient) => {
        const id = `${artwork.id}-source-${gradient.id}`;
        const stops = gradient.stops.map((stop, index) => <stop key={index} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity} />);
        return gradient.type === 'linear'
          ? <linearGradient key={id} id={id} gradientUnits={gradient.units} x1={gradient.x1} y1={gradient.y1} x2={gradient.x2} y2={gradient.y2}>{stops}</linearGradient>
          : <radialGradient key={id} id={id} gradientUnits={gradient.units} cx={gradient.cx} cy={gradient.cy} r={gradient.r} fx={gradient.fx} fy={gradient.fy}>{stops}</radialGradient>;
      })}
    </>
  );
}

export function ArtworkSourcePaths({ artwork, paths }: { artwork: Artwork; paths?: UnderpaintingPath[] }) {
  if (!paths?.length) return null;
  return <g pointerEvents="none">{paths.map((shape, index) => {
    const fill = shape.fill.replace(/^url\(#/, `url(#${artwork.id}-source-`);
    return <path key={index} d={shape.d} fill={shape.filled === false ? 'none' : fill}
      fillRule={shape.fillRule ?? 'evenodd'} opacity={shape.opacity} fillOpacity={shape.fillOpacity}
      stroke={shape.stroke ?? (shape.filled === false ? fill : undefined)} strokeWidth={shape.strokeWidth}
      strokeOpacity={shape.strokeOpacity} strokeLinecap="round" strokeLinejoin="round" />;
  })}</g>;
}

export function ArtworkReveal({ artwork, customColors = {} }: { artwork: Artwork; customColors?: Record<string, string> }) {
  return <svg className="art-reveal" viewBox={artwork.viewBox} role="img" aria-label={`Finished ${artwork.title}`}>
    <rect width="100%" height="100%" fill="white" />
    <defs><ArtworkGradientDefs artwork={artwork} /></defs>
    <ArtworkSourcePaths artwork={artwork} paths={artwork.underpainting?.paths} />
    {artwork.regions.map((region) => customColors[region.id] && <path key={region.id} d={region.path} fillRule={region.fillRule} fill={customColors[region.id]} />)}
    <ArtworkSourcePaths artwork={artwork} paths={artwork.underpainting?.inkPaths} />
  </svg>;
}

/**
 * Precolored decorative shapes (vector packages): rendered in their finished
 * palette paint in every state. Never tappable, excluded from progress.
 */
export function ArtworkDecorations({ artwork }: { artwork: Artwork }) {
  if (!artwork.decorations?.length) return null;
  return (
    <g pointerEvents="none">
      {artwork.decorations.map((dec) => (
        <path
          key={dec.id}
          d={dec.path}
          fill={finishedFillFor(artwork, dec.colorIndex)}
          fillRule={dec.fillRule}
          stroke="none"
        />
      ))}
    </g>
  );
}

/** Decorative linework layer: above fills, below labels, never tappable. */
export function ArtworkDetailLines({ artwork }: { artwork: Artwork }) {
  if (!artwork.details?.length) return null;
  return (
    <g fill="none" stroke="#28323C" strokeOpacity={0.72} pointerEvents="none">
      {artwork.details.map((d, i) => (
        <path
          key={d.id ?? d.regionId ?? i}
          d={d.path}
          stroke={d.stroke}
          strokeOpacity={d.opacity ?? (d.stroke ? undefined : 0.72)}
          strokeWidth={d.strokeWidth ?? 1.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </g>
  );
}
