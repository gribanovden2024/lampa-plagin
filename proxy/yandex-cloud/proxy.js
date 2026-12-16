/**
 * CORS-прокси к GraphQL Кинопоиска для плагина Lampa "Кинопоиск".
 *
 * Зачем: kinopoisk.ru не отдает CORS-заголовки, поэтому браузер Лампы не может
 * обратиться к их API напрямую. Этот прокси - ваш собственный: OAuth-токен
 * уходит только сюда.
 *
 * Чем отличается от оригинального плагина:
 *  - токен принимается в теле POST / заголовке Authorization, а не в URL;
 *  - прокси ходит только на graphql.kinopoisk.ru, произвольный URL подставить нельзя;
 *  - токен нигде не логируется;
 *  - необязательный ключ PROXY_KEY, чтобы прокси не использовали посторонние.
 *
 * Что нового в версии 9:
 *  - действие { action: "rate", movieId, rate }: оценка 1-10 или «без оценки» (0)
 *    для фильма, уже отмеченного просмотренным, без повторного изменения списков;
 *  - действие { action: "planned", movieId }: добавить фильм в «Буду смотреть»;
 *  - allohaTmdb в теле запроса: обратный поиск kinopoisk_id по TMDB-id через alloha;
 *  - действия watched, rate и planned сбрасывают ревизию, поэтому кэш оценок (ratings)
 *    и списков считается недействительным после изменений.
 *
 * Что нового в версии 8:
 *  - действие { action: "watched", movieId, rate }: фильм убирается из «Буду смотреть»,
 *    отмечается просмотренным и получает оценку 1-10 (0 - без оценки);
 *  - действие { action: "ratings" }: карта личных оценок пользователя
 *    (реакции VOTE) для оранжевых бейджей на карточках плагина;
 *  - после изменения списков кэш этого пользователя инвалидируется через ревизию;
 *  - документы мутаций взяты из JS-бандла kinopoisk.ru и входят в белый список шлюза.
 *
 * Что нового в версии 7:
 *  - поле list в теле запроса: «Буду смотреть» (PLANNED_TO_WATCH, по умолчанию)
 *    или «Просмотрено» (WATCHED);
 *  - ответ помечается meta.list, чтобы плагин не перепутал списки на старом прокси;
 *  - кэш полного списка и страниц раздельный для каждого списка.
 *
 * Что было в версии 6:
 *  - список отдается плагину вместе с постером, рейтингом и годом Кинопоиска;
 *  - поддерживается быстрый режим { limit, offset } для первой страницы;
 *  - kpId кэшируется на сутки, готовый список - на 15 минут, страницы - на 30 минут;
 *  - alloha (KP -> TMDB) проксируется и кэшируется на 30 дней: браузерные
 *    блокировщики рекламы больше не мешают загрузке постеров и id TMDB;
 *  - неполный ответ (ошибка одной из страниц) помечается meta.complete=false,
 *    чтобы плагин не чистил кэш по обрезанному списку.
 *
 * Плагин ждет ответ в форме data.userProfile.userData.plannedToWatch, поэтому
 * прокси сам переупаковывает ответ Кинопоиска в эту структуру.
 *
 * Настройка: см. README.md в этой папке.
 */

const GRAPHQL_URL = 'https://graphql.kinopoisk.ru/graphql';

/**
 * Шаг 1: узнать kpId пользователя по токену.
 * Документ из белого списка Кинопоиска (чужой запрос шлюз не пропустит).
 */
const ID_QUERY = `query UserCanCreateKid { userProfile { ... on UserProfile { ...UserId family { canCreateKid __typename } __typename } __typename } } fragment UserId on UserProfileInterface { id { ottId kpId puid __typename } __typename }`;

/**
 * Шаг 2: список реакций пользователя. includeTypes выбирает список:
 * PLANNED_TO_WATCH («Буду смотреть») или WATCHED («Просмотрено»).
 * socialAlias у Кинопоиска - это kpId из шага 1.
 */
