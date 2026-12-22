import React, { useEffect, useState } from 'react';
import {
  fetchDetail, titleOf, stripHtml, formatDate, scoreText,
  FORMAT_PT, STATUS_PT, SEASON_PT,
} from '../lib/anilist.js';
import { GenreChips, ErrorBox } from './Card.jsx';

const ACTION_BUTTONS = [
  { status: 'completed', label: '✅ Já assisti' },
  { status: 'planning', label: '📺 Quero assistir' },
  { status: 'watching', label: '🔄 Estou assistindo' },
  { status: 'paused', label: '⏸️ Pausar' },
  { status: 'dropped', label: '🗑️ Abandonar' },
];

export default function Detail({ id, entry, entries, onBack, onOpen, onToggleFavorite, onSetStatus, onOpenEpisodes }) {
  const [media, setMedia] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    fetchDetail(id)
      .then((data) => { if (alive) setMedia(data); })
      .catch((err) => { if (alive) setError(err.message); })
      .finally(() => { if (alive) setLoading(false); });
    window.scrollTo({ top: 0 });
    return () => { alive = false; };
  }, [id, reloadKey]);

  if (loading) {
    return (
      <div className="px-4 pt-6 sm:px-8" aria-busy="true">
        <div className="skeleton h-56 rounded-3xl sm:h-72" />
        <div className="skeleton mt-6 h-8 w-2/3 rounded" />
        <div className="skeleton mt-3 h-4 w-full rounded" />
        <div className="skeleton mt-2 h-4 w-5/6 rounded" />
      </div>
    );
  }
  if (error) return <ErrorBox message={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  if (!media) return null;

  const title = titleOf(media);
  const synopsis = stripHtml(media.description);
  const studios = media.studios?.nodes?.map((s) => s.name).join(', ');
  const trailer = media.trailer;
  const streamingLinks = [...new Map(
    (media.externalLinks || [])
      .filter((link) => link?.type === 'STREAMING' && /^https:\/\//i.test(link.url || ''))
      .map((link) => [link.url, link])
  ).values()];
  const streamingEpisodes = [...new Map(
    (media.streamingEpisodes || [])
      .filter((episode) => /^https:\/\//i.test(episode?.url || ''))
      .map((episode) => [episode.url, episode])
  ).values()].slice(0, 12);
  const characters = (media.characters?.edges || []).filter((e) => e.node);
  const relations = (media.relations?.edges || []).filter(
    (e) => e.node?.type === 'ANIME'
  );
  const recommendations = (media.recommendations?.nodes || [])
    .map((n) => n.mediaRecommendation)
    .filter(Boolean);

  const facts = [
    ['Nota média', media.averageScore ? `⭐ ${scoreText(media)} / 10` : '—'],
    ['Episódios', media.episodes ?? (media.nextAiringEpisode ? `${media.nextAiringEpisode.episode - 1} exibidos` : '—')],
    ['Duração', media.duration ? `${media.duration} min por episódio` : '—'],
    ['Lançamento', formatDate(media.startDate)],
    ['Status', STATUS_PT[media.status] || media.status || '—'],
    ['Formato', FORMAT_PT[media.format] || media.format || '—'],
    ['Temporada', media.season ? `${SEASON_PT[media.season] || media.season} de ${media.seasonYear || ''}` : '—'],
    ['Estúdio', studios || '—'],
    ['Popularidade', media.popularity ? media.popularity.toLocaleString('pt-BR') : '—'],
  ];

  return (
    <div className="animate-fadeUp pb-10">
      <div className="relative">
        {media.bannerImage ? (
          <img src={media.bannerImage} alt="" className="h-56 w-full object-cover sm:h-80" />
        ) : (
          <div className="h-40 w-full bg-gradient-to-r from-neon/40 via-panel to-neon2/30 sm:h-56" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
        <button
          type="button"
          onClick={onBack}
          className="absolute left-4 top-4 rounded-full bg-black/60 px-4 py-2 text-sm font-bold text-white backdrop-blur transition hover:bg-black/80 sm:left-8"
        >
          ← Voltar
        </button>
      </div>

      <div className="relative z-10 mx-auto -mt-24 max-w-6xl px-4 sm:-mt-32 sm:px-8">
        <div className="flex flex-col gap-5 sm:flex-row">
          <img
            src={media.coverImage?.extraLarge || media.coverImage?.large}
            alt={`Capa de ${title}`}
            className="w-36 shrink-0 self-start rounded-2xl border border-line shadow-card sm:w-48"
          />
          <div className="min-w-0">
            <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-4xl">{title}</h1>
            {media.title?.romaji && media.title.romaji !== title && (
              <p className="mt-1 text-sm text-mut">Título original: {media.title.romaji}</p>
            )}
            {media.title?.native && (
              <p className="text-sm text-mut">{media.title.native}</p>
            )}
            <div className="mt-3">
              <GenreChips genres={media.genres} />
            </div>
            {entry?.progress > 0 && (
              <p className="mt-3 text-sm font-semibold text-sky-300">
                Seu progresso: {entry.progress}
                {media.episodes ? ` de ${media.episodes}` : ''} episódios assistidos
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onToggleFavorite(media)}
                className={`rounded-full px-4 py-2.5 text-sm font-bold transition ${
                  entry?.favorite
                    ? 'bg-rose-500 text-white'
                    : 'border border-line bg-panel2 text-gray-100 hover:border-rose-400'
                }`}
              >
                {entry?.favorite ? '❤️ Favoritado' : '🤍 Favoritar'}
              </button>
              {ACTION_BUTTONS.map((btn) => (
                <button
                  key={btn.status}
                  type="button"
                  onClick={() => onSetStatus(media, btn.status)}
                  className={`rounded-full px-4 py-2.5 text-sm font-bold transition ${
                    entry?.status === btn.status
                      ? 'bg-gradient-to-r from-neon to-neon2 text-white shadow-glow'
                      : 'border border-line bg-panel2 text-gray-100 hover:border-neon/60'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onOpenEpisodes(media)}
                className="rounded-full bg-white px-4 py-2.5 text-sm font-extrabold text-ink transition hover:bg-purple-100"
              >
                ▶ Episódios e progresso
              </button>
            </div>
          </div>
        </div>

        {synopsis && (
          <section className="mt-8">
            <h2 className="text-xl font-extrabold">Sinopse</h2>
            <p className="mt-2 whitespace-pre-line leading-relaxed text-gray-300">{synopsis}</p>
            <p className="mt-2 text-xs text-mut">Sinopse fornecida pela AniList (pode estar em inglês).</p>
          </section>
        )}

        <section className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {facts.map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-line bg-panel p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-mut">{label}</p>
              <p className="mt-1 font-bold text-gray-50">{value}</p>
            </div>
          ))}
        </section>

        {(streamingLinks.length > 0 || streamingEpisodes.length > 0) && (
          <section className="mt-10">
            <h2 className="text-xl font-extrabold">📺 Onde assistir</h2>
            <p className="mt-1 text-sm text-mut">
              Links oficiais informados pela AniList. A disponibilidade pode variar por país e plano.
            </p>
            {streamingLinks.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {streamingLinks.map((link) => (
                  <a
                    key={link.id || link.url}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full bg-gradient-to-r from-neon to-neon2 px-5 py-3 text-sm font-extrabold text-white shadow-glow transition hover:opacity-90"
                  >
                    ▶ Assistir na {link.site}
                  </a>
                ))}
              </div>
            )}
            {streamingEpisodes.length > 0 && (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {streamingEpisodes.map((episode) => (
                  <a
                    key={episode.url}
                    href={episode.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-3 transition hover:border-neon2"
                  >
                    {episode.thumbnail && (
                      <img
                        src={episode.thumbnail}
                        alt=""
                        loading="lazy"
                        className="h-14 w-24 shrink-0 rounded-xl object-cover"
                      />
                    )}
                    <span className="min-w-0">
                      <span className="line-clamp-2 block text-sm font-bold text-gray-50">
                        {episode.title || 'Episódio'}
                      </span>
                      <span className="text-xs font-semibold text-neon2">
                        Abrir na {episode.site || 'plataforma oficial'} ↗
                      </span>
                    </span>
                  </a>
                ))}
              </div>
            )}
          </section>
        )}

        {trailer?.id && trailer.site === 'youtube' && (
          <section className="mt-10">
            <h2 className="text-xl font-extrabold">🎞️ Trailer oficial</h2>
            <div className="mt-3 aspect-video overflow-hidden rounded-3xl border border-line bg-black">
              <iframe
                title={`Trailer oficial de ${title}`}
                src={`https://www.youtube-nocookie.com/embed/${trailer.id}`}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
              />
            </div>
            <a
              href={`https://www.youtube.com/watch?v=${trailer.id}`}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex rounded-full border border-line bg-panel2 px-5 py-2.5 text-sm font-extrabold text-gray-100 transition hover:border-neon2"
            >
              ▶ Abrir trailer no YouTube
            </a>
          </section>
        )}

        {characters.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-extrabold">Personagens</h2>
            <div className="no-scrollbar mt-3 flex gap-4 overflow-x-auto pb-2">
              {characters.map(({ role, node }) => (
                <figure key={node.id} className="w-24 shrink-0 text-center">
                  <img
                    src={node.image?.large}
                    alt={node.name?.full || 'Personagem'}
                    loading="lazy"
                    className="aspect-[3/4] w-full rounded-2xl border border-line object-cover"
                  />
                  <figcaption className="mt-1 line-clamp-2 text-xs font-semibold text-gray-200">
                    {node.name?.full}
                  </figcaption>
                  <p className="text-[11px] text-mut">{role === 'MAIN' ? 'Principal' : 'Coadjuvante'}</p>
                </figure>
              ))}
            </div>
          </section>
        )}

        {relations.length > 0 && (
          <RelatedRow title="Animes relacionados" items={relations.map((e) => e.node)} entries={entries} onOpen={onOpen} />
        )}
        {recommendations.length > 0 && (
          <RelatedRow title="Recomendações semelhantes" items={recommendations} entries={entries} onOpen={onOpen} />
        )}
      </div>
    </div>
  );
}

function RelatedRow({ title, items, entries, onOpen }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-extrabold">{title}</h2>
      <div className="no-scrollbar mt-3 flex gap-4 overflow-x-auto pb-2">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onOpen(item.id)}
            className="group w-[120px] shrink-0 text-left"
          >
            <img
              src={item.coverImage?.large}
              alt={`Capa de ${titleOf(item)}`}
              loading="lazy"
              className="aspect-[2/3] w-full rounded-2xl border border-line object-cover transition group-hover:scale-[1.03]"
            />
            <span className="mt-1 line-clamp-2 block text-xs font-semibold text-gray-200">
              {titleOf(item)}
            </span>
            {entries[item.id]?.status && (
              <span className="text-[11px] font-bold text-neon2">Na sua lista</span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
