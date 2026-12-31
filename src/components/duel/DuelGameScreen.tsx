import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bot, Check, Clock3, Sparkles } from 'lucide-react';
import { jakartaDay } from '../../game/daily';
import { advanceRound, newRound, roundScore, type Round, type RoundEvent, type RoundMode } from '../../game/round';
import { albumIdentity, readPlayableSave, savePlayerAttempt } from '../../platform/album';
import type { Artwork } from '../../types/game';
import { ArtworkReveal } from '../common/ArtworkPaint';
import { ColoringCanvas } from './ColoringCanvas';
import { PaletteBar } from './PaletteBar';

const messages = {
  complete: 'Picture complete!', win: 'You won!', tie: 'It’s a tie!', loss: 'The bot won', 'no-contest': 'No contest',
};

export type StartKind = 'fresh' | 'resume' | 'view';
const savedOnDevice = 'Saved on this device';
const saveFailed = 'Not saved — device storage is unavailable.';

export function DuelGameScreen({ artwork, mode, start, dailyDay, onBack, onReplay, onComplete, next }: {
  artwork: Artwork; mode: RoundMode; start: StartKind; onBack: () => void; onReplay: () => void;
  dailyDay?: string; onComplete: () => void;
  next?: { title: string; loading: boolean; resume: boolean; start: () => void };
}) {
  const isDuel = mode === 'smart-duel';
  const [round, setRound] = useState(() => newRound({
    roundId: crypto.randomUUID(), pack: albumIdentity(artwork), mode, now: performance.now(),
    seed: crypto.getRandomValues(new Uint32Array(1))[0], regions: artwork.regions.map(({ id, colorIndex }) => ({ id, number: colorIndex })),
    numbers: artwork.palette.map(({ number }) => number),
    studioColors: Object.fromEntries(artwork.palette.map(({ number, hex }) => [number, hex])),
    resume: isDuel || start === 'fresh' ? undefined : readPlayableSave(artwork, mode, start === 'view' ? 'finished' : 'draft', dailyDay),
  }));
  const live = useRef(round);
  const [zoom, setZoom] = useState(1);
  const [hint, setHint] = useState<number | null>(null);
  const [paint, setPaint] = useState('#a33667');
  const [notice, setNotice] = useState('');
  const [saveStatus, setSaveStatus] = useState(round.restored.length ? savedOnDevice : 'Guest play · progress stays on this device');
  const [needsReplacement, setNeedsReplacement] = useState(start === 'resume' && round.outcome === 'complete');
  const dailyEligibility = useRef<boolean | undefined>(undefined);

  function persist(next: Round, replace = false) {
    const regionIds = [...next.restored, ...next.filled];
    const complete = Boolean(next.outcome) && regionIds.length === next.regions.length;
    // A storage retry after midnight should not change when the player finished.
    if (dailyDay && complete) dailyEligibility.current ??= dailyDay === jakartaDay();
    const slot = savePlayerAttempt(artwork, mode, { regionIds, customColors: next.paints }, replace, dailyDay, dailyEligibility.current);
    setSaveStatus(slot ? savedOnDevice : saveFailed);
    if (slot) setNeedsReplacement(slot === 'draft' && next.outcome === 'complete');
    if (dailyDay && slot && complete) onComplete();
  }

  function dispatch(event: RoundEvent) {
    const previous = live.current;
    const next = advanceRound(previous, event);
    if (next === previous) return;
    live.current = next;
    setRound(next);
    if (event.type !== 'fill' || (next.outcome && next.filled === previous.filled)) return;
    if (next.filled !== previous.filled || next.paints !== previous.paints) {
      persist(next);
      if (!dailyDay && next.outcome && next.restored.length + next.filled.length === next.regions.length) onComplete();
      setNotice('');
      setHint(null);
    } else if (next.mistakes !== previous.mistakes) {
      setNotice('Wrong number · −5 points');
    } else if (!isDuel && !previous.restored.includes(event.regionId) && !previous.filled.includes(event.regionId)) {
      setNotice('Try the matching number. Tap a label to select it.');
    }
  }

  useEffect(() => {
    if (!isDuel || round.outcome) return;
    const interval = window.setInterval(() => {
      const next = advanceRound(live.current, { type: 'tick', at: performance.now() });
      live.current = next;
      setRound(next);
    }, 125);
    return () => window.clearInterval(interval);
  }, [isDuel, round.outcome]);

  const finished = [...round.restored, ...round.filled];
  const total = artwork.regions.length;
  const score = roundScore(round);
  const remaining: Record<number, number> = Object.fromEntries(artwork.palette.map(({ number }) => [number, 0]));
  for (const region of artwork.regions) if (!finished.includes(region.id)) remaining[region.colorIndex] += 1;
  const select = (number: number, custom?: string) => dispatch({ type: 'select', at: performance.now(), selection: { number, custom } });
  const title = dailyDay ? 'Daily' : mode === 'solo' ? 'Solo' : mode === 'studio' ? 'Studio' : 'Smart Duel';
  const seconds = Math.max(0, Math.ceil(((round.deadline ?? round.now) - round.now) / 1000));

  return <section className="play-screen" aria-label={title}>
    <button type="button" className="back-link" onClick={onBack}><ArrowLeft size={16} /> Back to artwork</button>
    <div className="play-header">
      <div><p className="eyebrow">{title} / {dailyDay ?? (isDuel ? 'Local bot' : 'Untimed')}</p><h1>{artwork.title}</h1></div>
      <span className="counter" data-testid="player-progress">{finished.length}/{total}</span>
    </div>
    {isDuel && <div className="score-row" aria-label="Duel score">
      <span>You <b data-testid="player-score">{score.player}</b></span>
      <span><Clock3 size={15} /> {seconds}s</span>
      <span><Bot size={17} /> Local bot <b data-testid="bot-progress">{round.bot.length}/{total}</b></span>
    </div>}
    {round.outcome ? <div className="result-panel">
      <p className="eyebrow"><Sparkles size={16} /> {start === 'view' ? dailyDay ? 'Daily picture' : 'Your album' : 'Round finished'}</p>
      <h2>{messages[round.outcome]}</h2>
      {isDuel && <p>{score.player} points for you · {score.bot} for the local bot. {round.outcome === 'no-contest' ? 'No player fills. ' : ''}Practice round — no rewards.</p>}
      <p role="status">{saveStatus}</p>
      {finished.length === total && <ArtworkReveal artwork={artwork} customColors={round.paints} />}
      {start !== 'view' && finished.length === total && next && <div className="next-artwork">
        <h3>Paint something next</h3><p>{next.title}</p>
        <button className="action primary" type="button" disabled={next.loading} onClick={next.start}>{next.resume ? 'Resume next Solo' : 'Start next Solo'}</button>
      </div>}
      {needsReplacement && <p>Your previous finished picture stays in the album unless you replace it.</p>}
      <div className="action-row result-actions">
        {needsReplacement && <button className="action" type="button" onClick={() => persist(round, true)}>Replace finished {title}</button>}
        {!needsReplacement && saveStatus === saveFailed && <button className="action" type="button" onClick={() => persist(round)}>Retry save</button>}
        <button className="action" type="button" onClick={dailyDay ? onBack : onReplay}>{dailyDay ? 'Back to Daily' : isDuel ? 'Rematch' : 'Play Again'}</button>
      </div>
    </div> : <>
      <div className="canvas-stage">
        <ColoringCanvas artwork={artwork} mode={mode} filledRegionIds={finished} selectedColorIndex={round.selection.number}
          customRegionColors={round.paints} isPeeking={false} hintActiveForColor={hint} wrongClickPos={null} correctClickPos={null}
          zoomLevel={zoom} onZoomChange={setZoom} onSelectColor={select}
          onRegionClick={(region) => dispatch({ type: 'fill', at: performance.now(), regionId: region.id })} />
      </div>
      <div className="palette-panel">
        <PaletteBar palette={artwork.palette} selectedColorIndex={round.selection.number} activePaint={paint} isStudio={mode === 'studio'}
          remainingCountByColor={remaining} hintsLeft={isDuel ? 0 : 1} onSelectColor={select}
          onSelectCustomColor={(color) => { setPaint(color); select(-1, color); }} onUseHint={() => setHint(round.selection.number)} />
      </div>
      <p className="play-note" role="status"><Check size={15} /> {notice || saveStatus}</p>
    </>}
  </section>;
}