const WATCHLIST_QUERY = `query UserReactionMoviesPage($isAuthorized: Boolean!, $socialAlias: String!, $includeTypes: [ReactionType!]!, $limit: Int!, $offset: Int!, $orderBy: MovieReactionsOrderBy, $supportedFilterTypes: [FilterType]!, $filters: FilterValuesInput, $singleSelectFiltersLimit: Int!, $singleSelectFiltersOffset: Int!) { userProfileBySocialAlias(socialAlias: {socialAlias: $socialAlias}) { ...SocialUserProfileId userData { movieReactions(limit: $limit, offset: $offset, orderBy: $orderBy, includeTypes: $includeTypes, supportedFilterTypes: $supportedFilterTypes, filters: $filters) { ...UserReactionMoviesAvailableFilters items { ...UserReaction __typename } total limit offset __typename } __typename } __typename } } fragment ToggleFilter on BooleanFilter { id enabled name { russian __typename } __typename } fragment SingleSelectFilters on SingleSelectFilter { id name { russian __typename } hint { russian __typename } values(offset: $singleSelectFiltersOffset, limit: $singleSelectFiltersLimit) { items { name { russian __typename } selectable value __typename } __typename } __typename } fragment KpRatingValue on RatingValue { value isActive count __typename } fragment MovieForPoster on Movie { id title { russian original __typename } poster { avatarsUrl __typename } genres { id name __typename } rating { kinopoisk { ...KpRatingValue __typename } __typename } userData @include(if: $isAuthorized) { watchStatuses { watched { value __typename } __typename } __typename } viewOption { buttonText isAvailableOnline: isWatchable(filter: {anyDevice: false, anyRegion: false}) purchasabilityStatus contentPackageToBuy { billingFeatureName __typename } subscriptionBadge { image { avatarsUrl __typename } __typename } type posterWithRightholderLogo __typename } ... on Film { productionYear __typename } ... on Video { productionYear __typename } ... on TvSeries { releaseYears { start end __typename } __typename } ... on TvShow { releaseYears { start end __typename } __typename } ... on MiniSeries { releaseYears { start end __typename } __typename } __typename } fragment SocialUserProfileId on UserProfileInterface { id { kpId ottId puid __typename } __typename } fragment UserReactionMoviesAvailableFilters on PagingList_UserMovieReactions { availableFilters { ... on BooleanFilter { ...ToggleFilter __typename } ... on SingleSelectFilter { ...SingleSelectFilters __typename } __typename } __typename } fragment UserReaction on UserMovieReactions { movie { ...MovieForPoster contentId __typename } reactions(includeTypes: $includeTypes) { __typename ... on Watched { watched __typename } ... on Vote { value __typename } ... on PlannedToWatch { plannedToWatch __typename } } __typename } `;

/**
 * Мутации реакции (действие "watched").
 * Документы восстановлены из JS-бандла kinopoisk.ru: шлюз пропускает только
 * запросы из своего белого списка, поэтому текст нельзя переписывать по-своему.
 * Строки совпадают с тем, что Apollo print() отправляет с сайта: порядок полей,
 * отступы и __typename важны.
 */
const REMOVE_PLANNED_MUTATION = `mutation MovieRemovePlannedToWatch($movieId: Long!) {
  movie {
    plannedToWatch {
      remove(input: {movieId: $movieId}) {
        status
        error {
          message
          __typename
        }
        __typename
      }
      __typename
    }
    __typename
  }
}`;

const SET_WATCHED_MUTATION = `mutation MovieSetWatched($movieId: Long!) {
  movie {
    watched {
      set(input: {movieId: $movieId}) {
        error {
          message
          __typename
        }
        status
        __typename
      }
      __typename
    }
    __typename
  }
}`;

const ADD_PLANNED_MUTATION = `mutation MovieSetPlannedToWatch($movieId: Long!) {
  movie {
    plannedToWatch {
      set(input: {movieId: $movieId}) {
        status
        error {
          message
          __typename
        }
        __typename
      }
      __typename
    }
    __typename
  }
}`;

const SET_VOTE_MUTATION = `mutation MovieSetVote($movieId: Long!, $rate: Int!) {
  movie {
    vote {
      set(input: {movieId: $movieId, rate: $rate}) {
        error {
          message
          __typename
        }
        status
        __typename
      }
      __typename
    }
    __typename
  }
}`;

const REMOVE_VOTE_MUTATION = `mutation MovieRemoveVote($movieId: Long!) {
  movie {
    vote {
      remove(input: {movieId: $movieId}) {
        error {
          message
          __typename
        }
        status
        __typename
      }
      __typename
    }
    __typename
  }
}`;

// Кинопоиск не отдает больше 20 реакций за один запрос (ConstraintViolationError).
const PAGE_SIZE = 20;
// Шесть страниц параллельно — столько же, сколько тянет плагин.
const PARALLEL = 6;
// Потолок плагина — 700 позиций (35 страниц по 20).
const MAX_ITEMS = 700;

const FULL_TTL = 900;
const QUICK_TTL = 1800;
const ID_TTL = 86400;
const ALLOHA_TTL = 2592000;
const ALLOHA_MISS_TTL = 3600;

const ALLOHA_URL = 'https://api.alloha.tv/';
const ALLOHA_TOKEN = '04941a9a3ca3ac16e2b4327347bbc1';

// Служебный адрес для ключей Cache API (в сеть не уходит).
const CACHE_ORIGIN = 'https://kp-cache.internal';

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, authorization, x-proxy-key',
    'Access-Control-Max-Age': '86400'
};

const MAX_BODY_LENGTH = 16 * 1024;

const CACHE_ENABLED = (function () {
    try {
        return typeof caches !== 'undefined' && !!caches.default;
    } catch (e) {
        return false;
    }
})();

