export type RoundMode = 'solo' | 'studio' | 'smart-duel';
export type Selection = { number: number; custom?: string };
export type Outcome = 'complete' | 'win' | 'tie' | 'loss' | 'no-contest';
export type RoundEvent =
  | { type: 'select'; at: number; selection: Selection }
  | { type: 'fill'; at: number; regionId: string }
  | { type: 'tick' | 'finish'; at: number };

type Region = { id: string; number: number };
type Pack = { id: string; version: string; contentHash: string };
type Resume = { regionIds: string[]; customColors: Record<string, string> };

export type Round = {
  roundId: string; rulesVersion: 1; pack: Pack;
  mode: RoundMode; now: number; startedAt: number; deadline: number | null; seed: number;
  regions: readonly Region[]; numbers: readonly number[]; selection: Selection;
  studioColors: Readonly<Record<number, string>>;
  restored: readonly string[]; filled: readonly string[]; bot: readonly string[];
  paints: Record<string, string>; mistakes: number; outcome: Outcome | null;
};

const hex = /^#[0-9a-f]{6}$/i;
const botGrace = 3000;
const botInterval = 5000;

export function newRound(config: {
  roundId: string; pack: Pack; mode: RoundMode; now: number; seed: number;
  regions: readonly Region[]; numbers: readonly number[]; studioColors?: Readonly<Record<number, string>>; resume?: Resume;
}): Round {
  const { roundId, pack, mode, now, seed, regions, numbers } = config;
  const resume = mode === 'smart-duel' ? undefined : config.resume;
  const restored = regions.filter(({ id }) => resume?.regionIds.includes(id)).map(({ id }) => id);
  const paints = mode === 'studio' ? Object.fromEntries(Object.entries(resume?.customColors ?? {}).filter(([id, color]) => restored.includes(id) && hex.test(color))) : {};
  const first = regions.find(({ id }) => !restored.includes(id)) ?? regions[0];
  const limit = Math.max(23_000, Math.min(120_000, regions.length * botInterval + 8000));
  return {
    roundId, rulesVersion: 1, pack, mode, now, startedAt: now, seed, regions, numbers,
    deadline: mode === 'smart-duel' ? now + limit : null,
    selection: { number: first.number }, studioColors: config.studioColors ?? {}, restored, filled: [], bot: [], paints,
    mistakes: 0, outcome: restored.length === regions.length ? 'complete' : null,
  };
}

export function roundScore(round: Round) {
  return { player: Math.max(0, round.filled.length * 10 - round.mistakes * 5), bot: round.bot.length * 10 };
}

function settle(round: Round): Round {
  if (round.outcome) return round;
  if (round.mode !== 'smart-duel') return { ...round, outcome: 'complete' };
  const { player, bot } = roundScore(round);
  const outcome = round.filled.length === 0 ? 'no-contest' : player > bot ? 'win' : player < bot ? 'loss' : 'tie';
  return { ...round, outcome };
}

export function advanceRound(round: Round, event: RoundEvent): Round {
  if (round.outcome || !Number.isFinite(event.at) || event.at < round.now) return round;
  let next = { ...round, now: event.at };
  if (round.deadline !== null) {
    const time = Math.min(event.at, round.deadline) - round.startedAt;
    const botCount = Math.min(round.regions.length, Math.max(0, 1 + Math.floor((time - botGrace) / botInterval)));
    const start = (round.seed >>> 0) % round.regions.length;
    if (botCount !== round.bot.length) {
      next.bot = Array.from({ length: botCount }, (_, index) => round.regions[(start + index) % round.regions.length].id);
    }
    if (event.at >= round.deadline) return settle(next);
  }
  if (event.type === 'select') {
    const { number, custom } = event.selection;
    if (custom === undefined ? round.numbers.includes(number) : round.mode === 'studio' && number === -1 && hex.test(custom)) {
      next.selection = { number, custom };
    }
  } else if (event.type === 'fill') {
    const region = round.regions.find(({ id }) => id === event.regionId);
    if (!region) return next;
    const alreadyFilled = round.filled.includes(region.id) || round.restored.includes(region.id);
    if (alreadyFilled && round.mode !== 'studio') return next;
    if (round.mode !== 'studio' && region.number !== round.selection.number) {
      return round.mode === 'smart-duel' ? { ...next, mistakes: round.mistakes + 1 } : next;
    }
    if (round.mode === 'studio') {
      next.paints = { ...round.paints };
      const paint = round.selection.custom ?? round.studioColors[round.selection.number];
      if (paint) next.paints[region.id] = paint;
      else delete next.paints[region.id];
    }
    if (!alreadyFilled) next.filled = [...round.filled, region.id];
    const remaining = round.regions.filter(({ id }) => !next.filled.includes(id) && !next.restored.includes(id));
    if (remaining.length === 0) return settle(next);
    if (round.mode !== 'studio' && !remaining.some(({ number }) => number === next.selection.number)) {
      next.selection = { number: remaining[0].number };
    }
  }
  return next;
}
