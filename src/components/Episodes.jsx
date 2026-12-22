import React, { useMemo, useState } from 'react';
import { titleOf } from '../lib/anilist.js';

// Acompanhamento de episódios (progresso do usuário).
// A AniList fornece metadados, não os vídeos: aqui não há streaming inventado.
// A arquitetura já deixa o espaço para um serviço licenciado futuro.
export default function Episodes({ media, entry, onBack, onOpenDetail, onSetProgress }) {
  const [showAll, setShowAll] = useState(false);
  const progress = entry?.progress || 0;

  const total = useMemo(() => {
    if (media.episodes) return media.episodes;
    if (media.nextAiringEpisode?.episode) return media.nextAiringEpisode.episode - 1;
    if (entry?.total_episodes) return entry.total_episodes;
    return null;
  }, [media, entry]);

  const nextEpisode = total && progress >= total ? null : progress + 1;
  const percent = total ? Math.min(100, Math.round((progress / total) * 100)) : 0;

  const visibleCount = total
    ? showAll
      ? total
      : Math.min(total, Math.max(100, progress + 24))
    : 0;

  return (
    <div className="mx-auto max-w-5xl animate-fadeUp px-4 pb-12 pt-6 sm:px-8">
      <button
        type="button"
        onClick={onBack}
        className="rounded-full border border-line bg-panel2 px-4 py-2 text-sm font-bold transition hover:border-neon/60"
      >
        ← Voltar
      </button>

      <div className="mt-5 flex gap-4">
        <img
          src={media.coverImage?.large || entry?.cover}
          alt=""
          decoding="async"
          width="128"
          height="192"
          className="w-24 shrink-0 rounded-2xl border border-line object-cover sm:w-32"
        />
        <div className="min-w-0">
          <h1 className="text-2xl font-black leading-tight sm:text-3xl">{titleOf(media)}</h1>
          <p className="mt-1 text-sm text-mut">
            {total ? `${total} episódios` : 'Total de episódios ainda não divulgado'}
            {media.duration ? ` · ${media.duration} min cada` : ''}
          </p>
          <p className="mt-2 font-semibold text-sky-300">
            {progress === 0
              ? 'Você ainda não marcou nenhum episódio.'
              : `Assistidos: ${progress}${total ? ` de ${total}` : ''}`}
          </p>
          <p className="text-sm text-gray-300">
            {nextEpisode
              ? `Próximo episódio: ${nextEpisode}`
              : '🎉 Você concluiu todos os episódios disponíveis!'}
          </p>
          <button
            type="button"
            onClick={() => onOpenDetail(media.id)}
            className="mt-3 text-sm font-bold text-neon2 underline-offset-4 hover:underline"
          >
            Ver detalhes e trailer oficial
          </button>
        </div>
      </div>

      {total ? (
        <div className="mt-6">
          <div className="h-3 overflow-hidden rounded-full bg-panel2" role="progressbar" aria-valuenow={percent} aria-valuemin="0" aria-valuemax="100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-neon to-neon2 transition-all duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="mt-1 text-right text-xs font-bold text-mut">{percent}% concluído</p>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {nextEpisode && (
          <button
            type="button"
            onClick={() => onSetProgress(media, nextEpisode, total)}
            className="rounded-full bg-gradient-to-r from-neon to-neon2 px-5 py-3 font-extrabold text-white shadow-glow transition hover:opacity-90"
          >
            ✅ Marcar episódio {nextEpisode} como concluído
          </button>
        )}
        {progress > 0 && (
          <button
            type="button"
            onClick={() => onSetProgress(media, progress - 1, total)}
            className="rounded-full border border-line bg-panel2 px-5 py-3 font-bold transition hover:border-neon/60"
          >
            Desfazer último
          </button>
        )}
        {total && progress < total && (
          <button
            type="button"
            onClick={() => onSetProgress(media, total, total)}
            className="rounded-full border border-line bg-panel2 px-5 py-3 font-bold transition hover:border-emerald-400/60"
          >
            Marcar todos como assistidos
          </button>
        )}
      </div>

      {total ? (
        <>
          <h2 className="mt-8 text-lg font-extrabold">Episódios</h2>
          <p className="text-sm text-mut">Toque num episódio para marcar até ele. Toque de novo no último para desmarcar.</p>
          <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10">
            {Array.from({ length: visibleCount }).map((_, i) => {
              const ep = i + 1;
              const watched = ep <= progress;
              const isNext = ep === nextEpisode;
              return (
                <button
                  key={ep}
                  type="button"
                  onClick={() => onSetProgress(media, ep === progress ? ep - 1 : ep, total)}
                  aria-pressed={watched}
                  aria-label={`Episódio ${ep}${watched ? ' assistido' : ''}`}
                  className={`rounded-xl px-2 py-3 text-sm font-extrabold transition ${
                    watched
                      ? 'bg-gradient-to-br from-neon to-neon2 text-white'
                      : isNext
                        ? 'border-2 border-neon bg-panel2 text-white'
                        : 'border border-line bg-panel text-gray-300 hover:border-neon/60'
                  }`}
                >
                  {watched ? '✓ ' : ''}{ep}
                </button>
              );
            })}
          </div>
          {!showAll && total > visibleCount && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-4 rounded-full border border-line bg-panel2 px-5 py-2.5 font-bold transition hover:border-neon/60"
            >
              Mostrar todos os {total} episódios
            </button>
          )}
        </>
      ) : (
        <div className="mt-8 rounded-2xl border border-line bg-panel p-4 text-sm text-gray-300">
          A AniList ainda não divulgou o total de episódios deste anime. Use o botão
          “Marcar episódio como concluído” para acompanhar seu progresso mesmo assim.
        </div>
      )}

      <p className="mt-8 text-xs leading-relaxed text-mut">
        O AniVerse organiza seu progresso com os metadados oficiais da AniList. Os episódios
        em vídeo não ficam aqui — quando houver trailer oficial, ele aparece na página de
        detalhes. A estrutura já está preparada para uma futura integração com streaming licenciado.
      </p>
    </div>
  );
}
