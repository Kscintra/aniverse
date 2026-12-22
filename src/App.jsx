import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HOME_SECTIONS, fetchList, titleOf, stripHtml, scoreText } from './lib/anilist.js';
import { supabase, supabaseEnabled } from './lib/supabaseClient.js';
import {
  loadLocalEntries, saveLocalEntries, loadLocalProfile, saveLocalProfile,
  fetchRemoteEntries, upsertRemoteEntry, deleteRemoteEntry,
  fetchRemoteProfile, saveRemoteProfile,
} from './lib/store.js';
import { SectionRow, SkeletonRow, ErrorBox, GenreChips } from './components/Card.jsx';
import Detail from './components/Detail.jsx';
import Episodes from './components/Episodes.jsx';
import Search from './components/Search.jsx';
import MyList from './components/MyList.jsx';
import Auth from './components/Auth.jsx';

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
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user || null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });
    return () => listener.subscription.unsubscribe();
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

  const go = (name, extra = {}) => {
    setView({ name, ...extra });
    window.scrollTo({ top: 0 });
  };
  const openDetail = (id) => go('detail', { id });
  const openEpisodes = (media) => go('episodes', { media });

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
        {view.name === 'home' && (
          <Home
            entries={entries}
            onOpen={openDetail}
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

function Home({ entries, onOpen, onToggleFavorite, onGoSearch }) {
  const [sections, setSections] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    Promise.allSettled(
      HOME_SECTIONS.map((section) =>
        fetchList({ ...section.variables, perPage: 18 }).then(({ items }) => [section.key, items])
      )
    ).then((results) => {
      if (!alive) return;
      const loaded = {};
      let firstError = '';
      for (const result of results) {
        if (result.status === 'fulfilled') loaded[result.value[0]] = result.value[1];
        else if (!firstError) firstError = result.reason?.message || 'Erro ao carregar o catálogo.';
      }
      setSections(loaded);
      if (!Object.keys(loaded).length) setError(firstError);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [reloadKey]);

  const hero = useMemo(() => {
    const popular = sections.popular || [];
    return popular.find((m) => m.bannerImage) || popular[0] || null;
  }, [sections]);

  if (loading) {
    return (
      <div aria-busy="true">
        <div className="skeleton h-[52vh] min-h-[340px] w-full" />
        {HOME_SECTIONS.slice(0, 3).map((section) => (
          <div key={section.key} className="mt-8">
            <div className="skeleton mx-4 h-6 w-56 rounded sm:mx-8" />
            <div className="mt-3"><SkeletonRow /></div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="pt-6">
        <ErrorBox message={error} onRetry={() => setReloadKey((k) => k + 1)} />
      </div>
    );
  }

  return (
    <div>
      {hero && (
        <section className="relative overflow-hidden">
          <img
            src={hero.bannerImage || hero.coverImage?.extraLarge}
            alt=""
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
              <p className="mt-3 line-clamp-3 max-w-2xl leading-relaxed text-gray-200">
                {stripHtml(hero.description)}
              </p>
              <div className="mt-4 hidden sm:block">
                <GenreChips genres={hero.genres?.slice(0, 4)} />
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onOpen(hero.id)}
                  className="rounded-full bg-gradient-to-r from-neon to-neon2 px-7 py-3.5 font-extrabold text-white shadow-glow transition hover:opacity-90"
                >
                  Ver detalhes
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

      {HOME_SECTIONS.map((section) => (
        <SectionRow
          key={section.key}
          title={section.title}
          items={sections[section.key]}
          entries={entries}
          onOpen={onOpen}
          onToggleFavorite={onToggleFavorite}
        />
      ))}
    </div>
  );
}
