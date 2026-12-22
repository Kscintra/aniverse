import React, { useMemo, useState } from 'react';
import { titleOf } from '../lib/anilist.js';

// Player do AniVerse — só vídeo oficial:
// - Trailer oficial informado pela AniList (YouTube/Dailymotion), incorporado
//   com capa e play grande. O player do YouTube só é carregado depois do
//   toque, para a página abrir leve no celular.
// - Playlist dos episódios oficiais que a AniList informa
//   (streamingEpisodes): selecionar mostra a capa do episódio e o botão
//   abre no serviço oficial. Nada de fonte pirata nem URL inventada.
export default function Player({ media, entry, onOpenEpisodes }) {
  const title = titleOf(media);
  const trailer = media.trailer?.id ? media.trailer : null;
  const episodes = useMemo(
    () =>
      [...new Map(
        (media.streamingEpisodes || [])
          .filter((ep) => /^https:\/\//i.test(ep?.url || ''))
          .map((ep) => [ep.url, ep])
      ).values()].slice(0, 24),
    [media.streamingEpisodes]
  );

  const [tab, setTab] = useState(trailer ? 'trailer' : 'episodes');
  const [playingTrailer, setPlayingTrailer] = useState(false);
  const [selected, setSelected] = useState(0);

  if (!trailer && !episodes.length) return null;

  const episode = episodes[Math.min(selected, episodes.length - 1)];
  const trailerThumb =
    trailer?.thumbnail ||
    (trailer?.site === 'youtube' ? `https://i.ytimg.com/vi/${trailer.id}/hqdefault.jpg` : null) ||
    media.bannerImage ||
    media.coverImage?.extraLarge;
  const trailerEmbed =
    trailer?.site === 'youtube'
      ? `https://www.youtube-nocookie.com/embed/${trailer.id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`
      : trailer?.site === 'dailymotion'
        ? `https://www.dailymotion.com/embed/video/${trailer.id}?autoplay=1`
        : null;
  const trailerWatch =
    trailer?.site === 'youtube'
      ? `https://www.youtube.com/watch?v=${trailer.id}`
      : trailer?.site === 'dailymotion'
        ? `https://www.dailymotion.com/video/${trailer.id}`
        : null;

  const tabClass = (active) =>
    `rounded-full px-4 py-2 text-sm font-extrabold transition ${
      active
        ? 'bg-gradient-to-r from-neon to-neon2 text-white shadow-glow'
        : 'border border-line bg-panel2 text-gray-200 hover:border-neon/60'
    }`;

  return (
    <section className="mt-10" aria-label={`Player de ${title}`}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-extrabold">▶️ Player</h2>
        <div className="flex gap-2" role="tablist" aria-label="Tipo de vídeo">
          {trailer && (
            <button type="button" role="tab" aria-selected={tab === 'trailer'} onClick={() => setTab('trailer')} className={tabClass(tab === 'trailer')}>
              🎞️ Trailer oficial
            </button>
          )}
          {episodes.length > 0 && (
            <button type="button" role="tab" aria-selected={tab === 'episodes'} onClick={() => setTab('episodes')} className={tabClass(tab === 'episodes')}>
              📺 Episódios oficiais ({episodes.length})
            </button>
          )}
        </div>
        {entry?.progress > 0 && (
          <span className="text-sm font-semibold text-sky-300">
            Você parou no episódio {entry.progress}
            {media.episodes ? ` de ${media.episodes}` : ''}
          </span>
        )}
      </div>

      <div className="mt-3 overflow-hidden rounded-3xl border border-line bg-black shadow-card">
        {tab === 'trailer' && trailer && (
          playingTrailer && trailerEmbed ? (
            <div className="aspect-video">
              <iframe
                title={`Trailer oficial de ${title}`}
                src={trailerEmbed}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => (trailerEmbed ? setPlayingTrailer(true) : window.open(trailerWatch, '_blank', 'noreferrer'))}
              className="group relative block aspect-video w-full text-left"
              aria-label={`Assistir ao trailer oficial de ${title}`}
            >
              {trailerThumb && (
                <img
                  src={trailerThumb}
                  alt=""
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover opacity-80 transition duration-500 group-hover:scale-[1.02] group-hover:opacity-95"
                />
              )}
              <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <span className="absolute inset-0 grid place-items-center">
                <span className="grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-neon to-neon2 text-3xl text-white shadow-glow transition group-hover:scale-110">
                  ▶
                </span>
              </span>
              <span className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                <span className="block text-xs font-black uppercase tracking-[0.18em] text-neon2">
                  Trailer oficial
                </span>
                <span className="mt-1 block truncate text-lg font-extrabold text-white">{title}</span>
              </span>
            </button>
          )
        )}

        {tab === 'episodes' && episode && (
          <div className="relative aspect-video">
            {episode.thumbnail ? (
              <img
                src={episode.thumbnail}
                alt=""
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover opacity-75"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-neon/40 via-panel to-neon2/30" />
            )}
            <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
              <a
                href={episode.url}
                target="_blank"
                rel="noreferrer"
                aria-label={`Assistir ${episode.title || 'episódio'} na ${episode.site || 'plataforma oficial'}`}
                className="grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-neon to-neon2 text-3xl text-white shadow-glow transition hover:scale-110"
              >
                ▶
              </a>
              <p className="line-clamp-2 max-w-xl font-extrabold text-white">
                {episode.title || 'Episódio'}
              </p>
              <a
                href={episode.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-full bg-white px-5 py-2.5 text-sm font-extrabold text-ink transition hover:bg-purple-100"
              >
                Assistir na {episode.site || 'plataforma oficial'} ↗
              </a>
              <p className="text-xs font-semibold text-gray-300">
                Episódio oficial informado pela AniList — abre no serviço, pode pedir login/plano.
              </p>
            </div>
          </div>
        )}
      </div>

      {tab === 'trailer' && trailerWatch && (
        <a
          href={trailerWatch}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex rounded-full border border-line bg-panel2 px-5 py-2.5 text-sm font-extrabold text-gray-100 transition hover:border-neon2"
        >
          ▶ Abrir trailer no {trailer.site === 'dailymotion' ? 'Dailymotion' : 'YouTube'}
        </a>
      )}

      {tab === 'episodes' && episodes.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-2" aria-label="Playlist de episódios oficiais">
          {episodes.map((ep, index) => (
            <button
              key={ep.url}
              type="button"
              onClick={() => setSelected(index)}
              aria-pressed={index === selected}
              className={`w-40 shrink-0 overflow-hidden rounded-2xl border text-left transition ${
                index === selected ? 'border-neon shadow-glow' : 'border-line hover:border-neon/60'
              } bg-panel`}
            >
              {ep.thumbnail ? (
                <img src={ep.thumbnail} alt="" loading="lazy" decoding="async" width="160" height="90" className="aspect-video w-full object-cover" />
              ) : (
                <span className="grid aspect-video w-full place-items-center bg-panel2 text-2xl">▶</span>
              )}
              <span className="block p-2.5">
                <span className="line-clamp-2 block text-xs font-bold leading-snug text-gray-50">
                  {ep.title || `Episódio ${index + 1}`}
                </span>
                <span className="mt-0.5 block text-[11px] font-semibold text-neon2">
                  {ep.site || 'Oficial'}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      {onOpenEpisodes && (
        <button
          type="button"
          onClick={() => onOpenEpisodes(media)}
          className="mt-3 rounded-full border border-line bg-panel2 px-5 py-2.5 text-sm font-extrabold text-gray-100 transition hover:border-neon/60"
        >
          ✓ Marcar episódios assistidos
        </button>
      )}
    </section>
  );
}
