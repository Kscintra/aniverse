// AniVerse — integração com a AniList GraphQL API (https://graphql.anilist.co)
// Dados reais de catálogo. A AniList fornece metadados, não vídeos de episódios.

const ENDPOINT = 'https://graphql.anilist.co';
const CACHE_PREFIX = 'aniverse:anilist:v2:';
const MAX_CACHE_ENTRIES = 60;
const memoryCache = new Map();
const inFlight = new Map();

// Chave curta (hash) para o cache não gastar espaço do aparelho com a query inteira.
function cacheKey(query, variables) {
  const raw = JSON.stringify({ query, variables });
  let hash = 5381;
  for (let i = 0; i < raw.length; i += 1) hash = ((hash << 5) + hash + raw.charCodeAt(i)) | 0;
  return `${(hash >>> 0).toString(36)}-${raw.length}`;
}

function pruneCache() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key?.startsWith(CACHE_PREFIX)) keys.push(key);
      // Limpa o cache antigo (v1, chaves gigantes) uma única vez.
      else if (key?.startsWith('aniverse:anilist:')) localStorage.removeItem(key);
    }
    if (keys.length <= MAX_CACHE_ENTRIES) return;
    const dated = keys
      .map((key) => {
        try { return [key, JSON.parse(localStorage.getItem(key))?.expires || 0]; }
        catch { return [key, 0]; }
      })
      .sort((a, b) => a[1] - b[1]);
    dated.slice(0, keys.length - MAX_CACHE_ENTRIES).forEach(([key]) => localStorage.removeItem(key));
  } catch {
    /* cache indisponível: segue sem ele */
  }
}

function cacheGet(key) {
  const hit = memoryCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.data;
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed.expires > Date.now()) {
      memoryCache.set(key, parsed);
      return parsed.data;
    }
    localStorage.removeItem(CACHE_PREFIX + key);
  } catch {
    /* cache indisponível: segue sem ele */
  }
  return null;
}

function cacheSet(key, data, ttlMs) {
  const entry = { data, expires: Date.now() + ttlMs };
  memoryCache.set(key, entry);
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry));
    pruneCache();
  } catch {
    /* armazenamento cheio: mantém só em memória */
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Executa uma query GraphQL com cache, retry em 429 (limite da AniList)
 * e mensagens de erro em português.
 */
export function gql(query, variables = {}, { ttlMs = 30 * 60 * 1000, cache = true } = {}) {
  const key = cacheKey(query, variables);
  if (cache) {
    const cached = cacheGet(key);
    if (cached) return Promise.resolve(cached);
    // Dedupe: telas pedindo a mesma coisa ao mesmo tempo = 1 requisição só.
    if (inFlight.has(key)) return inFlight.get(key);
  }
  const promise = gqlNetwork(query, variables, key, ttlMs, cache)
    .finally(() => inFlight.delete(key));
  if (cache) inFlight.set(key, promise);
  return promise;
}

async function gqlNetwork(query, variables, key, ttlMs, cache) {

  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let response;
    try {
      response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
      });
    } catch {
      throw new Error('Sem conexão com a AniList. Confira sua internet e tente de novo.');
    }

    if (response.status === 429) {
      const retryAfter = Number(response.headers.get('Retry-After')) || 5;
      lastError = new Error('A AniList pediu uma pausa (limite de requisições). Aguarde alguns segundos e tente de novo.');
      if (attempt < 2) {
        await sleep(Math.min(retryAfter, 15) * 1000);
        continue;
      }
      throw lastError;
    }

    if (!response.ok) {
      throw new Error(`A AniList respondeu com erro ${response.status}. Tente novamente em instantes.`);
    }

    const json = await response.json();
    if (json.errors?.length) {
      throw new Error(json.errors[0]?.message || 'Erro ao consultar a AniList.');
    }
    if (cache) cacheSet(key, json.data, ttlMs);
    return json.data;
  }
  throw lastError || new Error('Erro ao consultar a AniList.');
}

const MEDIA_FIELDS = `
  id
  title { romaji english native }
  coverImage { extraLarge large color }
  bannerImage
  description(asHtml: false)
  averageScore
  popularity
  favourites
  episodes
  duration
  format
  status
  season
  seasonYear
  genres
  startDate { year month day }
  nextAiringEpisode { episode airingAt }
`;

// Campos enxutos para listas/cards: sem sinopse (pesada) e sem capa extraLarge.
// A sinopse completa só vem na tela de detalhes (1 anime), não em 100+ cards.
const LIST_FIELDS = `
  id
  title { romaji english native }
  coverImage { large medium color }
  bannerImage
  averageScore
  popularity
  episodes
  format
  status
  season
  seasonYear
  genres
  nextAiringEpisode { episode airingAt }
`;

const LIST_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $status: MediaStatus,
         $format: MediaFormat, $genre: String, $search: String,
         $seasonYear: Int, $season: MediaSeason, $minScore: Int, $idIn: [Int]) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage currentPage lastPage total }
      media(type: ANIME, isAdult: false, sort: $sort, status: $status,
            format: $format, genre: $genre, search: $search,
            seasonYear: $seasonYear, season: $season,
            averageScore_greater: $minScore, id_in: $idIn) {
        ${LIST_FIELDS}
      }
    }
  }