function reply(body, status) {
    return new Response(JSON.stringify(body), {
        status: status || 200,
        headers: Object.assign({
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store'
        }, CORS_HEADERS)
    });
}

function fail(message, status) {
    return reply({ errors: [{ message: message }] }, status || 400);
}

async function readBody(request) {
    const text = await request.text();

    if (text.length > MAX_BODY_LENGTH) {
        return null;
    }

    if (!text) {
        return {};
    }

    const type = (request.headers.get('content-type') || '').toLowerCase();

    if (type.indexOf('application/json') >= 0) {
        try {
            return JSON.parse(text);
        } catch (e) {
            return {};
        }
    }

    const result = {};
    for (const [key, value] of new URLSearchParams(text)) {
        result[key] = value;
    }
    return result;
}

async function sha256(value) {
    const source = new TextEncoder().encode(String(value));
    const digest = await crypto.subtle.digest('SHA-256', source);
    const bytes = new Uint8Array(digest);
    let hash = '';

    for (let i = 0; i < bytes.length; i++) {
        hash += bytes[i].toString(16).padStart(2, '0');
    }

    return hash;
}

async function cacheKey(parts) {
    return new Request(CACHE_ORIGIN + '/' + await sha256(parts.join('|')), { method: 'GET' });
}

async function cacheGet(key) {
    if (!CACHE_ENABLED) return null;

    try {
        const response = await caches.default.match(key);

        if (!response) return null;

        const data = await response.json();

        if (!data || !data.expires || data.expires < Date.now()) return null;

        return data.value;
    } catch (e) {
        return null;
    }
}

async function cachePut(key, value, ttl, ctx) {
    if (!CACHE_ENABLED) return;

    try {
        const response = new Response(JSON.stringify({
            expires: Date.now() + ttl * 1000,
            value: value
        }), {
            headers: {
                'content-type': 'application/json; charset=utf-8',
                'cache-control': 'public, max-age=' + ttl
            }
        });
        const promise = caches.default.put(key, response).catch(function () {
            // кэш не критичен
        });

        if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(promise);
        else await promise;
    } catch (e) {
        // кэш не критичен: без него просто сходим в Кинопоиск
    }
}

/**
 * Ревизия списков пользователя. Входит в ключи кэша списков, поэтому
 * после отметки «просмотрено» достаточно записать новую ревизию - все старые
 * страницы перестают читаться без удаления десятков ключей Cache API.
 */
async function listRevision(tokenHash, kpId) {
    const key = await cacheKey(['revision', tokenHash, kpId]);
    const cached = await cacheGet(key);

    return cached && Number(cached.revision) ? Number(cached.revision) : 0;
}

async function bumpListRevision(tokenHash, kpId, ctx) {
    const key = await cacheKey(['revision', tokenHash, kpId]);

    await cachePut(key, { revision: Date.now() }, ID_TTL, ctx);
}

async function kinopoisk(operationName, query, variables, oauth) {
    const response = await fetch(
        GRAPHQL_URL + '?operationName=' + encodeURIComponent(operationName),
        {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                accept: 'application/json',
                'accept-language': 'ru-RU,ru;q=0.9',
                'x-preferred-language': 'ru',
                'service-id': '25',
                'x-kp-client-platform': 'web',
                authorization: 'OAuth ' + oauth,
                origin: 'https://www.kinopoisk.ru'
            },
            body: JSON.stringify({
                operationName: operationName,
                query: query,
                variables: variables
            }),
            // 15 секунд на страницу из 20 реакций более чем достаточно.
            // Прежние 45 секунд (и повтор) превращали одну залипшую страницу
            // в минуты ожидания, хотя соседние страницы уже были готовы.
            signal: AbortSignal.timeout(15000)
        }
    );

    const text = await response.text();

    try {
        return JSON.parse(text);
    } catch (e) {
        throw new Error('upstream returned non-JSON response');
    }
}

/** Переупаковка ответа Кинопоиска в структуру, которую ждет плагин. */
function toPluginShape(items, total, extra) {
    extra = extra || {};

    return {
        data: {
            userProfile: {
                userData: {
                    plannedToWatch: {
                        movies: {
                            total: typeof total === 'number' ? total : items.length,
                            items: items
                        }
                    }
                }
            }
        },
        meta: {
            version: 9,
            // плагин проверяет это поле, чтобы старый прокси не подсунул
            // в «Просмотрено» список «Буду смотреть»
            list: extra.list === 'watched' ? 'watched' : extra.list === 'votes' ? 'votes' : 'planned',
            complete: extra.complete !== false,
            hasMore: !!extra.hasMore,
            truncated: !!extra.truncated,
            fetched: items.length,
            total: typeof total === 'number' ? total : 0,
            offset: extra.offset || 0,
            limit: extra.limit || 0
        }
    };
}

/**
 * Постер Кинопоиска приходит базовым URL без размера. Добавляем 300x450,
 * переводим на HTTPS: без этого CDN отвечает 400 и карточки без картинок.
 */
