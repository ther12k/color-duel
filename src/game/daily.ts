import type { CatalogEntry } from '../../contracts/pack';

const jakartaCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function jakartaDay(now = new Date()) {
  const parts = Object.fromEntries(jakartaCalendar.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export const dayIndex = (day: string) => Date.parse(day) / 86_400_000;

export function dailyArtwork(entries: readonly CatalogEntry[], day: string) {
  const short = entries.filter(({ regionCount }) => regionCount <= 60);
  const pool = [...(short.length ? short : entries)].sort((first, second) =>
    first.id.localeCompare(second.id, 'en') || first.version.localeCompare(second.version, 'en'));
  const index = dayIndex(day);
  return pool[(index % pool.length + pool.length) % pool.length];
}