`;

export async function fetchList(variables, options) {
  const data = await gql(LIST_QUERY, { page: 1, perPage: 18, ...variables }, options);
  return {
    items: data.Page.media || [],
    pageInfo: data.Page.pageInfo || { hasNextPage: false, currentPage: 1 },
  };
}

// Seções da página inicial — todas com dados reais da AniList.
export const HOME_SECTIONS = [
  { key: 'popular', title: '🔥 Animes populares', variables: { sort: ['POPULARITY_DESC'] } },
  { key: 'top', title: '⭐ Mais bem avaliados', variables: { sort: ['SCORE_DESC'], minScore: 75 } },
  { key: 'new', title: '🆕 Lançamentos', variables: { sort: ['START_DATE_DESC'], status: 'RELEASING' } },
  { key: 'airing', title: '📺 Animes em exibição', variables: { sort: ['TRENDING_DESC'], status: 'RELEASING' } },
  { key: 'movies', title: '🎬 Filmes de anime', variables: { sort: ['POPULARITY_DESC'], format: 'MOVIE' } },
  { key: 'recommended', title: '❤️ Recomendados', variables: { sort: ['FAVOURITES_DESC'] } },
  { key: 'upcoming', title: '📅 Próximos lançamentos', variables: { sort: ['POPULARITY_DESC'], status: 'NOT_YET_RELEASED' } },
];

const DETAIL_QUERY = `
  query ($id: Int) {
    Media(id: $id, type: ANIME) {
      ${MEDIA_FIELDS}
      endDate { year month day }
      source
      studios(isMain: true) { nodes { id name } }
      trailer { id site thumbnail }
      externalLinks { id site url type language }
      streamingEpisodes { title thumbnail url site }
      characters(sort: [ROLE, RELEVANCE], perPage: 12) {
        edges {
          role
          node { id name { full } image { large } }
        }
      }
      relations {
        edges {
          relationType
          node { id type title { romaji english } coverImage { large } format status }
        }
      }
      recommendations(sort: [RATING_DESC], perPage: 12) {
        nodes {
          mediaRecommendation {
            id
            title { romaji english }
            coverImage { large }
            averageScore
            format
            status
          }
        }
      }
    }
  }
`;

export async function fetchDetail(id) {
  const data = await gql(DETAIL_QUERY, { id }, { ttlMs: 60 * 60 * 1000 });
  return data.Media;
}

export async function fetchByIds(ids) {
  if (!ids?.length) return [];
  const { items } = await fetchList(
    { idIn: ids.slice(0, 50), perPage: 50, sort: ['POPULARITY_DESC'] },
    { ttlMs: 15 * 60 * 1000 }
  );
  return items;
}

// ---------- Traduções e formatação (interface pt-BR) ----------

export const GENRES = [
  ['Action', 'Ação'], ['Adventure', 'Aventura'], ['Comedy', 'Comédia'],
  ['Drama', 'Drama'], ['Fantasy', 'Fantasia'], ['Horror', 'Terror'],
  ['Mahou Shoujo', 'Garota mágica'], ['Mecha', 'Mecha'], ['Music', 'Música'],
  ['Mystery', 'Mistério'], ['Psychological', 'Psicológico'], ['Romance', 'Romance'],
  ['Sci-Fi', 'Ficção científica'], ['Slice of Life', 'Cotidiano'],
  ['Sports', 'Esportes'], ['Supernatural', 'Sobrenatural'], ['Thriller', 'Suspense'],
];

export const genrePt = (genre) => GENRES.find(([en]) => en === genre)?.[1] || genre;

export const FORMAT_PT = {
  TV: 'TV', TV_SHORT: 'TV curta', MOVIE: 'Filme', SPECIAL: 'Especial',
  OVA: 'OVA', ONA: 'ONA', MUSIC: 'Musical',
};

export const STATUS_PT = {
  FINISHED: 'Finalizado', RELEASING: 'Em exibição', NOT_YET_RELEASED: 'Em breve',
  CANCELLED: 'Cancelado', HIATUS: 'Em hiato',
};

export const SEASON_PT = {
  WINTER: 'Inverno', SPRING: 'Primavera', SUMMER: 'Verão', FALL: 'Outono',
};

export function titleOf(media) {
  return media?.title?.english || media?.title?.romaji || media?.title?.native || 'Sem título';
}

export function stripHtml(text) {
  if (!text) return '';
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function formatDate(date) {
  if (!date?.year) return '—';
  const parts = [date.day, date.month, date.year].filter(Boolean);
  return parts.map((p, i) => (i < parts.length - 1 ? String(p).padStart(2, '0') : p)).join('/');
}

export function scoreText(media) {
  return media?.averageScore ? `${(media.averageScore / 10).toFixed(1)}` : '—';
}