function normalizePoster(url) {
    let value = String(url || '').trim();
    let query = '';
    let q;

    if (!value) return '';
    if (/^(data:|blob:)/i.test(value) || value.indexOf('image.tmdb.org') >= 0) return value;

    if (/^\/\//.test(value)) value = 'https:' + value;
    else value = value.replace(/^http:\/\//i, 'https://');

    q = value.indexOf('?');
    if (q >= 0) {
        query = value.slice(q);
        value = value.slice(0, q);
    }

    if (/\.(jpe?g|png|webp)$/i.test(value)) return value + query;

    if (/\/(\d{2,4})x(\d{2,4})$/.test(value)) {
        value = value.replace(/\/(\d{2,4})x(\d{2,4})$/, '/300x450');
    } else {
        value = value.replace(/\/+$/, '') + '/300x450';
    }

    return value + query;
}

/**
 * В ответе Кинопоиска уже есть постер, рейтинг, год и тип.
 * Плагин показывает их сразу, не дожидаясь alloha/TMDB.
 */
function mapReaction(item) {
    const movie = (item && item.movie) || {};
    const title = movie.title || {};
    const kpRating = movie.rating && movie.rating.kinopoisk ? movie.rating.kinopoisk.value : 0;
    const year = movie.productionYear || (movie.releaseYears && movie.releaseYears.start) || 0;
    const type = movie.__typename || '';
    const reactions = item && item.reactions ? item.reactions : [];
    const vote = reactions.find(function (reaction) {
        return reaction && reaction.__typename === 'Vote';
    });
    const userRating = vote && Number.isFinite(Number(vote.value)) ? Number(vote.value) : 0;

    return {
        // Личная оценка пользователя (0 — не оценено).
        user_rating: userRating,
        movie: {
            id: movie.id,
            title: {
                localized: title.russian || '',
                original: title.original || ''
            },
            poster: normalizePoster(movie.poster && movie.poster.avatarsUrl),
            rating: Number.isFinite(Number(kpRating)) ? Number(kpRating) : 0,
            year: Number(year) || 0,
            series: type === 'TvSeries' || type === 'TvShow' || type === 'MiniSeries'
        }
    };
}

function reactionsOf(payload) {
    return payload
        && payload.data
        && payload.data.userProfileBySocialAlias
        && payload.data.userProfileBySocialAlias.userData
        && payload.data.userProfileBySocialAlias.userData.movieReactions;
}

function watchlistVariables(socialAlias, limit, offset, list) {
    return {
        isAuthorized: true,
        socialAlias: String(socialAlias),
        includeTypes: [list === 'votes' ? 'VOTE' : list === 'watched' ? 'WATCHED' : 'PLANNED_TO_WATCH'],
        supportedFilterTypes: ['BOOLEAN', 'SINGLE_SELECT'],
        limit: limit,
        offset: offset || 0,
        orderBy: 'UPDATED_AT_DESC',
        filters: {
            booleanFilterValues: [],
            intRangeFilterValues: [],
            singleSelectFilterValues: [],
            multiSelectFilterValues: [],
            realRangeFilterValues: []
        },
        singleSelectFiltersLimit: 1,
        singleSelectFiltersOffset: 0
    };
}

async function fetchPage(kpId, oauth, offset, list) {
    let lastError = null;

    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const payload = await kinopoisk(
                'UserReactionMoviesPage',
                WATCHLIST_QUERY,
                watchlistVariables(kpId, PAGE_SIZE, offset, list),
                oauth
            );

            const reactions = reactionsOf(payload);

            if (!reactions) {
                return { payload: payload, reactions: null, items: [], total: 0, ok: false };
            }

            const parsedTotal = Number(reactions.total);

            return {
                payload: payload,
                reactions: reactions,
                items: (reactions.items || []).map(mapReaction),
                total: Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : 0,
                ok: true
            };
        } catch (e) {
            lastError = e;
        }
    }

    throw lastError || new Error('upstream request failed');
}

/**
 * Собирает весь список пачками по PARALLEL страниц.
 * Кинопоиск не отдает total, поэтому конец определяется по неполным страницам.
 * Неполный ответ помечается complete=false.
 */
