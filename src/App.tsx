import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Bot, CalendarDays, Images, Paintbrush, Palette, Sparkles } from 'lucide-react';
import type { CatalogEntry } from '../contracts/pack';
import { DuelGameScreen, type StartKind } from './components/duel/DuelGameScreen';
import type { RoundMode } from './game/round';
import { loadArtworkPack, loadArtworkPlayData } from './lib/artworkRepository';
import { albumSaves } from './platform/album';
import type { Artwork } from './types/game';

const sections = [
  { id: 'gallery', name: 'Gallery', icon: Images }, { id: 'arena', name: 'Arena', icon: Bot },
  { id: 'daily', name: 'Daily', icon: CalendarDays }, { id: 'album', name: 'Album', icon: Palette },
] as const;

type Catalog = { kind: 'loading' | 'error' } | { kind: 'ready'; entries: CatalogEntry[]; discarded: number };
type Session = { artwork: Artwork; mode: RoundMode; start: StartKind; number: number };
const packKey = (entry: CatalogEntry) => `${entry.id}/${entry.version}`;
const previewUrl = (entry: CatalogEntry) => `/app/play/${entry.id}?version=${entry.version}`;
const timeout = (signal: AbortSignal) => AbortSignal.any([signal, AbortSignal.timeout(12_000)]);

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
  const [failure, setFailure] = useState<{ entry: CatalogEntry; mode: RoundMode; start: StartKind }>();
  const pending = useRef<AbortController | null>(null);
  const roundNumber = useRef(0);
  const [path, query] = route.split('?');
  const [, , section = 'gallery', id] = path.split('/');
  const version = new URLSearchParams(query).get('version');
  const entries = catalog.kind === 'ready' ? catalog.entries : [];
  const chosen = id && entries.find((entry) => entry.id === id && (version === null || version === entry.version));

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

  async function launch(entry: CatalogEntry, mode: RoundMode, start: StartKind = 'fresh') {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setFailure(undefined);
    setLoading(true);
    try {
      const artwork = await loadArtworkPlayData(entry, window.location.origin, timeout(controller.signal), entries);
      if (pending.current !== controller || controller.signal.aborted) return;
      roundNumber.current += 1;
      setSession({ artwork, mode, start, number: roundNumber.current });
      window.scrollTo(0, 0);
    } catch {
      if (pending.current === controller && !controller.signal.aborted) setFailure({ entry, mode, start });
    } finally {
      if (pending.current === controller) { pending.current = null; setLoading(false); }
    }
  }

  function newRound() {
    if (!session) return;
    roundNumber.current += 1;
    setSession({ ...session, start: 'fresh', number: roundNumber.current });
    window.scrollTo(0, 0);
  }

  const album = entries.filter((entry) => (['solo', 'studio'] as const).some((mode) => {
    const { draft, finished } = albumSaves(entry, mode);
    return draft || finished;
  }));
  const retry = () => setRevision((previous) => previous + 1);
  const galleryCard = (entry: CatalogEntry) => <button type="button" className="art-card" key={packKey(entry)} onClick={() => navigate(previewUrl(entry))}>
    <CardImage entry={entry} revision={revision} />
    <div className="card-label"><div><p className="eyebrow">{entry.regionCount} regions · {entry.paletteCount} colors</p><h2>{entry.title}</h2></div><ArrowRight size={20} /></div>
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
      {session ? <DuelGameScreen key={session.number} {...session} onReplay={newRound} onBack={abandon} /> : <>
        {section === 'gallery' && <>
          <div className="hero"><p className="eyebrow"><Sparkles size={16} /> The starter collection</p><h1>Find your<br />color.</h1><p>A little color, one region at a time. Play at your own pace or challenge the local bot.</p><div className="hero-motif" aria-hidden="true"><i /><i /><i /></div></div>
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
        {section === 'daily' && <div className="section-intro"><p className="eyebrow"><CalendarDays size={17} /> Practice first</p><h1>Daily</h1><p>No daily challenge is scheduled. The starter art is available for practice when the gallery loads.</p><button className="action" onClick={() => navigate('/app/gallery')}>Back to Gallery</button></div>}
        {section === 'album' && <><div className="section-intro"><p className="eyebrow"><Palette size={17} /> On this device</p><h1>Your album</h1><p>Only the regions you paint are saved. A bot never paints in your album.</p></div>
          {status ?? (album.length ? <div className="card-grid">{album.map(galleryCard)}</div> : <div className="state-panel"><h2>No saved artwork yet</h2><button className="action" onClick={() => navigate('/app/gallery')}>Open Gallery</button></div>)}
        </>}
        {section === 'play' && <>
          <button className="back-link" type="button" onClick={() => navigate('/app/gallery')}><ArrowLeft size={16} /> Back to Gallery</button>
          {status ?? (chosen ? <div className="preview" key={packKey(chosen)}>
            <div className="preview-art"><CardImage entry={chosen} revision={revision} /></div>
            <div className="preview-info"><p className="eyebrow"><Paintbrush size={17} /> {chosen.regionCount} regions · {chosen.paletteCount} colors</p><h1>{chosen.title}</h1><p>Tap a number to choose a color, then tap a matching region.</p>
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
        {loading && <p className="inline-note" role="status">Preparing the artwork… <button className="back-link" onClick={abandon}>Cancel</button></p>}
        {failure && <div className="state-panel" role="alert"><h2>Couldn’t open this artwork</h2><p>The pack is missing or no longer matches the catalog.</p><button className="action" onClick={() => launch(failure.entry, failure.mode, failure.start)}>Retry artwork</button></div>}
      </>}
    </main>
  </>;
}
