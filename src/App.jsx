import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HOME_SECTIONS, fetchList, fetchDetail, fetchByIds, titleOf, stripHtml, scoreText } from './lib/anilist.js';
import { getSupabase, supabaseEnabled } from './lib/supabaseClient.js';
import {
  loadLocalEntries, saveLocalEntries, loadLocalProfile, saveLocalProfile,
  fetchRemoteEntries, upsertRemoteEntry, deleteRemoteEntry,
  fetchRemoteProfile, saveRemoteProfile,
} from './lib/store.js';
import { SectionRow, SkeletonRow, ErrorBox, GenreChips } from './components/Card.jsx';
// Telas pesadas fora do pacote inicial: só baixam quando o usuário abre.
// A home (primeira tela no celular) fica leve.
const Detail = lazy(() => import('./components/Detail.jsx'));
const Episodes = lazy(() => import('./components/Episodes.jsx'));
const Search = lazy(() => import('./components/Search.jsx'));
const MyList = lazy(() => import('./components/MyList.jsx'));
const Auth = lazy(() => import('./components/Auth.jsx'));

function ScreenFallback() {
  return (
    <div className="px-4 pt-6 sm:px-8" aria-busy="true" aria-label="Carregando tela">
      <div className="skeleton h-48 rounded-3xl sm:h-64" />
      <div className="skeleton mt-6 h-7 w-2/3 rounded" />
      <div className="skeleton mt-3 h-4 w-full rounded" />
      <div className="skeleton mt-2 h-4 w-5/6 rounded" />
    </div>
  );
}

const NAV = [
  { key: 'home', label: 'Início', icon: '🏠' },
  { key: 'search', label: 'Buscar', icon: '🔎' },
  { key: 'list', label: 'Minha Lista', icon: '❤️' },
  { key: 'profile', label: 'Perfil', icon: '👤' },
];