async function fetchWatchlist(kpId, oauth, list) {
    const items = [];
    let total = 0;
    let complete = true;
    let truncated = false;

    const first = await fetchPage(kpId, oauth, 0, list);

    // ошибку Кинопоиска отдаем как есть
    if (!first.ok) {
        return { payload: first.payload, ok: false, complete: false };
    }

    first.items.forEach(function (item) {
        items.push(item);
    });

    total = first.total;

    if (first.items.length < PAGE_SIZE) {
        return {
            payload: toPluginShape(items, total || items.length, { complete: true, list: list }),
            ok: true,
            complete: true
        };
    }

    let offset = PAGE_SIZE;

    while (items.length < MAX_ITEMS) {
        const offsets = [];

        for (let i = 0; i < PARALLEL; i++) {
            offsets.push(offset + i * PAGE_SIZE);
        }

        const pages = await Promise.all(offsets.map(function (pageOffset) {
            return fetchPage(kpId, oauth, pageOffset, list).catch(function () {
                return null;
            });
        }));

        let batchFailed = false;
        let hitEnd = false;

        for (let i = 0; i < pages.length; i++) {
            const page = pages[i];

            // ошибка страницы: не рвем список посередине и не чистим кэш
            if (!page || !page.ok) {
                batchFailed = true;
                break;
            }

            if (!page.items.length) {
                hitEnd = true;
                break;
            }

            for (let j = 0; j < page.items.length; j++) {
                items.push(page.items[j]);
            }

            if (page.total) {
                total = page.total;
            }

            if (page.items.length < PAGE_SIZE) {
                hitEnd = true;
                break;
            }

            if (total && items.length >= total) {
                hitEnd = true;
                break;
            }
        }

        if (batchFailed) {
            complete = false;
            break;
        }

        offset += PARALLEL * PAGE_SIZE;

        if (hitEnd) break;

        if (items.length >= MAX_ITEMS) {
            complete = false;
            truncated = true;
            break;
        }
    }

    if (items.length >= MAX_ITEMS) {
        complete = false;
        truncated = true;
    }

    const sliced = items.slice(0, MAX_ITEMS);

    return {
        payload: toPluginShape(sliced, total || sliced.length, {
            complete: complete,
            truncated: truncated,
            list: list
        }),
        ok: true,
        complete: complete
    };
}

/** Быстрый режим: одна страница для первого экрана. */
async function fetchQuick(kpId, oauth, offset, limit, list) {
    const page = await fetchPage(kpId, oauth, offset, list);

    if (!page.ok) {
        return { payload: page.payload, ok: false, complete: false, hasMore: false };
    }

    const items = page.items;
    const hasMore = items.length === limit;
    const complete = offset === 0 && !hasMore;

    return {
        payload: toPluginShape(items, page.total, {
            complete: complete,
            hasMore: hasMore,
            offset: offset,
            limit: limit,
            list: list
        }),
        ok: true,
        complete: complete,
        hasMore: hasMore
    };
}

function slicePluginResponse(payload, offset, limit, list) {
    const movies = payload
        && payload.data
        && payload.data.userProfile
        && payload.data.userProfile.userData
        && payload.data.userProfile.userData.plannedToWatch
        && payload.data.userProfile.userData.plannedToWatch.movies;

    if (!movies || !Array.isArray(movies.items)) return null;

    const items = movies.items.slice(offset, offset + limit);
    const hasMore = offset + items.length < movies.items.length;

    return toPluginShape(items, movies.total, {
        complete: !hasMore,
        hasMore: hasMore,
        offset: offset,
        limit: limit,
        list: list
    });
}

async function resolveKpId(oauth, tokenHash, ctx) {    const key = await cacheKey(['id', tokenHash]);
    const cached = await cacheGet(key);

    if (cached && cached.kpId) {
        return { kpId: String(cached.kpId), payload: null };
    }

    const identifiers = await kinopoisk('UserCanCreateKid', ID_QUERY, {}, oauth);
    const kpId = identifiers
        && identifiers.data
        && identifiers.data.userProfile
        && identifiers.data.userProfile.id
        && identifiers.data.userProfile.id.kpId;

    if (!kpId) {
        return { kpId: '', payload: identifiers };
    }

    const value = String(kpId);

    await cachePut(key, { kpId: value }, ID_TTL, ctx);

    return { kpId: value, payload: null };
}

async function handleAlloha(value, ctx, field) {
    field = field === 'tmdb' ? 'tmdb' : 'kp';

    if (!/^\d{1,12}$/.test(value)) {
        return fail(field === 'kp' ? 'invalid kinopoisk id' : 'invalid tmdb id', 400);
    }

    const lookupKey = await cacheKey(['alloha', field, value]);
    const cached = await cacheGet(lookupKey);

    if (cached) return reply(cached, 200);

    const response = await fetch(
        ALLOHA_URL + '?token=' + ALLOHA_TOKEN + '&' + field + '=' + encodeURIComponent(value),
        {
            method: 'GET',
            headers: {
                accept: 'application/json',
                'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
            },
            signal: AbortSignal.timeout(10000)
        }
    );

    const text = await response.text();
    let data;

    try {
        data = JSON.parse(text);
    } catch (e) {
        throw new Error('alloha returned non-JSON response');
    }

    await cachePut(
        lookupKey,
        data,
        data && data.status === 'success' ? ALLOHA_TTL : ALLOHA_MISS_TTL,
        ctx
    );

    return reply(data, 200);
}

function reactionNode(payload, path) {
    let node = payload;

    for (let i = 0; i < path.length; i++) {
        node = node && node[path[i]];
    }

    return node || null;
}

