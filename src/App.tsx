import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Bot, CalendarDays, Images, Paintbrush, Palette, Sparkles } from 'lucide-react';
import type { CatalogEntry } from '../contracts/pack';
import { DuelGameScreen, type StartKind } from './components/duel/DuelGameScreen';
import { dailyArtwork, jakartaDay } from './game/daily';
import type { RoundMode } from './game/round';
import { loadArtworkPack, loadArtworkPlayData } from './lib/artworkRepository';
import { difficultyTier } from './lib/vectorArtwork';
import { albumSaves, dailySavePrefix } from './platform/album';
import { progressKey, readDeviceProgress, saveProgressEvents, streaks, type ActivityEvent } from './platform/deviceProgress';
import type { Artwork } from './types/game';

const sections = [
  { id: 'gallery', name: 'Gallery', icon: Images }, { id: 'arena', name: 'Arena', icon: Bot },
  { id: 'daily', name: 'Daily', icon: CalendarDays }, { id: 'album', name: 'Album', icon: Palette },
] as const;

type Catalog = { kind: 'loading' | 'error' } | { kind: 'ready'; entries: CatalogEntry[]; discarded: number };
type Session = { artwork: Artwork; mode: RoundMode; start: StartKind; number: number; dailyDay?: string };
type LaunchContext = { dailyDay?: string; next?: boolean };
const packKey = (entry: CatalogEntry) => `${entry.id}/${entry.version}`;
const previewUrl = (entry: CatalogEntry) => `/app/play/${entry.id}?version=${entry.version}`;
const timeout = (signal: AbortSignal) => AbortSignal.any([signal, AbortSignal.timeout(12_000)]);
const artworkDetails = (entry: CatalogEntry) => [entry.difficulty && difficultyTier(entry.difficulty), `${entry.regionCount} regions`, `${entry.paletteCount} colors`].filter(Boolean).join(' · ');
const dayCount = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

function CardImage({ entry, revision }: { entry: CatalogEntry; revision: number }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [entry.thumbnail, revision]);
  return failed ? <div className="card-placeholder"><Images size={28} /><span>Preview unavailable</span></div>
    : <img className="line-art" src={entry.thumbnail} alt={`${entry.title} line art`} onError={() => setFailed(true)} />;
}