export default function App() {
  const [view, setView] = useState({ name: 'home' });
  const [entries, setEntries] = useState(() => (supabaseEnabled ? {} : loadLocalEntries()));
  const [profile, setProfile] = useState(() => (supabaseEnabled ? { displayName: '', avatarUrl: '' } : loadLocalProfile()));
  const [user, setUser] = useState(null);
  const [toast, setToast] = useState('');
  const [installPrompt, setInstallPrompt] = useState(null);
  const toastTimer = useRef(null);

  const showToast = useCallback((text) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3200);
  }, []);

  // PWA: guarda o convite de instalação do navegador.
  useEffect(() => {
    const handler = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) {
      showToast('No iPhone: Compartilhar → Adicionar à Tela de Início. No Android: menu do navegador → Instalar app.');
      return;
    }
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    setInstallPrompt(null);
  };

  // Supabase Auth: sessão atual + mudanças (login/logout/recuperação).
  useEffect(() => {
    if (!supabaseEnabled) return undefined;
    let alive = true;
    let subscription = null;
    // Adia a biblioteca do Supabase para depois da primeira pintura da home.
    const start = () => {
      getSupabase().then((supabase) => {
        if (!alive || !supabase) return;
        supabase.auth.getSession().then(({ data }) => {
          if (alive) setUser(data.session?.user || null);
        });
        const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
          if (alive) setUser(session?.user || null);
        });
        subscription = listener.subscription;
      }).catch(() => { /* sem sessão: catálogo continua aberto */ });
    };
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(start, { timeout: 2500 })
      : window.setTimeout(start, 800);
    return () => {
      alive = false;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      subscription?.unsubscribe();
    };
  }, []);

  // Ao logar, carrega lista e perfil da conta; ao sair, limpa a tela.
  useEffect(() => {
    if (!supabaseEnabled) return undefined;
    if (!user) {
      setEntries({});
      return undefined;
    }
    let alive = true;
    Promise.all([fetchRemoteEntries(user.id), fetchRemoteProfile(user.id)])
      .then(([remoteEntries, remoteProfile]) => {
        if (!alive) return;
        setEntries(remoteEntries);
        setProfile(remoteProfile);
      })
      .catch(() => showToast('Não consegui carregar sua lista da conta agora.'));
    return () => { alive = false; };
  }, [user, showToast]);

  const go = useCallback((name, extra = {}) => {
    setView({ name, ...extra });
    window.scrollTo({ top: 0 });
  }, []);
  const openDetail = useCallback((id) => go('detail', { id }), [go]);
  const openEpisodes = useCallback((media) => go('episodes', { media }), [go]);

  const canSave = () => {
    if (supabaseEnabled && !user) {
      showToast('Entre na sua conta para salvar favoritos, lista e progresso.');
      go('profile');
      return false;
    }
    return true;
  };

  const persistEntry = async (entry) => {
    if (supabaseEnabled) {
      await upsertRemoteEntry(user.id, entry);
    }
  };

  const updateEntry = (media, patch, successText) => {
    if (!canSave()) return;
    const current = entries[media.id] || {
      media_id: media.id,
      title: titleOf(media),
      cover: media.coverImage?.extraLarge || media.coverImage?.large || '',
      status: null,
      favorite: false,
      progress: 0,
      total_episodes: media.episodes ?? null,
    };
    const next = {
      ...current,
      title: titleOf(media) || current.title,
      cover: media.coverImage?.extraLarge || media.coverImage?.large || current.cover,
      total_episodes: media.episodes ?? current.total_episodes ?? null,
      ...patch,
      updated_at: new Date().toISOString(),
    };
    const nextEntries = { ...entries, [media.id]: next };
    setEntries(nextEntries);
    if (!supabaseEnabled) saveLocalEntries(nextEntries);
    persistEntry(next).catch(() => showToast('Salvei na tela, mas a sincronização falhou. Tente de novo.'));
    if (successText) showToast(successText);
  };

  const toggleFavorite = (media) => {
    const isFavorite = entries[media.id]?.favorite;
    updateEntry(
      media,
      { favorite: !isFavorite },
      isFavorite ? 'Removido dos favoritos.' : '❤️ Adicionado aos favoritos!'
    );
  };

  const setStatus = (media, status) => {
    const patch = { status };
    if (status === 'completed' && media.episodes) patch.progress = media.episodes;
    if (status === 'watching' && !entries[media.id]?.progress) patch.progress = entries[media.id]?.progress || 0;
    const labels = {
      watching: '🔄 Marcado como “Estou assistindo”.',
      planning: '📺 Adicionado em “Quero assistir”.',
      completed: '✅ Marcado como assistido. Parabéns!',
      paused: '⏸️ Pausado na sua lista.',
      dropped: '🗑️ Movido para abandonados.',
    };
    updateEntry(media, patch, labels[status]);
  };

  const setProgress = (media, progress, total) => {
    const patch = { progress: Math.max(0, progress) };
    if (total && progress >= total) patch.status = 'completed';
    else if (progress > 0) patch.status = 'watching';
    if (total) patch.total_episodes = total;
    updateEntry(
      media,
      patch,
      total && progress >= total
        ? '🎉 Anime concluído!'
        : progress > 0
          ? `Episódio ${progress} marcado como assistido.`
          : 'Progresso zerado.'
    );
  };

  const removeEntry = (entry) => {
    if (!canSave()) return;
    const nextEntries = { ...entries };
    delete nextEntries[entry.media_id];
    setEntries(nextEntries);
    if (!supabaseEnabled) saveLocalEntries(nextEntries);
    if (supabaseEnabled) {
      deleteRemoteEntry(user.id, entry.media_id).catch(() =>
        showToast('Removi da tela, mas a sincronização falhou. Tente de novo.')
      );
    }
    showToast('Removido da sua lista.');
  };

  const saveProfile = async (nextProfile) => {
    setProfile(nextProfile);
    if (supabaseEnabled) {
      if (!user) throw new Error('Entre na sua conta para salvar o perfil.');
      await saveRemoteProfile(user.id, nextProfile);
    } else {
      saveLocalProfile(nextProfile);
    }
  };

  const activeNav = ['detail', 'episodes'].includes(view.name) ? 'home' : view.name;

  return (
    <div className="min-h-screen bg-ink pb-24 text-gray-50 md:pb-0">
      <header className="sticky top-0 z-40 border-b border-line bg-ink/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-8">
          <button type="button" onClick={() => go('home')} className="flex items-center gap-2.5">
            <img src="/icons/icon-192.png" alt="" className="h-9 w-9 rounded-xl" />
            <span className="text-xl font-black tracking-tight">
              Ani<span className="bg-gradient-to-r from-neon to-neon2 bg-clip-text text-transparent">Verse</span>
            </span>
          </button>
          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Navegação principal">
            {NAV.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => go(item.key)}
                className={`rounded-full px-4 py-2 text-sm font-bold transition ${
                  activeNav === item.key ? 'bg-white/10 text-white' : 'text-mut hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstall}
                className="hidden rounded-full border border-neon/50 px-4 py-2 text-sm font-bold text-purple-200 transition hover:bg-neon/20 sm:block"
              >
                📲 Instalar app
              </button>
            )}
            <button
              type="button"
              onClick={() => go('profile')}
              className="flex items-center gap-2 rounded-full border border-line bg-panel2 py-1.5 pl-1.5 pr-3 text-sm font-bold transition hover:border-neon/60"
            >
              {profile.avatarUrl ? (
                <img src={profile.avatarUrl} alt="" className="h-7 w-7 rounded-full object-cover" />
              ) : (
                <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-neon to-neon2 text-xs font-black text-white">
                  {(profile.displayName || user?.email || 'A')[0].toUpperCase()}
                </span>
              )}
              <span className="hidden max-w-[120px] truncate sm:block">
                {profile.displayName || (user ? 'Minha conta' : supabaseEnabled ? 'Entrar' : 'Perfil')}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main>
        <Suspense fallback={<ScreenFallback />}>
        {view.name === 'home' && (
          <Home
            entries={entries}
            onOpen={openDetail}
            onOpenEpisodes={openEpisodes}
            onToggleFavorite={toggleFavorite}
            onGoSearch={() => go('search')}
          />
        )}
        {view.name === 'search' && (
          <Search entries={entries} onOpen={openDetail} onToggleFavorite={toggleFavorite} />
        )}
        {view.name === 'detail' && (
          <Detail
            id={view.id}
            entry={entries[view.id]}
            entries={entries}
            onBack={() => go('home')}
            onOpen={openDetail}
            onToggleFavorite={toggleFavorite}
            onSetStatus={setStatus}
            onOpenEpisodes={openEpisodes}
          />
        )}
        {view.name === 'episodes' && view.media && (
          <Episodes
            media={view.media}
            entry={entries[view.media.id]}
            onBack={() => openDetail(view.media.id)}
            onOpenDetail={openDetail}
            onSetProgress={setProgress}
          />
        )}
        {view.name === 'list' && (
          <MyList
            entries={entries}
            onOpen={openDetail}
            onOpenEpisodes={openEpisodes}
            onRemove={removeEntry}
            onGoCatalog={() => go('search')}
          />
        )}
        {view.name === 'profile' && (
          <Auth
            supabaseEnabled={supabaseEnabled}
            user={user}
            profile={profile}
            onSaveProfile={saveProfile}
            onInstall={handleInstall}
            canInstall={Boolean(installPrompt)}
          />
        )}
        </Suspense>
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-10 pt-4 text-center text-xs leading-relaxed text-mut sm:px-8">
        <p>
          AniVerse — catálogo, lista e progresso com dados reais da{' '}
          <a className="font-bold text-purple-300 underline-offset-4 hover:underline" href="https://anilist.co" target="_blank" rel="noreferrer">
            AniList
          </a>
          . Capas, sinopses e trailers pertencem aos seus respectivos donos.
        </p>
        <p className="mt-1">Sem streaming pirata: aqui você descobre, organiza e acompanha. Assistir é nos serviços oficiais.</p>
      </footer>

      {/* Menu inferior mobile, estilo aplicativo */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        aria-label="Navegação do aplicativo"
      >
        <div className="grid grid-cols-4">
          {NAV.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => go(item.key)}
              aria-current={activeNav === item.key ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-bold transition ${
                activeNav === item.key ? 'text-white' : 'text-mut'
              }`}
            >
              <span className={`text-xl leading-none ${activeNav === item.key ? 'drop-shadow-[0_0_8px_rgba(168,85,247,0.9)]' : ''}`}>
                {item.icon}
              </span>
              {item.label}
            </button>
          ))}
        </div>
      </nav>

      {toast && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 animate-pop rounded-2xl border border-neon/40 bg-panel2 px-5 py-3.5 text-center text-sm font-bold shadow-glow md:bottom-8"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

function Home({ entries, onOpen, onOpenEpisodes, onToggleFavorite, onGoSearch }) {
  const [sections, setSections] = useState({});
  const [failed, setFailed] = useState(0);
  const [settled, setSettled] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [heroSynopsis, setHeroSynopsis] = useState('');
  const [upcoming, setUpcoming] = useState([]);

  // Carregamento progressivo: banner + primeiras trilhas primeiro, o resto
  // logo depois. Cada seção aparece assim que chega, sem esperar todas.
  useEffect(() => {
    let alive = true;
    setSections({});
    setFailed(0);
    setSettled(0);
    const load = (section) =>
      fetchList({ ...section.variables, perPage: 12 })
        .then(({ items }) => {
          if (alive) setSections((prev) => ({ ...prev, [section.key]: items }));
        })
        .catch(() => { if (alive) setFailed((n) => n + 1); })
        .finally(() => { if (alive) setSettled((n) => n + 1); });

    const primary = HOME_SECTIONS.slice(0, 3);
    const secondary = HOME_SECTIONS.slice(3);
    primary.forEach(load);
    const timer = window.setTimeout(() => secondary.forEach(load), 700);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [reloadKey]);

  const hero = useMemo(() => {
    const popular = sections.popular || [];
    return popular.find((m) => m.bannerImage) || popular[0] || null;
  }, [sections]);

  // A lista não traz sinopse (payload leve); busca só a do destaque, com cache.
  useEffect(() => {
    if (!hero?.id) return undefined;
    let alive = true;
    fetchDetail(hero.id)
      .then((detail) => { if (alive) setHeroSynopsis(stripHtml(detail?.description)); })
      .catch(() => { if (alive) setHeroSynopsis(''); });
    return () => { alive = false; };
  }, [hero?.id]);

  // Continuar assistindo: direto da lista/progresso, sem requisição nova.
  const continueWatching = useMemo(
    () =>
      Object.values(entries)
        .filter((e) => e.status === 'watching' || (e.progress > 0 && e.status !== 'completed' && e.status !== 'dropped'))
        .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')))
        .slice(0, 12),
    [entries]
  );
  const watchingIdsKey = continueWatching.map((e) => e.media_id).join(',');

  // Calendário leve: próximos episódios de quem está assistindo (1 consulta, cacheada).
  useEffect(() => {
    if (!watchingIdsKey) { setUpcoming([]); return undefined; }
    let alive = true;
    fetchByIds(watchingIdsKey.split(',').map(Number))
      .then((items) => {
        if (!alive) return;
        setUpcoming(
          items
            .filter((m) => m.nextAiringEpisode?.airingAt)
            .sort((a, b) => a.nextAiringEpisode.airingAt - b.nextAiringEpisode.airingAt)
            .slice(0, 5)
        );
      })
      .catch(() => { if (alive) setUpcoming([]); });
    return () => { alive = false; };
  }, [watchingIdsKey]);

  const allFailed = settled >= HOME_SECTIONS.length && !Object.keys(sections).length;
  const firstLoading = !hero && settled < 3;

  if (allFailed) {
    return (
      <div className="pt-6">
        <ErrorBox
          message="A AniList não respondeu agora. Confira sua internet e tente de novo."
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      </div>
    );
  }

  return (
    <div>
      {firstLoading ? (
        <div aria-busy="true">
          <div className="skeleton h-[52vh] min-h-[340px] w-full" />
          <div className="mt-8">
            <div className="skeleton mx-4 h-6 w-56 rounded sm:mx-8" />
            <div className="mt-3"><SkeletonRow /></div>
          </div>
        </div>
      ) : hero && (
        <section className="relative overflow-hidden">
          <img
            src={hero.bannerImage || hero.coverImage?.large}
            alt=""
            decoding="async"
            fetchpriority="high"
            className="h-[56vh] min-h-[380px] w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/45 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-ink/85 via-ink/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0">
            <div className="mx-auto max-w-7xl animate-fadeUp px-4 pb-8 sm:px-8">
              <p className="text-xs font-black uppercase tracking-[0.2em] text-neon2">Em destaque</p>
              <h1 className="mt-2 max-w-2xl text-4xl font-black leading-none tracking-tight sm:text-6xl">
                {titleOf(hero)}
              </h1>
              <p className="mt-3 flex flex-wrap items-center gap-3 text-sm font-bold">
                <span className="text-amber-300">⭐ {scoreText(hero)}</span>
                {hero.seasonYear && <span>{hero.seasonYear}</span>}
                {hero.episodes && <span>{hero.episodes} episódios</span>}
              </p>
              {heroSynopsis && (
                <p className="mt-3 line-clamp-3 max-w-2xl leading-relaxed text-gray-200">
                  {heroSynopsis}
                </p>
              )}
              <div className="mt-4 hidden sm:block">
                <GenreChips genres={hero.genres?.slice(0, 4)} />
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onOpen(hero.id)}
                  className="rounded-full bg-gradient-to-r from-neon to-neon2 px-7 py-3.5 font-extrabold text-white shadow-glow transition hover:opacity-90"
                >
                  ▶ Ver detalhes e player
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(hero)}
                  className="rounded-full border border-white/30 bg-black/40 px-7 py-3.5 font-extrabold text-white backdrop-blur transition hover:border-rose-400"
                >
                  {entries[hero.id]?.favorite ? '❤️ Nos favoritos' : '🤍 Adicionar aos favoritos'}
                </button>
                <button
                  type="button"
                  onClick={onGoSearch}
                  className="rounded-full border border-white/30 bg-black/40 px-7 py-3.5 font-extrabold text-white backdrop-blur transition hover:border-neon2"
                >
                  🔎 Buscar anime
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {continueWatching.length > 0 && (
        <section className="mt-8 animate-fadeUp" aria-label="Continuar assistindo">
          <h2 className="px-4 text-lg font-extrabold tracking-tight sm:px-8 sm:text-xl">
            ▶️ Continuar assistindo
          </h2>
          <div className="no-scrollbar mt-3 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:px-8">
            {continueWatching.map((entry) => {
              const total = entry.total_episodes;
              const percent = total ? Math.min(100, Math.round(((entry.progress || 0) / total) * 100)) : 0;
              return (
                <article key={entry.media_id} className="w-[220px] shrink-0 snap-start">
                  <button
                    type="button"
                    onClick={() => onOpen(entry.media_id)}
                    className="group block w-full text-left"
                    aria-label={`Continuar ${entry.title}`}
                  >
                    <span className="relative block overflow-hidden rounded-2xl border border-line bg-panel shadow-card">
                      {entry.cover && (
                        <img
                          src={entry.cover}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          width="220"
                          height="124"
                          className="aspect-video w-full object-cover object-top transition duration-500 group-hover:scale-105"
                        />
                      )}
                      <span className="absolute inset-0 grid place-items-center bg-black/25">
                        <span className="grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-neon to-neon2 text-lg text-white shadow-glow">
                          ▶
                        </span>
                      </span>
                      {total > 0 && (
                        <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/60">
                          <span className="block h-full bg-gradient-to-r from-neon to-neon2" style={{ width: `${percent}%` }} />
                        </span>
                      )}
                    </span>
                    <span className="mt-2 line-clamp-1 block text-sm font-bold text-gray-50">{entry.title}</span>
                    <span className="text-xs font-semibold text-sky-300">
                      {entry.progress > 0
                        ? `Parou no episódio ${entry.progress}${total ? ` de ${total}` : ''} · próximo: ${entry.progress + 1}`
                        : 'Começar agora'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenEpisodes({
                        id: entry.media_id,
                        title: { romaji: entry.title },
                        coverImage: { large: entry.cover },
                        episodes: total,
                      })
                    }
                    className="mt-1.5 text-xs font-extrabold text-neon2 hover:underline"
                  >
                    ✓ Marcar episódio assistido
                  </button>
                </article>
              );
            })}
          </div>

          {upcoming.length > 0 && (
            <div className="mx-4 mt-4 rounded-3xl border border-neon/30 bg-neon/10 p-4 sm:mx-8 sm:p-5">
              <h3 className="font-extrabold">📅 Próximos episódios</h3>
              <ul className="mt-3 space-y-2">
                {upcoming.map((media) => (
                  <li key={media.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(media.id)}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl bg-black/30 px-4 py-3 text-left transition hover:bg-black/50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-bold">{titleOf(media)}</span>
                        <span className="block text-xs text-purple-200">
                          Episódio {media.nextAiringEpisode.episode}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-bold text-sky-300">
                        {new Date(media.nextAiringEpisode.airingAt * 1000).toLocaleString('pt-BR', {
                          weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
                        })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {HOME_SECTIONS.map((section) =>
        sections[section.key] ? (
          <SectionRow
            key={section.key}
            title={section.title}
            items={sections[section.key]}
            entries={entries}
            onOpen={onOpen}
            onToggleFavorite={onToggleFavorite}
          />
        ) : settled < HOME_SECTIONS.length ? (
          <div key={section.key} className="mt-8" aria-hidden="true">
            <div className="skeleton mx-4 h-6 w-56 rounded sm:mx-8" />
            <div className="mt-3"><SkeletonRow /></div>
          </div>
        ) : null
      )}

      {failed > 0 && Object.keys(sections).length > 0 && (
        <p className="px-4 pt-6 text-center text-sm text-mut sm:px-8">
          Algumas seções não carregaram agora (limite da AniList).{' '}
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="font-extrabold text-neon2 hover:underline">
            Tentar de novo
          </button>
        </p>
      )}
    </div>
  );
}