async function runMutation(operationName, query, variables, oauth, path) {
    const payload = await kinopoisk(operationName, query, variables, oauth);
    const node = reactionNode(payload, path);
    const upstream = payload && payload.errors && payload.errors[0] && payload.errors[0].message;

    if (!node) {
        return { ok: false, message: upstream || 'Кинопоиск не вернул результат' };
    }

    const ok = node.status === 'SUCCESS';

    return {
        ok: ok,
        status: node.status || '',
        message: ok ? '' : ((node.error && node.error.message) || upstream || 'Кинопоиск отклонил действие')
    };
}

/**
 * Действие "watched": убрать из «Буду смотреть», отметить просмотренным,
 * поставить оценку. Оценка 0 означает «без оценки».
 */
async function handleWatchedReaction(body, oauth, tokenHash, kpId, ctx) {
    const rawId = String(body.movieId || '').trim();

    if (!/^\d{1,12}$/.test(rawId)) {
        return fail('invalid movie id', 400);
    }

    const movieId = Number(rawId);
    let rate = parseInt(body.rate, 10);

    if (!Number.isFinite(rate) || rate < 0) rate = 0;
    if (rate > 10) rate = 10;

    let plannedRemoved = false;
    let watchedOk = false;
    let voteOk = false;
    let message = '';

    // Если фильма уже нет в «Буду смотреть», ошибку игнорируем.
    try {
        const planned = await runMutation(
            'MovieRemovePlannedToWatch',
            REMOVE_PLANNED_MUTATION,
            { movieId: movieId },
            oauth,
            ['data', 'movie', 'plannedToWatch', 'remove']
        );

        plannedRemoved = planned.ok;
    } catch (e) {
        // не критично: основное действие - «Просмотрено»
    }

    try {
        const watched = await runMutation(
            'MovieSetWatched',
            SET_WATCHED_MUTATION,
            { movieId: movieId },
            oauth,
            ['data', 'movie', 'watched', 'set']
        );

        watchedOk = watched.ok;
        if (!watchedOk) message = watched.message;
    } catch (e) {
        message = 'Кинопоиск: ' + (e && e.message ? e.message : 'ошибка сети');
    }

    if (!watchedOk) {
        // Даже неудачное действие могло убрать фильм из «Буду смотреть».
        if (plannedRemoved && kpId) await bumpListRevision(tokenHash, kpId, ctx);

        return reply({
            data: { movieId: movieId },
            meta: {
                version: 9,
                action: 'watched',
                ok: false,
                watched: false,
                vote: false,
                planned_removed: plannedRemoved,
                message: message || 'Кинопоиск не отметил фильм просмотренным'
            }
        }, 200);
    }

    if (rate > 0) {
        try {
            const vote = await runMutation(
                'MovieSetVote',
                SET_VOTE_MUTATION,
                { movieId: movieId, rate: rate },
                oauth,
                ['data', 'movie', 'vote', 'set']
            );

            voteOk = vote.ok;
            if (!voteOk) message = vote.message;
        } catch (e) {
            message = 'Оценка не поставлена: ' + (e && e.message ? e.message : 'ошибка сети');
        }
    }

    // Списки изменились: старые страницы в кэше больше не актуальны.
    if (kpId) await bumpListRevision(tokenHash, kpId, ctx);

    return reply({
        data: { movieId: movieId, rate: rate },
        meta: {
            version: 9,
            action: 'watched',
            ok: true,
            partial: rate > 0 && !voteOk,
            watched: true,
            vote: voteOk,
            planned_removed: plannedRemoved,
            message: message
        }
    }, 200);
}

/**
 * Действие "rate": изменить только оценку фильма, уже отмеченного просмотренным.
 * Списки не трогаем, чтобы не менять порядок «Просмотрено» и историю.
 * rate=0 снимает оценку мутацией MovieRemoveVote.
 */
async function handleRateAction(body, oauth, tokenHash, kpId, ctx) {
    const rawId = String(body.movieId || '').trim();

    if (!/^\d{1,12}$/.test(rawId)) {
        return fail('invalid movie id', 400);
    }

    const movieId = Number(rawId);
    let rate = parseInt(body.rate, 10);

    if (!Number.isFinite(rate) || rate < 0) rate = 0;
    if (rate > 10) rate = 10;

    let voteOk = false;
    let message = '';

    try {
        const vote = rate > 0
            ? await runMutation(
                'MovieSetVote',
                SET_VOTE_MUTATION,
                { movieId: movieId, rate: rate },
                oauth,
                ['data', 'movie', 'vote', 'set']
            )
            : await runMutation(
                'MovieRemoveVote',
                REMOVE_VOTE_MUTATION,
                { movieId: movieId },
                oauth,
                ['data', 'movie', 'vote', 'remove']
            );

        voteOk = vote.ok;
        if (!voteOk) message = vote.message;
    } catch (e) {
        message = 'Кинопоиск: ' + (e && e.message ? e.message : 'ошибка сети');
    }

    // Оценка входит в кэш ratings, поэтому после изменения двигаем ревизию.
    if (voteOk && kpId) await bumpListRevision(tokenHash, kpId, ctx);

    return reply({
        data: { movieId: movieId, rate: rate },
        meta: {
            version: 9,
            action: 'rate',
            ok: voteOk,
            vote: voteOk,
            rate: rate,
            message: voteOk ? '' : (message || 'Кинопоиск не сохранил оценку')
        }
    }, 200);
}

