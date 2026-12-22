import React from 'react';
import { titleOf, scoreText, FORMAT_PT, STATUS_PT, genrePt } from '../lib/anilist.js';

export const AnimeCard = React.memo(function AnimeCard({ media, entry, onOpen, onToggleFavorite }) {
  const title = titleOf(media);
  return (
    <article className="group relative w-[140px] shrink-0 snap-start sm:w-[168px]">
      <button
        type="button"
        onClick={() => onOpen(media.id)}
        className="block w-full text-left"
        aria-label={`Ver detalhes de ${title}`}
      >
        <div className="relative overflow-hidden rounded-2xl border border-line bg-panel shadow-card transition duration-300 group-hover:-translate-y-1 group-hover:shadow-glow">
          <img
            src={media.coverImage?.large || media.coverImage?.medium}
            alt={`Capa de ${title}`}
            loading="lazy"
            decoding="async"
            width="168"
            height="252"
            className="aspect-[2/3] w-full object-cover transition duration-500 group-hover:scale-105"
          />
          <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold text-amber-300 backdrop-blur">
            ⭐ {scoreText(media)}
          </span>
          {entry?.status && (
            <span className="absolute bottom-2 left-2 rounded-full bg-neon/90 px-2 py-0.5 text-[11px] font-bold text-white">
              Na sua lista
            </span>
          )}
        </div>
        <h3 className="mt-2 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-gray-100">
          {title}
        </h3>
        <p className="text-xs text-mut">
          {FORMAT_PT[media.format] || media.format || ''}
          {media.seasonYear ? ` · ${media.seasonYear}` : ''}
          {media.episodes ? ` · ${media.episodes} ep.` : ''}
        </p>
      </button>
      {onToggleFavorite && (
        <button
          type="button"
          onClick={() => onToggleFavorite(media)}
          aria-label={entry?.favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
          className={`absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full text-base backdrop-blur transition ${
            entry?.favorite ? 'bg-rose-500 text-white' : 'bg-black/60 text-white hover:bg-rose-500/80'
          }`}
        >
          {entry?.favorite ? '❤️' : '🤍'}
        </button>
      )}
    </article>
  );
});

export function SkeletonRow() {
  return (
    <div className="flex gap-4 overflow-hidden px-4 sm:px-8" aria-hidden="true">
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} className="w-[140px] shrink-0 sm:w-[168px]">
          <div className="skeleton aspect-[2/3] rounded-2xl" />
          <div className="skeleton mt-2 h-4 rounded" />
          <div className="skeleton mt-1 h-3 w-2/3 rounded" />
        </div>
      ))}
    </div>
  );
}

export function SectionRow({ title, items, entries, onOpen, onToggleFavorite }) {
  if (!items?.length) return null;
  return (
    <section className="mt-8 animate-fadeUp">
      <h2 className="px-4 text-lg font-extrabold tracking-tight sm:px-8 sm:text-xl">{title}</h2>
      <div className="no-scrollbar mt-3 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:px-8">
        {items.map((media) => (
          <AnimeCard
            key={media.id}
            media={media}
            entry={entries[media.id]}
            onOpen={onOpen}
            onToggleFavorite={onToggleFavorite}
          />
        ))}
      </div>
    </section>
  );
}

export function GenreChips({ genres }) {
  if (!genres?.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {genres.map((genre) => (
        <span
          key={genre}
          className="rounded-full border border-neon/40 bg-neon/10 px-3 py-1 text-xs font-semibold text-purple-200"
        >
          {genrePt(genre)}
        </span>
      ))}
    </div>
  );
}

export function StatusBadge({ status }) {
  if (!status) return null;
  return (
    <span className="rounded-full bg-neon2/15 px-3 py-1 text-xs font-bold text-sky-300">
      {STATUS_PT[status] || status}
    </span>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="mx-4 mt-6 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-100 sm:mx-8">
      <p className="font-semibold">Não consegui carregar agora.</p>
      <p className="mt-1 text-rose-200/90">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-full bg-rose-500 px-4 py-2 font-bold text-white transition hover:bg-rose-400"
        >
          Tentar de novo
        </button>
      )}
    </div>
  );
}
