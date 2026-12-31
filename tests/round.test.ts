import { describe, expect, test } from 'bun:test';
import { advanceRound, newRound, roundScore, type RoundMode } from '../src/game/round';

const pack = { id: 'example', version: '0.1.0', contentHash: 'fixture' };
const regions = [{ id: 'blue', number: 1 }, { id: 'gold', number: 2 }, { id: 'green', number: 3 }];
const resume = { regionIds: ['blue', 'unknown'], customColors: { blue: '#ffffff' } };
const start = (mode: RoundMode) => newRound({ roundId: 'example-1', pack, mode, now: 100, seed: 1, regions, numbers: [1, 2, 3], resume });

describe('slice-one rules', () => {
  test('Solo restores masks but only new taps score; never times out or partially wins', () => {
    const first = start('solo');
    expect(first.restored).toEqual(['blue']);
    expect(roundScore(first).player).toBe(0);
    const late = advanceRound(first, { at: 500_000, type: 'finish' });
    expect(late.outcome).toBeNull();
    const second = advanceRound(late, { at: 500_001, type: 'fill', regionId: 'gold' });
    const done = advanceRound(second, { at: 500_002, type: 'fill', regionId: 'green' });
    expect(done.outcome).toBe('complete');
    expect(roundScore(done).player).toBe(20);
    expect(advanceRound(done, { at: 500_003, type: 'fill', regionId: 'green' })).toBe(done);
  });

  test('duel ignores saves, schedules independent bot fills, and penalizes mistakes once per action', () => {
    const first = start('smart-duel');
    expect(first.restored).toEqual([]);
    expect(advanceRound(first, { at: 3099, type: 'tick' }).bot).toEqual([]);
    const wrong = advanceRound(first, { at: 3100, type: 'fill', regionId: 'green' });
    expect(wrong.filled).toEqual([]);
    expect(wrong.bot).toEqual(['gold']);
    expect(wrong.mistakes).toBe(1);
    const right = advanceRound(wrong, { at: 8100, type: 'fill', regionId: 'blue' });
    expect(right.bot).toEqual(['gold', 'green']);
    expect(right.filled).toEqual(['blue']);
    expect(roundScore(right)).toEqual({ player: 5, bot: 20 });
    expect(advanceRound(right, { at: 8101, type: 'fill', regionId: 'blue' }).filled).toEqual(['blue']);
  });

  test('the deadline precedes a simultaneous fill; idle settles exactly once without a win', () => {
    const first = start('smart-duel');
    const done = advanceRound(first, { at: first.deadline!, type: 'fill', regionId: 'blue' });
    expect(done.outcome).toBe('no-contest');
    expect(done.filled).toEqual([]);
    expect(done.bot).toHaveLength(3);
    expect(advanceRound(done, { at: first.deadline! + 1, type: 'finish' })).toBe(done);
  });

  test('Studio can repaint without counting a region twice', () => {
    const first = start('studio');
    const selected = advanceRound(first, { at: 101, type: 'select', selection: { number: -1, custom: '#b4d4aa' } });
    const repainted = advanceRound(selected, { at: 102, type: 'fill', regionId: 'blue' });
    expect(repainted.paints.blue).toBe('#b4d4aa');
    expect(repainted.filled).toEqual([]);
    expect(repainted.restored).toEqual(['blue']);
  });
});
