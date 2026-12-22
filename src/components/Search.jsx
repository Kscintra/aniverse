import React, { useEffect, useRef, useState } from 'react';
import { fetchList, titleOf, GENRES, FORMAT_PT, STATUS_PT, SEASON_PT } from '../lib/anilist.js';
import { AnimeCard, ErrorBox } from './Card.jsx';

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: CURRENT_YEAR - 1959 }, (_, i) => CURRENT_YEAR + 1 - i);

const SORTS = [
  { value: 'POPULARITY_DESC', label: 'Popularidade' },
  { value: 'SCORE_DESC', label: 'Nota' },
  { value: 'TRENDING_DESC', label: 'Em alta' },
  { value: 'START_DATE_DESC', label: 'Mais recentes' },
  { value: 'FAVOURITES_DESC', label: 'Favoritos do público' },
  { value: 'TITLE_ROMAJI', label: 'Nome (A–Z)' },
];

export default function Search({ entries, onOpen, onToggleFavorite, initialQuery = '' }) {
  const [query, setQuery] = useState(initialQuery);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [filters, setFilters] = useState({
    genre: '', year: '', minScore: '', format: '', status: '', season: '', sort: 'POPULARITY_DESC',
  });
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const requestId = useRef(0);

  const buildVariables = (pageNumber) => ({
    page: pageNumber,
    perPage: 24,
    sort: [filters.sort],
    search: query.trim() || undefined,
    genre: filters.genre || undefined,
    seasonYear: filters.year ? Number(filters.year) : undefined,
    minScore: filters.minScore ? Number(filters.minScore) * 10 : undefined,
    format: filters.format || undefined,
    status: filters.status || undefined,
    season: filters.season || undefined,
  });

  const runSearch = async (pageNumber = 1, append = false) => {
    const id = ++requestId.current;
    if (append) setLoadingMore(true); else setLoading(true);
    setError('');
    try {
      const { items: found, pageInfo } = await fetchList(buildVariables(pageNumber), {
        ttlMs: 15 * 60 * 1000,
      });
      if (id !== requestId.current) return;
      setItems((prev) => (append ? [...prev, ...found] : found));
      setPage(pageNumber);
      setHasNext(Boolean(pageInfo.hasNextPage));
      setSearched(true);
    } catch (err) {
      if (id === requestId.current) setError(err.message);
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  };

  // Catálogo inicial + busca com debounce (evita requisições excessivas).
  useEffect(() => {
    const timer = setTimeout(() => runSearch(1), query ? 450 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters]);

  // Sugestões enquanto digita.
  useEffect(() => {
    if (query.trim().length < 2) {
      setSuggestions([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const { items: found } = await fetchList(
          { page: 1, perPage: 6, search: query.trim(), sort: ['SEARCH_MATCH'] },
          { ttlMs: 15 * 60 * 1000 }
        );
        setSuggestions(found);
      } catch {
        setSuggestions([]);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  const setFilter = (name, value) => setFilters((prev) => ({ ...prev, [name]: value }));

  const selectClass =
    'w-full rounded-xl border border-line bg-panel2 px-3 py-2.5 text-sm font-semibold text-gray-100';

  return (
    <div className="mx-auto max-w-7xl animate-fadeUp px-4 pb-12 pt-6 sm:px-8">
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">🔎 Catálogo e busca</h1>
      <p className="mt-1 text-sm text-mut">Dados reais da AniList. Digite o nome ou use os filtros.</p>

      <div className="relative mt-5">
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setShowSuggestions(true); }}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
          placeholder="Buscar anime pelo nome… ex.: Frieren, One Piece, Jujutsu"
          className="w-full rounded-2xl border border-line bg-panel px-5 py-4 text-base text-white placeholder:text-mut"
          aria-label="Buscar anime pelo nome"
        />
        {showSuggestions && suggestions.length > 0 && (
          <ul className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-line bg-panel2 shadow-card">
            {suggestions.map((media) => (
              <li key={media.id}>
                <button
                  type="button"
                  onClick={() => onOpen(media.id)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-white/5"
                >
                  <img
                    src={media.coverImage?.medium || media.coverImage?.large}
                    alt=""
                    className="h-12 w-9 rounded-md object-cover"
                    loading="lazy"
                    decoding="async"
                    width="36"
                    height="48"
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-gray-50">{titleOf(media)}</span>
                    <span className="block text-xs text-mut">
                      {FORMAT_PT[media.format] || ''}{media.seasonYear ? ` · ${media.seasonYear}` : ''}
                      {media.averageScore ? ` · ⭐ ${(media.averageScore / 10).toFixed(1)}` : ''}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-mut">Gênero</span>
          <select className={selectClass} value={filters.genre} onChange={(e) => setFilter('genre', e.target.value)}>
            <option value="">Todos</option>
            {GENRES.map(([en, pt]) => <option key={en} value={en}>{pt}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-mut">Ano</span>
          <select className={selectClass} value={filters.year} onChange={(e) => setFilter('year', e.target.value)}>
            <option value="">Todos</option>
            {YEARS.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-mut">Nota mínima</span>
          <select className={selectClass} value={filters.minScore} onChange={(e) => setFilter('minScore', e.target.value)}>
            <option value="">Qualquer</option>
            {[9, 8.5, 8, 7.5, 7, 6].map((score) => (
              <option key={score} value={score}>⭐ {String(score).replace('.', ',')}+</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-mut">Formato</span>
          <select className={selectClass} value={filters.format} onChange={(e) => setFilter('format', e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(FORMAT_PT).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-mut">Status</span>
          <select className={selectClass} value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(STATUS_PT).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-mut">Temporada</span>
          <select className={selectClass} value={filters.season} onChange={(e) => setFilter('season', e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(SEASON_PT).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="block col-span-2 md:col-span-1">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-mut">Ordenar por</span>
          <select className={selectClass} value={filters.sort} onChange={(e) => setFilter('sort', e.target.value)}>
            {SORTS.map((sort) => <option key={sort.value} value={sort.value}>{sort.label}</option>)}
          </select>
        </label>
      </div>

      {error && <ErrorBox message={error} onRetry={() => runSearch(1)} />}

      {loading ? (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6" aria-busy="true">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i}>
              <div className="skeleton aspect-[2/3] rounded-2xl" />
              <div className="skeleton mt-2 h-4 rounded" />
            </div>
          ))}
        </div>
      ) : searched && items.length === 0 && !error ? (
        <div className="mt-10 rounded-3xl border border-line bg-panel p-8 text-center">
          <p className="text-4xl">🕵️</p>
          <p className="mt-3 font-bold">Nenhum anime encontrado.</p>
          <p className="mt-1 text-sm text-mut">
            Confira a grafia do nome ou relaxe os filtros (gênero, ano, nota…).
          </p>
        </div>
      ) : (
        <div className="mt-8 flex flex-wrap gap-x-4 gap-y-6">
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
      )}

      {hasNext && !loading && (
        <div className="mt-10 text-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => runSearch(page + 1, true)}
            className="rounded-full bg-gradient-to-r from-neon to-neon2 px-8 py-3.5 font-extrabold text-white shadow-glow transition hover:opacity-90 disabled:opacity-60"
          >
            {loadingMore ? 'Carregando…' : 'Carregar mais animes'}
          </button>
        </div>
      )}
    </div>
  );
}