/**
 * Действие "planned": добавить фильм в «Буду смотреть» (реакция PLANNED_TO_WATCH).
 * Используется, когда фильм добавляют в список «Позже» Лампы.
 */
async function handlePlannedAction(body, oauth, tokenHash, kpId, ctx) {
    const rawId = String(body.movieId || '').trim();

    if (!/^\d{1,12}$/.test(rawId)) {
        return fail('invalid movie id', 400);
    }

    const movieId = Number(rawId);
    let plannedOk = false;
    let message = '';

    try {
        const planned = await runMutation(
            'MovieSetPlannedToWatch',
            ADD_PLANNED_MUTATION,
            { movieId: movieId },
            oauth,
            ['data', 'movie', 'plannedToWatch', 'set']
        );

        plannedOk = planned.ok;
        if (!plannedOk) message = planned.message;
    } catch (e) {
        message = 'Кинопоиск: ' + (e && e.message ? e.message : 'ошибка сети');
    }

    if (plannedOk && kpId) await bumpListRevision(tokenHash, kpId, ctx);

    return reply({
        data: { movieId: movieId },
        meta: {
            version: 9,
            action: 'planned',
            ok: plannedOk,
            planned: plannedOk,
            message: plannedOk ? '' : (message || 'Кинопоиск не добавил фильм в «Буду смотреть»')
        }
    }, 200);
}