export default function App() {
  const [route, setRoute] = useState(() => window.location.pathname + window.location.search);
  const [catalog, setCatalog] = useState<Catalog>({ kind: 'loading' });
  const [revision, setRevision] = useState(0);
  const [session, setSession] = useState<Session>();
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<{ entry: CatalogEntry; mode: RoundMode; start: StartKind; context: LaunchContext }>();
  const [today, setToday] = useState(() => jakartaDay());
  const [progress, setProgress] = useState(readDeviceProgress);
  const [activityFailed, setActivityFailed] = useState(false);
  const activityQueue = useRef<ActivityEvent[]>([]);
  const pending = useRef<AbortController | null>(null);
  const roundNumber = useRef(0);
  const [path, query] = route.split('?');
  const [, , section = 'gallery', id] = path.split('/');
  const version = new URLSearchParams(query).get('version');
  const entries = catalog.kind === 'ready' ? catalog.entries : [];
  const chosen = id && entries.find((entry) => entry.id === id && (version === null || version === entry.version));
  const daily = dailyArtwork(entries, today);
  const dailySave = daily && albumSaves(daily, 'solo', today);
  const dailyComplete = dailySave?.finished;
  const streak = streaks(progress, today);
  const others = session ? entries.filter((entry) => entry.id !== session.artwork.id) : [];
  const nextArtwork = others.find((entry) => !progress.completedArtworks.includes(entry.id) && !albumSaves(entry, 'solo').draft)
    ?? others.find((entry) => !albumSaves(entry, 'solo').draft) ?? others[0];
  const resumeNext = nextArtwork && albumSaves(nextArtwork, 'solo').draft;

  const flushActivity = useCallback((event?: ActivityEvent) => {
    if (event) activityQueue.current.push(event);
    const saved = saveProgressEvents(activityQueue.current);
    if (saved) {
      activityQueue.current = [];
      setProgress(saved);
    }
    setActivityFailed(!saved);
  }, []);

  useEffect(() => {
    // Recover when the app opens or the player leaves a round, even without queued activity.
    if (!session) flushActivity();
  }, [flushActivity, route, session]);

  function abandon() {
    pending.current?.abort();
    pending.current = null;
    setLoading(false);
    setSession(undefined);
    setFailure(undefined);
  }

  useEffect(() => {
    const onBack = () => { abandon(); setRoute(window.location.pathname + window.location.search); };
    window.addEventListener('popstate', onBack);
    return () => { window.removeEventListener('popstate', onBack); pending.current?.abort(); };
  }, []);

  useEffect(() => {
    let timer: number;
    const refreshDay = () => {
      window.clearTimeout(timer);
      setToday(jakartaDay());
      timer = window.setTimeout(refreshDay, 60_000 - Date.now() % 60_000);
    };
    const refreshProgress = (event: StorageEvent) => {
      if (event.key === null || event.key === progressKey || event.key.startsWith(dailySavePrefix)) setProgress(readDeviceProgress());
    };
    refreshDay();
    window.addEventListener('focus', refreshDay);
    document.addEventListener('visibilitychange', refreshDay);
    window.addEventListener('storage', refreshProgress);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refreshDay);
      document.removeEventListener('visibilitychange', refreshDay);
      window.removeEventListener('storage', refreshProgress);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setCatalog({ kind: 'loading' });
    loadArtworkPack(window.location.origin, timeout(controller.signal)).then((result) => {
      if (!controller.signal.aborted) setCatalog({ kind: 'ready', ...result });
    }).catch(() => {
      if (!controller.signal.aborted) setCatalog({ kind: 'error' });
    });
    return () => controller.abort();
  }, [revision]);

  function navigate(next: string) {
    abandon();
    if (next !== route) window.history.pushState(null, '', next);
    setRoute(next);
    window.scrollTo(0, 0);
  }

  function noteStart(artwork: Artwork, mode: RoundMode, start: StartKind) {
    if (mode !== 'smart-duel' && start !== 'view') {
      flushActivity({ type: 'start', artwork: artwork.id, day: jakartaDay(), fresh: start === 'fresh' });
    }
  }

  async function launch(entry: CatalogEntry, mode: RoundMode, start: StartKind = 'fresh', context: LaunchContext = {}) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setFailure(undefined);
    setLoading(true);
    try {
      const artwork = await loadArtworkPlayData(entry, window.location.origin, timeout(controller.signal), entries);
      if (pending.current !== controller || controller.signal.aborted) return;
      if (context.next && route !== previewUrl(entry)) {
        window.history.pushState(null, '', previewUrl(entry));
        setRoute(previewUrl(entry));
      }
      roundNumber.current += 1;
      setSession({ artwork, mode, start, number: roundNumber.current, dailyDay: context.dailyDay });
      noteStart(artwork, mode, start);
      window.scrollTo(0, 0);
    } catch {
      if (pending.current === controller && !controller.signal.aborted) setFailure({ entry, mode, start, context });
    } finally {
      if (pending.current === controller) { pending.current = null; setLoading(false); }
    }
  }

  function newRound() {
    if (!session || pending.current) return;
    roundNumber.current += 1;
    setSession({ ...session, start: 'fresh', number: roundNumber.current });
    noteStart(session.artwork, session.mode, 'fresh');
    window.scrollTo(0, 0);
  }

  const album = entries.filter((entry) => (['solo', 'studio'] as const).some((mode) => {
    const { draft, finished } = albumSaves(entry, mode);
    return draft || finished;
  }));
  const retry = () => setRevision((previous) => previous + 1);
  const galleryCard = (entry: CatalogEntry) => <button type="button" className="art-card" key={packKey(entry)} onClick={() => navigate(previewUrl(entry))}>
    <CardImage entry={entry} revision={revision} />
    <div className="card-label"><div><p className="eyebrow">{artworkDetails(entry)}</p><h2>{entry.title}</h2></div><ArrowRight size={20} aria-hidden="true" /></div>
  </button>;

  const status = catalog.kind === 'loading' ? <div className="state-panel" role="status">Loading artwork…</div>
    : catalog.kind === 'error' ? <div className="state-panel" role="alert"><h2>Couldn’t load the gallery</h2><button className="action" onClick={retry}>Retry catalog</button></div>
    : !entries.length ? <div className="state-panel"><h2>No artwork available</h2><p>There’s nothing to start yet.</p><button className="action" onClick={retry}>Retry catalog</button></div>
    : null;

  return <>
    <header className="site-header"><div className="site-bar">
      <a href="/" className="wordmark" onClick={(event) => { event.preventDefault(); navigate('/'); }}><span><Palette size={20} /></span> Color Duel</a>
      <nav aria-label="Main navigation">{sections.map(({ id: item, name, icon: Icon }) => <button type="button" key={item}
        aria-current={section === item || (section === 'play' && item === 'gallery') ? 'page' : undefined}
        onClick={() => navigate(`/app/${item}`)}><Icon size={17} />{name}</button>)}</nav>
    </div></header>
    <main className={session ? 'app-main playing' : 'app-main'}>
      {session ? <DuelGameScreen key={session.number} {...session} onReplay={newRound} onBack={abandon}
        onComplete={() => flushActivity(session.dailyDay ? { type: 'daily-saved', dailyDay: session.dailyDay }
          : { type: 'complete', artwork: session.artwork.id })}
        next={nextArtwork && { title: nextArtwork.title, loading, resume: Boolean(resumeNext),
          start: () => launch(nextArtwork, 'solo', resumeNext ? 'resume' : 'fresh', { next: true }) }} /> : <>
        {section === 'gallery' && <>
          <div className="hero"><p className="eyebrow"><Sparkles size={16} /> The Studio collection</p><h1>Find your<br />color.</h1><p>A little color, one region at a time. Play at your own pace or challenge the local bot.</p><div className="hero-motif" aria-hidden="true"><i /><i /><i /></div></div>
          <div className="section-heading"><h2>Gallery</h2><span>{entries.length} {entries.length === 1 ? 'artwork' : 'artworks'}</span></div>
          {status ?? <div className="card-grid">{entries.map(galleryCard)}</div>}
        </>}
        {section === 'arena' && <>
          <div className="section-intro"><p className="eyebrow"><Bot size={17} /> Offline competition</p><h1>Arena</h1><p>Race a clearly labeled local bot. Every duel starts with a blank board.</p></div>
          {status ?? <div className="mode-list">
            <button className="action primary" type="button" disabled={loading} onClick={() => launch(entries[0], 'smart-duel')}><Bot size={17} /> Quick Match</button>
            {entries.map((entry) => <button className="action" type="button" disabled={loading} key={packKey(entry)} onClick={() => launch(entry, 'smart-duel')}>Smart Duel · {entry.title}</button>)}
          </div>}
        </>}
        {section === 'daily' && <>
          <div className="section-intro"><p className="eyebrow"><CalendarDays size={17} /> <time dateTime={today}>{today}</time> · Jakarta time</p>
            <h1>Daily</h1><p>A short, untimed picture to color each day. The next Daily opens at midnight in Jakarta.</p></div>
          {status ?? (daily && <div className="preview" key={`${today}:${packKey(daily)}`}>
            <div className="preview-art"><CardImage entry={daily} revision={revision} /></div>
            <section className="preview-info daily-info"><p className="eyebrow">{artworkDetails(daily)}</p><h2>{daily.title}</h2>
              <p>Daily saves are separate from your Gallery pictures.</p>
              {dailyComplete ? <><p className="daily-complete">Today’s Daily is complete. Come back tomorrow for the next picture.</p>
                <div className="action-row">
                  <button className="action primary" disabled={loading} onClick={() => launch(daily, 'solo', 'view', { dailyDay: today })}>View Daily picture</button>
                  <button className="action" onClick={() => navigate('/app/gallery')}>Explore Gallery</button>
                </div></> : <button className="action primary" disabled={loading}
                onClick={() => launch(daily, 'solo', dailySave?.draft ? 'resume' : 'fresh', { dailyDay: today })}>{dailySave?.draft ? 'Resume Daily' : 'Start Daily'}</button>}
            </section>
          </div>)}
          <section className="state-panel progress-panel" aria-label="Progress on this device"><h2>On this device</h2>
            <dl>{[
              ['Daily streak', dayCount(streak.current)], ['Best streak', dayCount(streak.best)],
              ['Pictures completed', progress.completions], ['Different artworks completed', progress.completedArtworks.length],
              ['Next artwork starts', progress.secondStarts], ['Active days', progress.playDays.length],
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
            <p>No account, prizes or server tracking.</p>
          </section>
        </>}
        {section === 'album' && <><div className="section-intro"><p className="eyebrow"><Palette size={17} /> On this device</p><h1>Your album</h1><p>Only the regions you paint are saved. A bot never paints in your album.</p></div>
          {status ?? (album.length ? <div className="card-grid">{album.map(galleryCard)}</div> : <div className="state-panel"><h2>No saved artwork yet</h2><button className="action" onClick={() => navigate('/app/gallery')}>Open Gallery</button></div>)}
        </>}
        {section === 'play' && <>
          <button className="back-link" type="button" onClick={() => navigate('/app/gallery')}><ArrowLeft size={16} /> Back to Gallery</button>
          {status ?? (chosen ? <div className="preview" key={packKey(chosen)}>
            <div className="preview-art"><CardImage entry={chosen} revision={revision} /></div>
            <div className="preview-info"><p className="eyebrow"><Paintbrush size={17} /> {artworkDetails(chosen)}</p><h1>{chosen.title}</h1><p>Tap a number to choose a color, then tap a matching region.</p>
              <div className="mode-list">{(['solo', 'studio'] as const).map((mode) => {
                const { draft, finished } = albumSaves(chosen, mode);
                const saved = draft || finished;
                const name = mode === 'solo' ? 'Solo' : 'Studio';
                return <div key={mode} className="mode-option"><h2>{name}</h2><p>{mode === 'solo' ? 'Color by number without a timer.' : 'Paint freely with any color.'}</p>
                  <div className="action-row">
                    {finished && <button className="action primary" disabled={loading} onClick={() => launch(chosen, mode, 'view')}>View finished {name}</button>}
                    {draft && <button className="action primary" disabled={loading} onClick={() => launch(chosen, mode, 'resume')}>Resume {name}</button>}
                    <button className={saved ? 'action' : 'action primary'} disabled={loading} onClick={() => launch(chosen, mode)}>{saved ? `New ${name}` : `Start ${name}`}</button>
                  </div></div>;
              })}
              <button className="action" disabled={loading} onClick={() => launch(chosen, 'smart-duel')}><Bot size={17} /> Start Smart Duel</button>
            </div></div>
          </div> : <div className="state-panel"><h2>Artwork not found</h2><p>This artwork or version isn’t listed.</p></div>)}
        </>}
        {!['gallery', 'arena', 'daily', 'album', 'play'].includes(section) && <div className="state-panel"><h1>Page not found</h1><button className="action" onClick={() => navigate('/')}>Back to Gallery</button></div>}
        {catalog.kind === 'ready' && catalog.discarded > 0 && entries.length > 0 && <p className="inline-note" role="status">Some catalog entries are unavailable.</p>}
      </>}
      {loading && <p className="inline-note" role="status">Preparing the artwork… <button className="back-link" onClick={() => {
        pending.current?.abort(); pending.current = null; setLoading(false);
      }}>Cancel</button></p>}
      {failure && <div className="state-panel" role="alert"><h2>Couldn’t open this artwork</h2><p>The pack is missing or no longer matches the catalog.</p><button className="action" onClick={() => launch(failure.entry, failure.mode, failure.start, failure.context)}>Retry artwork</button></div>}
      {activityFailed && <div className="state-panel" role="alert"><p>Activity not saved — device storage is unavailable.</p><button className="action" onClick={() => flushActivity()}>Retry activity save</button></div>}
    </main>
  </>;
}
