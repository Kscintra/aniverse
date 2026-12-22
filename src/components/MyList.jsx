import React, { useEffect, useMemo, useState } from 'react';
import { fetchByIds, titleOf } from '../lib/anilist.js';
import { LIST_STATUSES, statusLabel } from '../lib/store.js';

function entryMedia(entry) {
  return {
    id: entry.media_id,
    title: { romaji: entry.title },
    coverImage: { large: entry.cover, extraLarge: entry.cover },
    episodes: entry.total_episodes,
  };
}

export default function MyList({ entries, onOpen, onOpenEpisodes, onRemove, onGoCatalog }) {
  const [tab, setTab] = useState('watching');
  const [upcoming, setUpcoming] = useState([]);

  const list = useMemo(() => Object.values(entries), [entries]);
  const favorites = list.filter((e) => e.favorite);
  const byStatus = (status) => list.filter((e) => e.status === status);
  const totalEpisodes = list.reduce((sum, e) => sum + (e.progress || 0), 0);
  const approxHours = Math.round((totalEpisodes * 24) / 60);

  const visible = tab === 'favorites' ? favorites : byStatus(tab);

  // Próximos episódios dos animes em "Assistindo" (dados AniList).
  useEffect(() => {
    const watchingIds = byStatus('watching').map((e) => e.media_id);
    if (!watchingIds.length) {
      setUpcoming([]);
      return undefined;
    }
    let alive = true;
    fetchByIds(watchingIds)
      .then((items) => {
        if (!alive) return;
        const next = items
          .filter((m) => m.nextAiringEpisode?.airingAt)
          .sort((a, b) => a.nextAiringEpisode.airingAt - b.nextAiringEpisode.airingAt);
        setUpcoming(next);
      })
      .catch(() => { if (alive) setUpcoming([]); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  const stats = [
    ['📺 Animes na lista', list.filter((e) => e.status).length],
    ['❤️ Favoritos', favorites.length],
    ['✅ Concluídos', byStatus('completed').length],
    ['▶️ Episódios assistidos', totalEpisodes],
    ['⏱️ Tempo estimado', approxHours ? `≈ ${approxHours} h` : '—'],
  ];

  return (
    <div className="mx-auto max-w-6xl animate-fadeUp px-4 pb-12 pt-6 sm:px-8">
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">❤️ Minha Lista</h1>

      <section aria-label="Seu painel" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-line bg-panel p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-mut">{label}</p>
            <p className="mt-1 text-2xl font-black">{value}</p>
          </div>
        ))}
      </section>

      {upcoming.length > 0 && (
        <section className="mt-6 rounded-3xl border border-neon/30 bg-neon/10 p-4 sm:p-5">
          <h2 className="font-extrabold">🔔 Próximos episódios de quem você está assistindo</h2>
          <ul className="mt-3 space-y-2">
            {upcoming.slice(0, 5).map((media) => (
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
                      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
                    })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Categorias da lista">
        {LIST_STATUSES.map((status) => (
          <button
            key={status.key}
            type="button"
            role="tab"
            aria-selected={tab === status.key}
            onClick={() => setTab(status.key)}
            className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-bold transition ${
              tab === status.key
                ? 'bg-gradient-to-r from-neon to-neon2 text-white shadow-glow'
                : 'border border-line bg-panel2 text-gray-200 hover:border-neon/60'
            }`}
          >
            {status.icon} {status.label} ({byStatus(status.key).length})
          </button>
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'favorites'}
          onClick={() => setTab('favorites')}
          className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-bold transition ${
            tab === 'favorites'
              ? 'bg-rose-500 text-white'
              : 'border border-line bg-panel2 text-gray-200 hover:border-rose-400/60'
          }`}
        >
          ❤️ Favoritos ({favorites.length})
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-line bg-panel p-8 text-center">
          <p className="text-4xl">🍿</p>
          <p className="mt-3 font-bold">
            {tab === 'favorites'
              ? 'Nenhum favorito ainda.'
              : `Nada em “${statusLabel(tab)}” ainda.`}
          </p>
          <p className="mt-1 text-sm text-mut">Explore o catálogo e monte sua lista.</p>
          <button
            type="button"
            onClick={onGoCatalog}
            className="mt-4 rounded-full bg-gradient-to-r from-neon to-neon2 px-6 py-3 font-extrabold text-white shadow-glow transition hover:opacity-90"
          >
            Explorar animes
          </button>
        </div>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {visible.map((entry) => {
            const total = entry.total_episodes;
            const percent = total ? Math.min(100, Math.round(((entry.progress || 0) / total) * 100)) : 0;
            return (
              <li
                key={entry.media_id}
                className="flex gap-4 rounded-3xl border border-line bg-panel p-3 transition hover:border-neon/50"
              >
                <button type="button" onClick={() => onOpen(entry.media_id)} className="shrink-0">
                  <img
                    src={entry.cover}
                    alt={`Capa de ${entry.title}`}
                    loading="lazy"
                    decoding="async"
                    width="80"
                    height="112"
                    className="h-28 w-20 rounded-2xl object-cover"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onOpen(entry.media_id)}
                    className="line-clamp-2 text-left font-extrabold leading-snug hover:text-purple-200"
                  >
                    {entry.title}
                  </button>
                  <p className="mt-0.5 text-xs font-semibold text-mut">
                    {entry.status ? statusLabel(entry.status) : 'Só favorito'}
                    {entry.favorite ? ' · ❤️' : ''}
                  </p>
                  <p className="mt-1 text-sm text-gray-300">
                    Progresso: {entry.progress || 0}{total ? ` de ${total}` : ''} episódios
                  </p>
                  {total ? (
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-panel2">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-neon to-neon2"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenEpisodes(entryMedia(entry))}
                      className="rounded-full bg-white px-3.5 py-1.5 text-xs font-extrabold text-ink transition hover:bg-purple-100"
                    >
                      ▶ Episódios
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(entry)}
                      className="rounded-full border border-line px-3.5 py-1.5 text-xs font-bold text-gray-300 transition hover:border-rose-400 hover:text-rose-300"
                    >
                      Remover da lista
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