module.exports = {
    async fetch(request, env, ctx) {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }

        const url = new URL(request.url);

        if (url.pathname === '/health') {
            return reply({
                ok: true,
                version: 9,
                has_key: Boolean(env.PROXY_KEY),
                cache: CACHE_ENABLED
            });
        }

        if (request.method !== 'POST') {
            return fail('only POST is supported', 405);
        }

        const body = await readBody(request);

        if (body === null) {
            return fail('request body is too large', 413);
        }

        const auth = request.headers.get('authorization') || '';
        let oauth = /^OAuth\s+/i.test(auth) ? auth.replace(/^OAuth\s+/i, '').trim() : '';
        oauth = oauth || String(body.oauth || '').trim();

        const key = request.headers.get('x-proxy-key') || String(body.key || '');
        // planned — «Буду смотреть» (PLANNED_TO_WATCH), watched — «Просмотрено» (WATCHED).
        // Пустое/неизвестное значение оставляет прежнее поведение для старых клиентов.
        const list = String(body.list || '').trim() === 'watched' ? 'watched' : 'planned';
        const action = String(body.action || '').trim();
        const limit = Math.min(Math.max(parseInt(body.limit, 10) || 0, 0), PAGE_SIZE);
        const offset = Math.min(Math.max(parseInt(body.offset, 10) || 0, 0), MAX_ITEMS);
        // fresh обходит серверный кэш (если окружение его предоставляет):
        // ручное обновление должно видеть актуальный список.
        const fresh = body.fresh === true;

        if (env.PROXY_KEY && key !== env.PROXY_KEY) {
            return fail('forbidden', 403);
        }

        // alloha идёт через прокси: браузерные блокировщики рекламы
        // не режут api.alloha.tv. На Yandex Cloud серверного кэша нет.
        const allohaKp = String(body.alloha || '').trim();
        const allohaTmdb = String(body.allohaTmdb || '').trim();

        if (allohaKp || allohaTmdb) {
            try {
                return allohaKp
                    ? await handleAlloha(allohaKp, ctx, 'kp')
                    : await handleAlloha(allohaTmdb, ctx, 'tmdb');
            } catch (e) {
                return fail('alloha request failed: ' + (e && e.message ? e.message : 'unknown error'), 502);
            }
        }

        if (!oauth) {
            return fail('oauth token is missing', 400);
        }

        if (!/^[\w.\-]{8,4096}$/.test(oauth)) {
            return fail('oauth token looks malformed', 400);
        }

        const tokenHash = await sha256(oauth);

        // Действие «Просмотрено»: без него старый прокси попытался бы
        // прочитать список и вернул бы плагину непонятный ответ.
        if (action === 'watched') {
            let kpId = '';

            try {
                const resolved = await resolveKpId(oauth, tokenHash, ctx);
                kpId = resolved.kpId || '';
            } catch (e) {
                // без kpId действие выполнится, но кэш списков не сбросится
            }

            return handleWatchedReaction(body, oauth, tokenHash, kpId, ctx);
        }

        // Добавление фильма в «Буду смотреть» (обратная синхронизация «Позже»).
        if (action === 'planned') {
            let kpId = '';

            try {
                const resolved = await resolveKpId(oauth, tokenHash, ctx);
                kpId = resolved.kpId || '';
            } catch (e) {
                // без kpId фильм добавится, но кэш списков не сбросится
            }

            return handlePlannedAction(body, oauth, tokenHash, kpId, ctx);
        }

        // Изменение только оценки у фильма из «Просмотрено».
        if (action === 'rate') {
            let kpId = '';

            try {
                const resolved = await resolveKpId(oauth, tokenHash, ctx);
                kpId = resolved.kpId || '';
            } catch (e) {
                // без kpId оценка сохранится, но кэш оценок не сбросится
            }

            return handleRateAction(body, oauth, tokenHash, kpId, ctx);
        }

        // Личные оценки пользователя: карта kinopoisk_id -> 1..10.
        if (action === 'ratings') {
            try {
                const resolved = await resolveKpId(oauth, tokenHash, ctx);

                if (!resolved.kpId) {
                    return reply(resolved.payload || {
                        errors: [{
                            message: 'Не удалось определить профиль Кинопоиска. Войдите в аккаунт на kinopoisk.ru и повторите.'
                        }]
                    }, 200);
                }

                const kpId = resolved.kpId;
                const revision = await listRevision(tokenHash, kpId);
                const ratingsKey = await cacheKey(['ratings', tokenHash, kpId, revision]);

                if (!fresh) {
                    const cached = await cacheGet(ratingsKey);

                    if (cached) return reply(cached, 200);
                }

                const full = await fetchWatchlist(kpId, oauth, 'votes');

                if (!full.ok) return reply(full.payload, 200);

                const movies = full.payload
                    && full.payload.data
                    && full.payload.data.userProfile
                    && full.payload.data.userProfile.userData
                    && full.payload.data.userProfile.userData.plannedToWatch
                    && full.payload.data.userProfile.userData.plannedToWatch.movies;

                const ratings = {};

                (movies && movies.items ? movies.items : []).forEach(function (item) {
                    const movie = item && item.movie;
                    const value = Number(item && item.user_rating);

                    if (movie && movie.id != null && value > 0) ratings[String(movie.id)] = value;
                });

                const response = {
                    data: { ratings: ratings },
                    meta: {
                        version: 9,
                        action: 'ratings',
                        ok: true,
                        count: Object.keys(ratings).length,
                        complete: full.complete
                    }
                };

                if (full.complete) await cachePut(ratingsKey, response, FULL_TTL, ctx);

                return reply(response, 200);
            } catch (e) {
                return fail('ratings request failed: ' + (e && e.message ? e.message : 'unknown error'), 502);
            }
        }

        try {
            const resolved = await resolveKpId(oauth, tokenHash, ctx);

            if (!resolved.kpId) {
                return reply(resolved.payload || {
                    errors: [{
                        message: 'Не удалось определить профиль Кинопоиска. Войдите в аккаунт на kinopoisk.ru и повторите.'
                    }]
                }, 200);
            }

            const kpId = resolved.kpId;
            // Ревизия меняется после отметки «просмотрено», поэтому
            // страницы, закэшированные до действия, не будут прочитаны снова.
            const revision = await listRevision(tokenHash, kpId);

            if (limit > 0) {
                const quickKey = await cacheKey(['quick', list, tokenHash, kpId, revision, offset, limit]);

                if (!fresh) {
                    // полный список свежее быстрого кэша: если он есть, отдаем срез из него
                    const fullKey = await cacheKey(['full', list, tokenHash, kpId, revision]);
                    const cachedFull = await cacheGet(fullKey);
                    const sliced = cachedFull ? slicePluginResponse(cachedFull, offset, limit, list) : null;

                    if (sliced) return reply(sliced, 200);

                    const cachedQuick = await cacheGet(quickKey);

                    if (cachedQuick) return reply(cachedQuick, 200);
                }

                const quick = await fetchQuick(kpId, oauth, offset, limit, list);

                if (quick.ok) await cachePut(quickKey, quick.payload, QUICK_TTL, ctx);

                return reply(quick.payload, 200);
            }

            const fullKey = await cacheKey(['full', list, tokenHash, kpId, revision]);

            if (!fresh) {
                const cached = await cacheGet(fullKey);

                if (cached) return reply(cached, 200);
            }

            const full = await fetchWatchlist(kpId, oauth, list);

            if (full.ok && full.complete) {
                await cachePut(fullKey, full.payload, FULL_TTL, ctx);
            }

            return reply(full.payload, 200);
        } catch (e) {
            return fail('upstream request failed: ' + (e && e.message ? e.message : 'unknown error'), 502);
        }
    }
};
