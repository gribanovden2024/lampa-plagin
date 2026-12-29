/* ========================================================================
 * Кинопоиск — «Буду смотреть» и «Просмотрено»
 * регистрирует: компоненты kinopoisk и kinopoisk_watched, раздел настроек kinopoisk_settings, кнопки в левом меню
 * примечание: по умолчанию выключен; списки показываются из кэша, TMDB-идентификаторы догружаются в фоне; OAuth-токен уходит только в собственный прокси (Yandex Cloud);
 *            долгое нажатие на карточку в «Буду смотреть» отмечает фильм просмотренным с оценкой (нужен прокси v8),
 *            а в «Просмотрено» ставит или меняет оценку (нужен прокси v9)
 * ======================================================================== */

try {
(function() {
    'use strict';
    var network = new Lampa.Reguest();

    function getStoredProxyUrl() {
        return String(Lampa.Storage.get('kinopoisk_proxy_url', '') || '').trim().replace(/\/+$/, '');
    }

    function getProxyUrl() {
        return getStoredProxyUrl();
    }

    // ---------------------------------------------------------------------
    // Списки и кэш
    //
    // У Кинопоиска два независимых списка реакций: «Буду смотреть»
    // (PLANNED_TO_WATCH) и «Просмотрено» (WATCHED). Каждый живет в своем
    // localStorage, со своим временем синхронизации и своим компонентом,
    // но прокси, авторизация и догрузка id TMDB у них общие.
    //
    // Список отдается из localStorage сразу. Прокси вместе со списком
    // присылает постер, рейтинг и год Кинопоиска, поэтому карточки видны до
    // обращения к TMDB. Идентификаторы TMDB догружаются в фоне и записываются
    // в те же объекты, которые уже отрисованы.
    // ---------------------------------------------------------------------

    var LIST_PLANNED = 'planned';
    var LIST_WATCHED = 'watched';

    var LISTS = {
        planned: {
            kind: LIST_PLANNED,
            storage: 'kinopoisk_movies',
            lastSync: 'kinopoisk_last_sync',
            lastAttempt: 'kinopoisk_last_attempt',
            component: 'kinopoisk',
            menu: 'Кинопоиск',
            title: 'Буду смотреть',
            // пусто: старый прокси не знает поля list и по умолчанию отдает PLANNED_TO_WATCH
            workerList: ''
        },
        watched: {
            kind: LIST_WATCHED,
            storage: 'kinopoisk_watched_movies',
            lastSync: 'kinopoisk_watched_last_sync',
            lastAttempt: 'kinopoisk_watched_last_attempt',
            component: 'kinopoisk_watched',
            menu: 'Кинопоиск: Просмотрено',
            title: 'Просмотрено',
            workerList: 'watched'
        }
    };

    function listConf(kind) {
        return LISTS[kind] || LISTS[LIST_PLANNED];
    }

    function itemKind(item) {
        return item && item._kp_list === LIST_WATCHED ? LIST_WATCHED : LIST_PLANNED;
    }

    function eachList(fn) {
        Object.keys(LISTS).forEach(function (kind) {
            fn(LISTS[kind]);
        });
    }

    function resetListSync(kind) {
        var conf = listConf(kind);

        Lampa.Storage.set(conf.lastSync, 0);
        Lampa.Storage.set(conf.lastAttempt, 0);
    }

    function clearListCache(kind) {
        var conf = listConf(kind);

        Lampa.Storage.set(conf.storage, []);

        if (conf.kind === LIST_WATCHED) Lampa.Storage.set('kinopoisk_watched_seen', {});

        resetListSync(kind);
    }

    var QUICK_SIZE = 20;
    // Полную проверку списка делаем редко: ручная кнопка обновляет
    // список принудительно, а обычное открытие пользуется кэшем.
    var SYNC_INTERVAL = 30 * 60 * 1000;
    var RETRY_INTERVAL = 60 * 1000;
    var PARTIAL_RETRY = 15 * 1000;
    var ENRICH_LIMIT = 2;
    var REQUEST_TIMEOUT = 15000;
    var PAGE_TIMEOUT = 100000;
    // Столько же страниц параллельно тянет и прокси при полной загрузке
    // (PARALLEL=6). Раньше плагин брал по 2 — большой список грузился втрое дольше.
    var PAGE_CONCURRENCY = 6;
    var MAX_SYNC_PAGES = 60;
    var MAX_AUTO_RESUMES = 12;
    var COLD_TIMEOUT = 12000;
    var ALLOHA_TOKEN = '04941a9a3ca3ac16e2b4327347bbc1';
    var TMDB_API_KEY = '4ef0d7355d9ffb5151e987764708ce96';
    var TMDB_API_BASE = 'https://api.themoviedb.org';
    var TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w300';
    var DEBUG = false;

    function log() {
        if (!DEBUG) return;

        var args = Array.prototype.slice.call(arguments);

        args.unshift('Kinopoisk');

        console.log.apply(console, args);
    }

    function getCachedMovies(kind) {
        var movies = Lampa.Storage.get(listConf(kind).storage, []);
        if (typeof movies === 'string') {
            try {
                movies = JSON.parse(movies);
            } catch (e) {
                movies = [];
            }
        }
        return Array.isArray(movies) ? movies : [];
    }

    function apiResponse(results) {
        return {
            page: 1,
            results: results || []
        };
    }

    function kpKey(item) {
        return item && item.kinopoisk_id ? String(item.kinopoisk_id) : '';
    }

    // Сверяем первую страницу с кэшем: если состав и количество совпали,
    // остальные 34 страницы можно не запрашивать.
    function samePrefix(items, cached) {
        var length;
        var movie;
        var id;

        if (!items || !items.length || !cached || !cached.length) return false;

        length = Math.min(items.length, cached.length);

        for (var i = 0; i < length; i++) {
            movie = items[i] && items[i].movie;
            id = movie && movie.id;

            if (id == null || String(id) !== kpKey(cached[i])) return false;
        }

        return true;
    }

    // Карточке хватает 300x450: на телевизоре это ~22 КБ вместо ~85 КБ.
    // Kinopoisk отдает базовый URL без размера, поэтому суффикс добавляем сами.
    function smallPoster(url) {
        var value;
        var query = '';
        var q;

        if (!url) return '';

        value = String(url).trim();

        if (/^(data:|blob:)/i.test(value) || value.indexOf('image.tmdb.org') >= 0) {
            return value;
        }

        // Kinopoisk отдает протокол-относительный URL (//cdn...)
        if (/^\/\//.test(value)) value = 'https:' + value;
        else if (/^http:\/\//i.test(value)) value = value.replace(/^http:/i, 'https:');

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

    function toRating(value) {
        if (typeof value === 'number') return isFinite(value) ? value : 0;

        var number = parseFloat(String(value == null ? '' : value).replace(',', '.'));

        return isFinite(number) ? number : 0;
    }

    function isFutureDate(value) {
        if (!value) return false;

        var time = new Date(value).getTime();

        return isFinite(time) && time > Date.now();
    }

    // Минимальная карточка из данных Кинопоиска: видна сразу, но пока без id TMDB.
    function createLiteItem(movie, kind) {
        var title = movie.title || {};
        var item = {
            kinopoisk_id: String(movie.id),
            source: 'tmdb',
            poster: movie.poster ? smallPoster(movie.poster) : '',
            vote_average: movie.rating ? toRating(movie.rating) : 0,
            release_date: movie.year ? String(movie.year) + '-01-01' : '',
            _kp_pending: true,
            _kp_list: listConf(kind).kind
        };

        if (movie.series) {
            item._kp_series = true;
            item.name = title.localized || title.original || '';
            item.original_name = title.original || '';
            item.first_air_date = item.release_date;
        } else {
            item.title = title.localized || title.original || '';
            item.original_title = title.original || '';
        }

        return item;
    }

    // Обновляем только недостающие поля, чтобы не затереть данные TMDB.
    function applyListMeta(item, movie) {
        var title = movie.title || {};
        var rating;

        if (!item.poster && !item.poster_path && movie.poster) item.poster = smallPoster(movie.poster);

        if (!item.vote_average && movie.rating) {
            rating = toRating(movie.rating);
            if (rating) item.vote_average = rating;
        }

        if (!item.release_date && movie.year) item.release_date = String(movie.year) + '-01-01';

        if (movie.series) {
            item._kp_series = true;
            if (!item.name) item.name = title.localized || title.original || item.title || '';
            if (!item.original_name) item.original_name = title.original || '';
            if (!item.first_air_date && item.release_date) item.first_air_date = item.release_date;
        } else {
            if (!item.title) item.title = title.localized || title.original || item.name || '';
            // Заполняем и для старых записей кэша: без оригинального названия
            // поиск в TMDB мог не находить фильм с другим русским названием.
            if (!item.original_title) item.original_title = title.original || '';
        }
    }

    // Пересобираем список в порядке Кинопоиска, переиспользуя объекты:
    // карточки держат ссылки, поэтому их не нужно перерисовывать.
    function mergeList(kind, incoming, complete) {
        var conf = listConf(kind);
        var cached = getCachedMovies(kind);
        var byKp = {};
        var seen = {};
        var merged = [];
        var added = [];

        cached.forEach(function (item) {
            var key = kpKey(item);
            if (key) byKp[key] = item;
        });

        incoming.forEach(function (raw) {
            var movie = raw && raw.movie;
            var key;
            var item;

            if (!movie || movie.id == null) return;

            key = String(movie.id);
            if (seen[key]) return;
            seen[key] = true;

            item = byKp[key];

            if (item) {
                item._kp_list = conf.kind;
                applyListMeta(item, movie);
            } else {
                item = createLiteItem(movie, kind);
                added.push(item);
            }

            merged.push(item);
        });

        // Неполный ответ (ошибка одной из страниц) не должен чистить кэш.
        if (!complete) {
            cached.forEach(function (item) {
                var key = kpKey(item);
                if (key && !seen[key]) merged.push(item);
            });
        }

        Lampa.Storage.set(conf.storage, merged);

        return { movies: merged, added: added, complete: complete };
    }

    function normalizeCachedPosters(kind) {
        var conf = listConf(kind);
        var movies = getCachedMovies(kind);
        var changed = false;

        movies.forEach(function (item) {
            var fixed;

            if (!item || !item.poster) return;

            fixed = smallPoster(item.poster);

            if (fixed !== item.poster) {
                item.poster = fixed;
                changed = true;
            }
        });

        if (changed) Lampa.Storage.set(conf.storage, movies);
    }

    function getWatchlist(data) {
        var profile = data && data.data && data.data.userProfile;
        var userData = profile && profile.userData;

        return userData && userData.plannedToWatch && userData.plannedToWatch.movies;
    }

    // Разбор ответа прокси. Один и тот же формат у постраничной загрузки
    // и у полного списка: differs только meta.complete/hasMore.
    function parseListPage(kind, data) {
        var movies = getWatchlist(data);
        var meta;
        var items;
        var is_old;
        var page_total;
        var has_more;
        var page_complete;

        if (!movies || !Array.isArray(movies.items)) return null;

        meta = (data && data.meta) || {};
        items = movies.items;
        is_old = !data.meta;

        // Старый прокси не знает про WATCHED и молча вернет «Буду смотреть».
        // Принимаем ответ, только если он явно помечен нужным списком.
        if (kind === LIST_WATCHED && meta.list !== LIST_WATCHED) {
            return { unsupported: true };
        }

        // meta.total, а не movies.total: у старого прокси там длина страницы
        page_total = Number(meta.total) || 0;

        if (is_old) {
            // старый прокси без limit/offset вернул сразу весь список
            has_more = false;
            page_complete = true;
        } else {
            has_more = typeof meta.hasMore === 'boolean' ? meta.hasMore : items.length >= QUICK_SIZE;
            page_complete = typeof meta.complete === 'boolean' ? meta.complete : items.length < QUICK_SIZE;
        }

        return {
            items: items,
            total: page_total,
            hasMore: has_more,
            complete: page_complete,
            truncated: !!meta.truncated,
            old: is_old
        };
    }

    function requestList(kind, mode, offset, callback, fresh) {
        var conf = listConf(kind);
        var oauth = Lampa.Storage.get('kinopoisk_access_token');
        var proxy = getProxyUrl();
        var payload;
        var proxy_key;

        if (typeof offset === 'function') {
            callback = offset;
            offset = 0;
        }

        if (!oauth) {
            log('No access token, remote list is disabled');
            callback({ status: 0, silent: true });
            return;
        }

        if (!proxy) {
            callback({
                status: 0,
                message: 'Не задан адрес прокси: Настройки - Кинопоиск - Адрес прокси'
            });
            return;
        }

        payload = {
            oauth: oauth
        };

        proxy_key = Lampa.Storage.get('kinopoisk_proxy_key', '');
        if (proxy_key) payload.key = proxy_key;

        // «Просмотрено» — отдельная реакция WATCHED. прокси версии 7+
        // помечает ответ полем meta.list, по нему ниже проверяем,
        // что старый прокси не прислал вместо него «Буду смотреть».
        if (conf.workerList) payload.list = conf.workerList;

        if (mode === 'quick') {
            payload.offset = Number(offset) || 0;
            payload.limit = QUICK_SIZE;

            if (fresh) payload.fresh = true;
        } else if (mode === 'full') {
            // Без limit/offset прокси сам собирает весь список: страницы
            // качаются по 6 параллельно на его стороне, одним запросом
            // вместо десятков запросов из браузера.
            if (fresh) payload.fresh = true;
        }

        log('Request list', kind, mode, offset);

        var params = {
            type: 'post',
            timeout: mode === 'quick' ? PAGE_TIMEOUT : 120000
        };

        var handled = jsonRequest('POST', proxy, payload, params.timeout, function (request_error, data) {
            if (request_error) callback(request_error, null);
            else callback(null, data || {});
        });

        if (handled) return;

        // quiet не копит ссылки на десятки страниц в памяти
        if (network.quiet) {
            network.quiet(proxy, function (data) {
                callback(null, data || {});
            }, function (error) {
                callback(error || { status: 0 });
            }, payload, params);
        } else {
            network.silent(proxy, function (data) {
                callback(null, data || {});
            }, function (error) {
                callback(error || { status: 0 });
            }, payload, params);
        }
    }

    var last_notify_at = 0;

    function notify(message) {
        if (Date.now() - last_notify_at < 30000) return;

        last_notify_at = Date.now();

        Lampa.Noty.show(message);
    }

    function proxyMessage(error) {
        var status = error && error.status ? error.status : 0;

        if (status === 403) return 'Прокси: неверный ключ (Настройки - Кинопоиск)';
        if (!status) return 'Прокси недоступен: проверьте адрес и интернет';
        if (status === 200) return 'Кинопоиск вернул ошибку';

        return 'Прокси ответил ошибкой ' + status;
    }

    function graphqlMessage(data) {
        var message = data && data.errors && data.errors[0] && data.errors[0].message;

        return message ? 'Кинопоиск: ' + message : '';
    }

    // ---------------------------------------------------------------------
    // Фоновая догрузка id TMDB
    // ---------------------------------------------------------------------

    var save_timers = {};
    var enrich_queue = [];
    var enrich_queued = {};
    var enrich_active = 0;

    function saveSoon(kind) {
        var conf = listConf(kind);

        if (save_timers[conf.kind]) return;

        save_timers[conf.kind] = setTimeout(function () {
            save_timers[conf.kind] = null;

            Lampa.Storage.set(conf.storage, getCachedMovies(conf.kind));
        }, 2500);
    }

    function flushSaves() {
        Object.keys(save_timers).forEach(function (kind) {
            if (!save_timers[kind]) return;

            clearTimeout(save_timers[kind]);
            save_timers[kind] = null;

            Lampa.Storage.set(listConf(kind).storage, getCachedMovies(kind));
        });
    }

    function applyAlloha(item, data) {
        var tmdb = Number(data.id_tmdb);
        var series = Number(data.category) === 2 || (!!item._kp_series && !data.category);
        var date = data.premiere_ru || data.premiere || '';
        var poster = data.poster || '';
        var rating = toRating(data.rating_kp);

        if (!tmdb || !isFinite(tmdb)) return false;

        item.id = tmdb;
        item.source = 'tmdb';

        if (series) {
            item._kp_series = true;
            item.name = data.name || item.name || item.title || '';
            item.original_name = data.original_name || item.original_name || '';

            if (!item.first_air_date) item.first_air_date = date || item.release_date || '';
            if (!item.release_date || /-01-01$/.test(item.release_date)) item.release_date = item.first_air_date;
        } else {
            item.title = item.title || data.name || '';
            item.original_title = item.original_title || data.original_name || '';

            if (date && (!item.release_date || /-01-01$/.test(item.release_date))) item.release_date = date;
        }

        if (!item.poster && !item.poster_path && poster) item.poster = smallPoster(poster);
        if (!item.vote_average && rating) item.vote_average = rating;

        delete item._kp_pending;

        return true;
    }

    function isSeriesTmdbResult(result) {
        if (!result) return false;
        if (result.media_type === 'tv') return true;
        if (result.media_type === 'movie') return false;

        return !!result.name && !result.title;
    }

    function applyTmdbResult(item, result) {
        var series = isSeriesTmdbResult(result);

        item.id = result.id;
        item.source = 'tmdb';

        if (series) {
            item._kp_series = true;
            item.name = result.name || result.title || item.name || item.title || '';
            item.original_name = result.original_name || result.original_title || item.original_name || item.original_title || '';
            item.first_air_date = result.first_air_date || result.release_date || item.first_air_date || '';
            item.release_date = item.first_air_date || item.release_date || '';
            delete item.title;
            delete item.original_title;
        } else {
            delete item._kp_series;
            item.title = result.title || result.name || item.title || item.name || '';
            item.original_title = result.original_title || result.original_name || item.original_title || item.original_name || '';
            item.release_date = result.release_date || result.first_air_date || item.release_date || '';
            delete item.name;
            delete item.original_name;
            delete item.first_air_date;
        }

        // Абсолютный URL: не зависим от TMDB-прокси Лампы, который может
        // отдавать 404 на /find и /search.
        if (result.poster_path && !item.poster) item.poster = TMDB_IMAGE_BASE + result.poster_path;
        if (result.vote_average && !item.vote_average) item.vote_average = result.vote_average;

        delete item._kp_pending;
    }

    function tmdbBase() {
        return TMDB_API_BASE;
    }

    function pickTmdbResult(data, series) {
        var movie = data && data.movie_results && data.movie_results[0];
        var tv = data && data.tv_results && data.tv_results[0];

        return series ? (tv || movie) : (movie || tv);
    }

    function findTmdb(item, imdb, done) {
        if (!imdb) {
            done(false);
            return;
        }

        var url = tmdbBase() + '/3/find/' + encodeURIComponent(imdb) +
            '?api_key=' + TMDB_API_KEY + '&language=ru&external_source=imdb_id';

        requestGet(url, function (data) {
            var result = pickTmdbResult(data, !!item._kp_series);

            if (!result || !result.id) {
                done(false);
                return;
            }

            applyTmdbResult(item, result);
            done(true);
        }, function () {
            done(false);
        });
    }

    function pickSearchResult(results, year) {
        var i;
        var date;
        var value;

        if (!results || !results.length) return null;
        if (!year) return results[0];

        // Для запроса без года выбираем результат, ближайший по году выхода:
        // так ремейки не перепутаются с оригиналом.
        for (i = 0; i < results.length; i++) {
            date = String(results[i].release_date || results[i].first_air_date || '');
            value = parseInt(date.slice(0, 4), 10);

            if (value && Math.abs(value - Number(year)) <= 1) return results[i];
        }

        return results[0];
    }

    function searchTmdb(item, done) {
        var series = !!item._kp_series;
        var year = String(item.release_date || item.first_air_date || '').slice(0, 4);
        var localized = item.title || item.name || '';
        var original = item.original_title || item.original_name || '';
        var queries = [];
        var seen = {};

        function addQuery(query, queryYear, querySeries) {
            var key;

            if (!query) return;

            key = (querySeries ? 'tv' : 'movie') + '|' + query + '|' + (queryYear || '');

            if (seen[key]) return;

            seen[key] = true;
            queries.push({ query: query, year: queryYear || '', series: querySeries });
        }

        // Сначала ищем в том типе, который указал Кинопоиск.
        // Локализованное название — с годом, оригинальное — без года:
        // у Кинопоиска и TMDB годы выхода часто расходятся (например,
        // «Жена и Пёс» есть в TMDB только как «Wife & Dog», 2027).
        if (localized) {
            addQuery(localized, year, series);
        }

        if (original && original !== localized) {
            addQuery(original, '', series);
        }

        if (localized) {
            // Год на Кинопоиске мог не совпасть с TMDB — пробуем без него.
            addQuery(localized, '', series);
        }

        // Иногда Кинопоиск считает фильм сериалом (или наоборот) —
        // проверяем и второй тип TMDB.
        if (original && original !== localized) {
            addQuery(original, '', !series);
        }

        if (localized) {
            addQuery(localized, '', !series);
        }

        if (original && original === localized) {
            addQuery(original, '', !series);
        }

        if (!queries.length) {
            done(false);
            return;
        }

        function tryQuery(index) {
            var entry;
            var url;

            if (index >= queries.length) {
                done(false);
                return;
            }

            entry = queries[index];
            url = tmdbBase() + '/3/search/' + (entry.series ? 'tv' : 'movie') +
                '?query=' + encodeURIComponent(entry.query) +
                '&api_key=' + TMDB_API_KEY + '&language=ru';

            if (entry.year) {
                url += (entry.series ? '&first_air_date_year=' : '&year=') + encodeURIComponent(entry.year);
            }

            requestGet(url, function (data) {
                var result = pickSearchResult(data && data.results, year);

                if (result && result.id) {
                    applyTmdbResult(item, result);
                    done(true);
                    return;
                }

                tryQuery(index + 1);
            }, function () {
                tryQuery(index + 1);
            });
        }

        tryQuery(0);
    }

    function jsonRequest(method, url, body, timeout, callback) {
        var fetch_fn = typeof fetch === 'function' ? fetch : (window.fetch || null);
        var Abort = typeof AbortController === 'function' ? AbortController : (window.AbortController || null);

        if (!fetch_fn || !Abort) return false;

        var controller = new Abort();
        var timer = setTimeout(function () {
            controller.abort();
        }, timeout || REQUEST_TIMEOUT);
        var options = {
            method: method,
            headers: {
                accept: 'application/json'
            },
            signal: controller.signal
        };

        if (body) {
            options.headers['content-type'] = 'application/json';
            options.body = JSON.stringify(body);
        }

        fetch_fn(url, options).then(function (response) {
            return response.text().then(function (text) {
                var data = null;

                try {
                    data = text ? JSON.parse(text) : null;
                } catch (e) {}

                return {
                    status: response.status,
                    ok: response.ok,
                    data: data
                };
            });
        }).then(function (result) {
            clearTimeout(timer);

            if (!result.ok) callback({ status: result.status, data: result.data }, result.data);
            else callback(null, result.data);
        }).catch(function (error) {
            clearTimeout(timer);
            callback({ status: 0, error: error }, null);
        });

        return true;
    }

    function requestGet(url, success, error) {
        var handled = jsonRequest('GET', url, null, REQUEST_TIMEOUT, function (request_error, data) {
            if (request_error) error(request_error);
            else success(data);
        });

        if (handled) return;

        var params = {
            type: 'get',
            timeout: REQUEST_TIMEOUT
        };

        // quiet не копит ссылки на сотни запросов в памяти, как silent
        if (network.quiet) network.quiet(url, success, error, false, params);
        else network.silent(url, success, error, false, params);
    }

    function requestAllohaOnce(url, callback) {
        requestGet(url, function (data) {
            if (data && data.status === 'success' && data.data) callback(data.data, true);
            else callback(null, true); // ответ получен, повторы не помогут
        }, function () {
            callback(null, false); // сеть/таймаут: имеет смысл повторить
        });
    }

    // Сначала идем через прокси: браузерные блокировщики рекламы не режут
    // api.alloha.tv; серверного кэша на Yandex Cloud нет.
    function requestAllohaProxy(kp, callback) {
        var proxy = getProxyUrl();
        var payload = { alloha: String(kp) };
        var proxy_key = Lampa.Storage.get('kinopoisk_proxy_key', '');
        var params = { type: 'post', timeout: 20000 };
        var finished = false;
        var attempts = 0;

        if (proxy_key) payload.key = proxy_key;

        if (!proxy) {
            callback(undefined);
            return;
        }

        function done(data) {
            if (finished) return;
            finished = true;

            if (data && data.status === 'success' && data.data) {
                callback(data.data);
            } else if (data && data.status === 'error') {
                // alloha ответила "не найдено" — напрямую повторять не нужно
                callback(null);
            } else {
                // старый прокси без alloha-прокси или ошибка прокси
                callback(undefined);
            }
        }

        function retry() {
            if (finished) return;

            if (attempts < 1) {
                attempts++;
                setTimeout(send, 300);
                return;
            }

            finished = true;
            callback(undefined);
        }

        function send() {
            var handled = jsonRequest('POST', proxy, payload, 12000, function (request_error, data) {
                if (request_error) retry();
                else done(data);
            });

            if (handled) return;

            if (network.quiet) network.quiet(proxy, done, retry, payload, params);
            else network.silent(proxy, done, retry, payload, params);
        }

        send();
    }

    function requestAllohaDirect(kp, callback) {
        var url = 'https://api.alloha.tv/?token=' + ALLOHA_TOKEN + '&kp=' + encodeURIComponent(kp);

        requestAllohaOnce(url, function (data, definitive) {
            if (data || definitive) {
                callback(data);
                return;
            }

            // один повтор: не теряем фильм из-за короткого обрыва сети
            setTimeout(function () {
                requestAllohaOnce(url, function (retry) {
                    callback(retry);
                });
            }, 700);
        });
    }

    function loadAlloha(kp, callback) {
        requestAllohaProxy(kp, function (data) {
            if (data !== undefined) {
                callback(data);
                return;
            }

            // старый прокси без alloha-прокси или ошибка прокси
            requestAllohaDirect(kp, callback);
        });
    }

    function enrichOne(item, done) {
        var finished = false;

        function finish(ok) {
            if (finished) return;
            finished = true;

            if (ok) {
                saveSoon(itemKind(item));
                updateCardVisual(item);

                if (item._kp_history_pending) addToHistory(item);
                if (item._kp_later_pending) addToLater(item);

                log('Enriched', item.kinopoisk_id, item.id);
            } else {
                log('Not enriched', item.kinopoisk_id);
            }

            done();
        }

        loadAlloha(String(item.kinopoisk_id), function (data) {
            if (data && data.id_tmdb && applyAlloha(item, data)) {
                finish(true);
                return;
            }

            if (data && data.id_imdb) {
                if (Number(data.category) === 2) item._kp_series = true;

                findTmdb(item, data.id_imdb, function (ok) {
                    if (ok) finish(true);
                    else searchTmdb(item, finish);
                });
                return;
            }

            searchTmdb(item, finish);
        });
    }

    function updateCardVisual(item) {
        var comp = active_comp;
        var card = null;
        var node;
        var img;
        var rating;
        var vote;
        var view;
        var age;

        if (!comp || comp._kp_destroyed || !comp.items) return;
        if (comp._kp_list !== itemKind(item)) return;

        for (var i = 0; i < comp.items.length; i++) {
            if (comp.items[i] && comp.items[i].data === item) {
                card = comp.items[i];
                break;
            }
        }

        if (!card) return;

        node = card.card || card.html;
        if (!node) return;

        if (!node.querySelector && node[0]) node = node[0];
        if (!node.querySelector) return;

        img = card.img;
        if (img && item.poster && img.src && String(img.src).indexOf('img_broken') >= 0) {
            img.src = item.poster;
        }

        if (item.vote_average && !node.querySelector('.card__vote')) {
            view = node.querySelector('.card__view');
            rating = parseFloat(item.vote_average);

            if (view && isFinite(rating) && rating > 0) {
                vote = document.createElement('div');
                vote.className = 'card__vote';
                vote.innerText = rating >= 10 ? '10' : rating.toFixed(1);
                view.appendChild(vote);
            }
        }

        age = node.querySelector('.card__age');
        if (age && !age.innerText && item.release_date) {
            age.innerText = String(item.release_date).slice(0, 4);
        }

        updateUserVote(card);

        return true;
    }

    function enrichItem(item) {
        if (!item || item.id) return;

        enqueue(item, true);
    }

    // Один и тот же фильм может быть в обоих списках; кэш-ключ учитывает
    // список, чтобы не пропустить догрузку второго экземпляра.
    function enrichKey(item) {
        var key = kpKey(item);

        return key ? itemKind(item) + ':' + key : '';
    }

    function enqueue(item, urgent) {
        var key = enrichKey(item);

        if (!key || enrich_queued[key]) return;

        enrich_queued[key] = true;

        if (urgent) enrich_queue.unshift(item);
        else enrich_queue.push(item);

        pumpEnrichment();
    }

    function startEnrichment(kind) {
        var movies = getCachedMovies(kind);

        for (var i = 0; i < movies.length; i++) {
            if (movies[i] && !movies[i].id) enqueue(movies[i], false);
        }

        pumpEnrichment();
    }

    function pumpEnrichment() {
        while (enrich_active < ENRICH_LIMIT && enrich_queue.length) {
            var item = enrich_queue.shift();
            var key = enrichKey(item);

            if (!key) continue;

            if (item.id) {
                delete enrich_queued[key];
                continue;
            }

            enrich_active++;

            (function (current, current_key) {
                try {
                    enrichOne(current, function () {
                        enrich_active--;
                        delete enrich_queued[current_key];
                        pumpEnrichment();
                    });
                } catch (e) {
                    enrich_active--;
                    delete enrich_queued[current_key];
                    console.error('Kinopoisk', 'enrich error', e);
                }
            })(item, key);
        }
    }

    // ---------------------------------------------------------------------
    // Синхронизация списка
    // ---------------------------------------------------------------------

    // У каждого списка своя синхронизация: «Просмотрено» не должно ждать,
    // пока докачается «Буду смотреть», и наоборот.
    var sync_states = {};

    function syncState(kind) {
        var conf = listConf(kind);

        if (!sync_states[conf.kind]) {
            sync_states[conf.kind] = {
                running: false,
                waiters: [],
                auto_resume_count: 0
            };
        }

        return sync_states[conf.kind];
    }

    function syncList(kind, options) {
        var conf = listConf(kind);
        var state = syncState(kind);

        options = options || {};

        var cold = !!options.cold;
        var force = !!options.force;
        var check = !!options.check && !force;
        var manual = !!options.manual;
        var startup = !!options.startup;

        kind = conf.kind;

        if (state.running) {
            if (cold && typeof options.onFirst === 'function') state.waiters.push(options.onFirst);
            return;
        }

        if (!cold && !force) {
            var last = Number(Lampa.Storage.get(conf.lastSync, 0)) || 0;
            var attempt = Number(Lampa.Storage.get(conf.lastAttempt, 0)) || 0;

            // При старте Лампы интервал 30 минут не соблюдаем: делаем
            // дешевую проверку первой страницы, чтобы список был свежим.
            if (!startup && last && Date.now() - last < SYNC_INTERVAL) {
                startEnrichment(kind);
                return;
            }

            // неполный список (получили первую страницу, а полную — нет)
            // пробуем добрать быстрее, чем после обычной ошибки
            var retry = getCachedMovies(kind).length ? PARTIAL_RETRY : RETRY_INTERVAL;

            if (attempt && Date.now() - attempt < retry) {
                startEnrichment(kind);
                return;
            }
        }

        if (manual) updateRefreshState(true);

        state.running = true;
        state.waiters = cold && typeof options.onFirst === 'function' ? [options.onFirst] : [];

        Lampa.Storage.set(conf.lastAttempt, Date.now());

        function getWaiters() {
            var waiters = state.waiters;
            var cache = getCachedMovies(kind);
            var served = 0;

            state.waiters = [];

            waiters.forEach(function (fn) {
                try {
                    // timeout мог уже отдать пустой экран; serve() вернет false
                    if (fn(apiResponse(cache)) !== false) served++;
                } catch (e) {
                    console.error('Kinopoisk', e);
                }
            });

            return served;
        }

        function stop() {
            state.running = false;
            startEnrichment(kind);
        }

        function fail(error, message) {
            log('Sync failed', error);

            if (!(error && error.silent) && (cold || message || manual)) {
                notify(message || proxyMessage(error));
            } else if (error && error.status === 403) {
                notify(proxyMessage(error));
            }

            getWaiters();
            state.running = false;
            updateRefreshState(false);
            updateRefreshLabel();
        }

        var cached_at_start = getCachedMovies(kind);
        var accumulated = [];
        var pending = {};
        var next_request = QUICK_SIZE;
        var next_merge = 0;
        var active = 0;
        var retrying_pages = 0;
        var in_flight = {};
        var failed_offset = null;
        var total = 0;
        var done = false;
        var pages = 0;
        var force_rest = force;
        var checked_no_change = false;
        var failure_message = '';

        function listStructureChanged() {
            var seen = {};
            var i;

            if (cached_at_start.length !== accumulated.length) return true;

            for (i = 0; i < accumulated.length; i++) {
                var movie = accumulated[i] && accumulated[i].movie;

                if (movie && movie.id != null) seen[String(movie.id)] = true;
            }

            for (i = 0; i < cached_at_start.length; i++) {
                var key = kpKey(cached_at_start[i]);

                if (key && !seen[key]) return true;
            }

            return false;
        }

        function finish(is_complete) {
            var structure_changed = false;
            var refresh_after = false;

            if (done) return;

            done = true;

            if (is_complete) {
                state.auto_resume_count = 0;

                if (checked_no_change) {
                    // Проверка не нашла изменений: не трогаем остальные
                    // страницы, только обновляем метаданные первой.
                    if (accumulated.length) mergeList(kind, accumulated, false);
                } else {
                    structure_changed = listStructureChanged();
                    mergeList(kind, accumulated, true);
                }

                Lampa.Storage.set(conf.lastSync, Date.now());
            } else if (!manual && accumulated.length && state.auto_resume_count < MAX_AUTO_RESUMES) {
                // Повторяем частичную синхронизацию, чтобы временный сбой
                // страницы не оставлял список навсегда неполным.
                state.auto_resume_count++;

                setTimeout(function () {
                    if (!state.running) syncList(kind, check ? { check: true } : {});
                }, PARTIAL_RETRY + 1000);
            }

            getWaiters();
            updateRefreshState(false);
            updateRefreshLabel();

            if (manual) {
                if (is_complete) {
                    notify(checked_no_change || !structure_changed ?
                        'Список Кинопоиска актуален' : 'Список Кинопоиска обновлён');
                    refresh_after = structure_changed && !checked_no_change;
                } else {
                    notify(failure_message || 'Не удалось обновить список полностью');
                }
            }

            stop();

            if (kind === LIST_WATCHED) syncWatchedToHistory();
            else if (kind === LIST_PLANNED) syncPlannedToLater();

            if (refresh_after) setTimeout(refreshActive, 80);
        }

        function settleFailedPages() {
            var waiting_for_earlier = false;

            if (done || failed_offset === null) return;

            Object.keys(in_flight).some(function (offset) {
                if (Number(offset) < failed_offset) {
                    waiting_for_earlier = true;
                    return true;
                }

                return false;
            });

            // Поздняя страница не должна отменять более раннюю, которая
            // ещё может успешно прийти и быть добавлена в правильном порядке.
            if (!waiting_for_earlier && next_merge >= failed_offset) finish(false);
        }

        function abortPage(offset, error, message) {
            log('Page failed', error);

            if (!accumulated.length && cold && offset === 0) {
                done = true;
                fail(error, message);
                return;
            }

            if (error && error.status === 403) notify(proxyMessage(error));

            if (manual) failure_message = message || proxyMessage(error);

            if (failed_offset === null || offset < failed_offset) failed_offset = offset;

            settleFailedPages();
        }

        function mergePending() {
            var page;
            var result;

            while (!done && pending[next_merge]) {
                page = pending[next_merge];
                delete pending[next_merge];

                for (var i = 0; i < page.items.length; i++) {
                    accumulated.push(page.items[i]);
                }

                result = mergeList(kind, accumulated, false);

                startEnrichment(kind);

                // Если пришел новый холодный зритель, он строит экран уже
                // из текущего кэша — повторно карточки не добавляем.
                if (getWaiters() === 0) appendNew(result.added);

                next_merge += QUICK_SIZE;
                pages++;

                if (page.old || page.complete || !page.hasMore || page.items.length < QUICK_SIZE) {
                    finish(true);
                    return;
                }

                if (total && accumulated.length >= total) {
                    finish(true);
                    return;
                }

                if (pages >= MAX_SYNC_PAGES) {
                    finish(false);
                    return;
                }
            }

            settleFailedPages();
        }

        function requestPage(offset, fresh) {
            var attempts = 0;
            var retry_pending = false;

            active++;
            in_flight[offset] = true;

            function send() {
                if (done) {
                    if (retry_pending) retrying_pages--;
                    active--;
                    delete in_flight[offset];
                    return;
                }

                if (retry_pending) {
                    retry_pending = false;
                    retrying_pages--;
                }

                requestList(kind, 'quick', offset, function (error, data) {
                    var page;
                    var retryable;
                    var prefix_matches;
                    var total_matches;

                    if (done) {
                        active--;
                        delete in_flight[offset];
                        return;
                    }

                    page = error ? null : parseListPage(kind, data);
                    retryable = error
                        ? (!error.status || error.status >= 500)
                        : !page;

                    // После сетевого сброса или временного ответа без списка
                    // повторяем только эту страницу, не начиная синхронизацию с нуля.
                    if (retryable && attempts < 1) {
                        attempts++;
                        retry_pending = true;
                        retrying_pages++;
                        setTimeout(send, 1000);
                        return;
                    }

                    active--;
                    delete in_flight[offset];

                    if (error) {
                        abortPage(offset, error);
                        return;
                    }

                    if (!page) {
                        abortPage(offset, data, graphqlMessage(data));
                        return;
                    }

                    if (page.unsupported) {
                        abortPage(offset, null, 'Просмотрено: обновите прокси до версии 7');
                        return;
                    }

                    if (page.total) total = page.total;

                    if (check && offset === 0) {
                        prefix_matches = samePrefix(page.items, cached_at_start);
                        total_matches = !page.total || Number(page.total) === cached_at_start.length;

                        if (cached_at_start.length && prefix_matches && total_matches) {
                            accumulated = page.items.slice(0);
                            checked_no_change = true;
                            finish(true);
                            return;
                        }

                        force_rest = true;
                    }

                    pending[offset] = page;

                    mergePending();
                    settleFailedPages();

                    if (!done && failed_offset === null) pump();
                }, fresh);
            }

            send();
        }

        function pump() {
            while (!done && failed_offset === null && retrying_pages === 0 && active < PAGE_CONCURRENCY && (!total || next_request < total) && next_request < MAX_SYNC_PAGES * QUICK_SIZE) {
                requestPage(next_request, force || (check && force_rest));
                next_request += QUICK_SIZE;
            }

            if (!done && failed_offset === null && active === 0 && next_request >= MAX_SYNC_PAGES * QUICK_SIZE) finish(false);
        }

        // первая страница отдельно: она нужна для первого экрана и не должна
        // конкурировать за Кинопоиск с остальными
        requestPage(0, force || check);
    }

    // Полное обновление одним запросом: прокси сам параллелит страницы.
    // Используется ручной кнопкой — раньше она заново тянула все страницы
    // из браузера по две.
    function syncFull(kind, options) {
        var conf = listConf(kind);
        var state = syncState(kind);

        options = options || {};

        kind = conf.kind;

        if (state.running) {
            notify('Кинопоиск: обновление уже идёт');
            return;
        }

        state.running = true;
        state.waiters = [];

        Lampa.Storage.set(conf.lastAttempt, Date.now());

        if (options.manual) updateRefreshState(true);

        function serveWaiters() {
            var waiters = state.waiters;
            var cache = getCachedMovies(kind);

            state.waiters = [];

            waiters.forEach(function (fn) {
                try {
                    fn(apiResponse(cache));
                } catch (e) {
                    console.error('Kinopoisk', e);
                }
            });
        }

        requestList(kind, 'full', 0, function (error, data) {
            var page = error ? null : parseListPage(kind, data);
            var complete;

            state.running = false;
            updateRefreshState(false);
            serveWaiters();

            if (error) {
                // Даже если полный список не пришёл, карточки с первой
                // страницы уже на экране — запускаем им догрузку id TMDB.
                startEnrichment(kind);
                notify(proxyMessage(error));
                return;
            }

            if (!page || page.unsupported) {
                startEnrichment(kind);
                notify(page && page.unsupported
                    ? 'Просмотрено: обновите прокси до версии 7'
                    : (graphqlMessage(data) || 'Не удалось обновить список'));
                return;
            }

            // Обрезанный прокси список (лимит 700) не считаем ошибкой:
            // иначе плагин будет бесконечно пытаться добрать остаток.
            complete = page.complete || page.truncated;

            mergeList(kind, page.items, complete);

            if (kind === LIST_WATCHED) syncWatchedToHistory();
            else if (kind === LIST_PLANNED) syncPlannedToLater();

            if (complete) {
                state.auto_resume_count = 0;
                Lampa.Storage.set(conf.lastSync, Date.now());
            }

            startEnrichment(kind);

            if (options.manual) {
                notify(complete ? 'Список Кинопоиска обновлён' : 'Не удалось обновить список полностью');
            }

            // Полный ответ пришёл целиком: перерисовываем экран из кэша,
            // чтобы применить новый порядок и удалённые позиции.
            refreshActive();
        }, !!options.fresh);
    }

    function full(kind, params, oncomplete, onerror) {
        var conf = listConf(kind);
        var cached = getCachedMovies(kind);
        var served = false;
        var timer = null;

        kind = conf.kind;

        syncState(kind).auto_resume_count = 0;

        if (cached.length) {
            oncomplete(apiResponse(cached));

            // Если список уже полный, после открытия проверяем только
            // первую страницу. Остальные 34 не трогаем без изменений.
            if (Number(Lampa.Storage.get(conf.lastSync, 0))) syncList(kind, { check: true });
            else syncList(kind, {});

            startEnrichment(kind);
            return;
        }

        function serve(data) {
            if (served) return false;

            served = true;

            if (timer) {
                clearTimeout(timer);
                timer = null;
            }

            oncomplete(data);

            return true;
        }

        timer = setTimeout(function () {
            timer = null;
            log('Cold start timeout');
            serve(apiResponse(getCachedMovies(kind)));
        }, COLD_TIMEOUT);

        // Первый экран — одна быстрая страница, остальное — одним запросом:
        // прокси сама параллельно добирает страницы. Это в разы
        // меньше запросов и примерно вдвое быстрее холодной загрузки.
        requestList(kind, 'quick', 0, function (error, data) {
            var page = error ? null : parseListPage(kind, data);
            var result;

            if (page && page.items && page.items.length) {
                result = mergeList(kind, page.items, false);
                serve(apiResponse(result.movies));
                // Не ждём полного списка: карточки с первого экрана уже видны.
                startEnrichment(kind);
            } else {
                serve(apiResponse(getCachedMovies(kind)));
            }

            syncFull(kind, {});
        }, true);

        startEnrichment(kind);
    }

    function clear() {
        network.clear();
    }

    // ---------------------------------------------------------------------
    // Компонент
    // ---------------------------------------------------------------------

    var active_comp = null;
    var active_list_kind = LIST_PLANNED;
    var refresh_button = null;
    var refresh_click_at = 0;

    function pad2(value) {
        return value < 10 ? '0' + value : String(value);
    }

    function lastSyncText() {
        var last = Number(Lampa.Storage.get(listConf(active_list_kind).lastSync, 0)) || 0;
        var date;
        var now;

        if (!last) return '—';

        date = new Date(last);
        if (!isFinite(date.getTime())) return '—';

        now = new Date();

        if (date.getFullYear() === now.getFullYear() &&
            date.getMonth() === now.getMonth() &&
            date.getDate() === now.getDate()) {
            return pad2(date.getHours()) + ':' + pad2(date.getMinutes());
        }

        return pad2(date.getDate()) + '.' + pad2(date.getMonth() + 1) + ' ' +
            pad2(date.getHours()) + ':' + pad2(date.getMinutes());
    }

    function updateRefreshLabel() {
        var time;

        if (!refresh_button) return;

        time = refresh_button.find('.kp-refresh__time');
        if (time && time.text) time.text(lastSyncText());
    }

    function updateRefreshState(busy) {
        var time;

        if (!refresh_button) return;

        time = refresh_button.find('.kp-refresh__time');

        if (busy) {
            if (time && time.text) time.text('обновление');
            if (refresh_button.css) refresh_button.css('opacity', 0.65);
        } else {
            if (refresh_button.css) refresh_button.css('opacity', 1);
            updateRefreshLabel();
        }
    }

    function mountRefreshButton() {
        var button;
        var actions;

        unmountRefreshButton();

        button = $(
            '<div class="head__action selector kp-refresh" title="Последнее обновление списка Кинопоиска">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
                    'stroke-linecap="round" stroke-linejoin="round">' +
                    '<path d="M21 12a9 9 0 1 1-2.6-6.4"></path>' +
                    '<polyline points="21 3 21 9 15 9"></polyline>' +
                '</svg>' +
                '<span class="kp-refresh__time"></span>' +
            '</div>'
        );

        button.css({
            width: 'auto',
            padding: '0 1.2em',
            borderRadius: '2em'
        });

        button.find('svg').css({
            width: '1.4em',
            height: '1.4em',
            flexShrink: 0
        });

        button.find('.kp-refresh__time').css({
            marginLeft: '0.6em',
            fontSize: '0.9em',
            whiteSpace: 'nowrap',
            opacity: 0.85
        });

        function action(event) {
            if (event && event.preventDefault) event.preventDefault();

            // head__action может получить и click, и hover:enter
            if (Date.now() - refresh_click_at < 350) return;
            refresh_click_at = Date.now();

            manualRefresh(active_list_kind);
        }

        button.on('hover:enter click', action);

        if (Lampa.Head && typeof Lampa.Head.addElement === 'function') {
            Lampa.Head.addElement(button);
        } else {
            actions = $('.head__actions');
            if (actions && typeof actions.prepend === 'function') actions.prepend(button);
        }

        refresh_button = button;
        updateRefreshLabel();
    }

    function unmountRefreshButton() {
        if (refresh_button && refresh_button.remove) refresh_button.remove();
        refresh_button = null;
    }

    function manualRefresh(kind) {
        kind = listConf(kind).kind;

        if (syncState(kind).running) {
            notify('Кинопоиск: обновление уже идёт');
            return;
        }

        updateRefreshState(true);
        syncUserRatings(true);
        syncFull(kind, { fresh: true, manual: true });
    }

    function prepareRender(items) {
        var ratings = getUserRatings();

        items.forEach(function (item) {
            var value;

            if (!item) return;

            value = Number(ratings[kpKey(item)]) || 0;
            if (value) item._kp_user_rating = value;
        });

        return items;
    }

    function appendChunks(comp, items) {
        if (!items || !items.length) return;

        var index = 0;

        function step() {
            var chunk;

            if (!comp || comp._kp_destroyed) return;

            chunk = items.slice(index, index + 30);
            index += chunk.length;

            if (chunk.length) {
                prepareRender(chunk);

                comp.loaded.push(chunk);
                comp.emit('pushLoaded');
            }

            if (index < items.length) {
                setTimeout(step, 16);
            }
        }

        step();
    }

    function isKinopoiskComponent(name) {
        return name === LISTS.planned.component || name === LISTS.watched.component;
    }

    function refreshActive() {
        try {
            var current = Lampa.Activity.active();

            if (current && isKinopoiskComponent(current.component)) Lampa.Activity.refresh();
        } catch (e) {}
    }

    function appendNew(items) {
        var comp = active_comp;

        if (!items || !items.length) return;

        if (!comp || comp._kp_destroyed) return;
        if (comp._kp_list !== itemKind(items[0])) return;

        // не трогаем DOM, если пользователь уже ушел с раздела
        try {
            var current = Lampa.Activity.active();

            if (!current || current.component !== listConf(comp._kp_list).component) return;
        } catch (e) {}

        if (!comp._kp_built) {
            if (comp._kp_empty) refreshActive();
            return;
        }

        appendChunks(comp, items);
    }

    // ---------------------------------------------------------------------
    // Отметить просмотренным из «Буду смотреть»
    //
    // Долгое нажатие на карточку открывает штатное меню Лампы. В него
    // добавляется пункт «Просмотрено», после которого выбирается оценка
    // 1-10 (или «Без оценки»). прокси v8 убирает фильм из «Буду смотреть»,
    // ставит реакцию WATCHED и оценку на Кинопоиске, а локальный кэш
    // перестраивается сразу, не дожидаясь следующей синхронизации.
    // ---------------------------------------------------------------------

    var reaction_busy = false;
    // Не отправлять повторно «Просмотрено» на КП из-за нашего же
    // добавления в историю и из-за серии одинаковых событий Лампы.
    var history_ignore = {};
    var history_sync_at = {};
    var history_syncing = false;
    var history_queued_ids = {};
    var favorite_add_orig = null;
    var favorite_toggle_orig = null;
    // Пользовательские добавления в «Историю»: только для них показываем выбор
    // оценки. Программные добавления из синхронизации сюда не попадают.
    var history_user_intents = {};
    // Обратная синхронизация «Позже» Лампы -> «Буду смотреть» Кинопоиска.
    var later_ignore = {};
    var later_sync_at = {};
    var later_syncing = false;
    var later_queued_ids = {};
    var later_user_intents = {};

    // Запуск просмотра торрента: фильм сразу отмечается просмотренным,
    // а оценка спрашивается при следующем открытии Лампы.
    var PENDING_WATCHED = 'kinopoisk_pending_watched';
    var PENDING_RATINGS = 'kinopoisk_pending_ratings';
    var PENDING_LIMIT = 50;
    var PENDING_ATTEMPTS = 10;
    var history_play_intents = {};
    var pending_watched_busy = false;
    var pending_prompt_timer = null;
    var pending_prompt_opened = false;
    var pending_prompt_paused = false;
    // Время загрузки плагина: оценки, поставленные в очередь во время этой
    // сессии, спрашиваем только при следующем открытии Лампы.
    var pending_session_at = Date.now();

    // Личные оценки пользователя на Кинопоиске: { kinopoisk_id: 1..10 }.
    var RATINGS_STORAGE = 'kinopoisk_user_ratings';
    var RATINGS_SYNC = 'kinopoisk_ratings_sync';
    var RATINGS_INTERVAL = 30 * 60 * 1000;
    var ratings_busy = false;

    // Какие фильмы из «Просмотрено» уже перенесены в историю Лампы.
    var WATCHED_SEEN = 'kinopoisk_watched_seen';
    // Версия списка: v1 помечала все фильмы, хотя переносила только 20.
    var WATCHED_SEEN_VERSION = 'kinopoisk_watched_seen_version';

    function say(message) {
        try {
            Lampa.Noty.show(message);
        } catch (e) {
            log(message);
        }
    }

    function reactionErrorText(error) {
        var message = error && error.data && error.data.errors &&
            error.data.errors[0] && error.data.errors[0].message;

        return message ? 'Кинопоиск: ' + message : proxyMessage(error);
    }

    function requestReaction(movieId, rate, callback) {
        var proxy = getProxyUrl();
        var payload = {
            oauth: Lampa.Storage.get('kinopoisk_access_token', ''),
            action: 'watched',
            movieId: String(movieId),
            rate: Number(rate) || 0
        };
        var proxy_key = Lampa.Storage.get('kinopoisk_proxy_key', '');
        var params = { type: 'post', timeout: 40000 };

        if (proxy_key) payload.key = proxy_key;

        function done(data) {
            callback(null, data || {});
        }

        function failed(error) {
            callback(error || { status: 0 });
        }

        // Мутаций до трех подряд, поэтому таймаут больше, чем у списков.
        var handled = jsonRequest('POST', proxy, payload, params.timeout, function (request_error, data) {
            if (request_error) callback(request_error, data || {});
            else done(data);
        });

        if (handled) return;

        if (network.quiet) network.quiet(proxy, done, failed, payload, params);
        else network.silent(proxy, done, failed, payload, params);
    }

    // Добавление фильма в «Буду смотреть» (из списка «Позже» Лампы).
    function requestPlanned(movieId, callback) {
        var proxy = getProxyUrl();
        var payload = {
            oauth: Lampa.Storage.get('kinopoisk_access_token', ''),
            action: 'planned',
            movieId: String(movieId)
        };
        var proxy_key = Lampa.Storage.get('kinopoisk_proxy_key', '');
        var params = { type: 'post', timeout: 40000 };

        if (proxy_key) payload.key = proxy_key;

        function done(data) {
            callback(null, data || {});
        }

        function failed(error) {
            callback(error || { status: 0 });
        }

        var handled = jsonRequest('POST', proxy, payload, params.timeout, function (request_error, data) {
            if (request_error) callback(request_error, data || {});
            else done(data);
        });

        if (handled) return;

        if (network.quiet) network.quiet(proxy, done, failed, payload, params);
        else network.silent(proxy, done, failed, payload, params);
    }

    // Обратный поиск kinopoisk_id по TMDB-id через alloha (через прокси).
    function requestAllohaTmdb(tmdb, callback) {
        var proxy = getProxyUrl();
        var payload = { allohaTmdb: String(tmdb) };
        var proxy_key = Lampa.Storage.get('kinopoisk_proxy_key', '');
        var params = { type: 'post', timeout: 20000 };

        if (proxy_key) payload.key = proxy_key;

        if (!proxy) {
            callback('');
            return;
        }

        function done(data) {
            var kp = data && data.status === 'success' && data.data ? String(data.data.id_kp || '') : '';

            callback(/^\d{1,12}$/.test(kp) ? kp : '');
        }

        function failed() {
            callback('');
        }

        var handled = jsonRequest('POST', proxy, payload, params.timeout, function (request_error, data) {
            if (request_error) failed();
            else done(data);
        });

        if (handled) return;

        if (network.quiet) network.quiet(proxy, done, failed, payload, params);
        else network.silent(proxy, done, failed, payload, params);
    }

    // Изменение только оценки у фильма из «Просмотрено» (без переноса списков).
    function requestRate(movieId, rate, callback) {
        var proxy = getProxyUrl();
        var payload = {
            oauth: Lampa.Storage.get('kinopoisk_access_token', ''),
            action: 'rate',
            movieId: String(movieId),
            rate: Number(rate) || 0
        };
        var proxy_key = Lampa.Storage.get('kinopoisk_proxy_key', '');
        var params = { type: 'post', timeout: 40000 };

        if (proxy_key) payload.key = proxy_key;

        function done(data) {
            callback(null, data || {});
        }

        function failed(error) {
            callback(error || { status: 0 });
        }

        var handled = jsonRequest('POST', proxy, payload, params.timeout, function (request_error, data) {
            if (request_error) callback(request_error, data || {});
            else done(data);
        });

        if (handled) return;

        if (network.quiet) network.quiet(proxy, done, failed, payload, params);
        else network.silent(proxy, done, failed, payload, params);
    }

    function getUserRatings() {
        var map = Lampa.Storage.get(RATINGS_STORAGE, {});
        var result = {};

        if (typeof map === 'string') {
            try {
                map = JSON.parse(map);
            } catch (e) {
                map = {};
            }
        }

        if (map && typeof map === 'object') {
            Object.keys(map).forEach(function (key) {
                var value = Number(map[key]);

                if (value > 0 && value <= 10) result[key] = value;
            });
        }

        return result;
    }

    function saveUserRatings(map) {
        Lampa.Storage.set(RATINGS_STORAGE, map || {});
        Lampa.Storage.set(RATINGS_SYNC, Date.now());
    }

    function rememberUserRating(kp, rate) {
        var map;

        if (!kp || !rate) return;

        map = getUserRatings();
        map[String(kp)] = Number(rate);

        saveUserRatings(map);
        // Оценка уже стоит — отложенный вопрос об оценке не нужен.
        removePendingRating(kp);
    }

    function forgetUserRating(kp) {
        var map;

        if (!kp) return;

        map = getUserRatings();

        if (!map.hasOwnProperty(String(kp))) return;

        delete map[String(kp)];

        saveUserRatings(map);
    }

    function requestRatings(callback, fresh) {
        var proxy = getProxyUrl();
        var payload = {
            oauth: Lampa.Storage.get('kinopoisk_access_token', ''),
            action: 'ratings'
        };
        var proxy_key = Lampa.Storage.get('kinopoisk_proxy_key', '');
        var params = { type: 'post', timeout: 60000 };

        if (proxy_key) payload.key = proxy_key;
        if (fresh) payload.fresh = true;

        function done(data) {
            callback(null, data || {});
        }

        function failed(error) {
            callback(error || { status: 0 });
        }

        var handled = jsonRequest('POST', proxy, payload, params.timeout, function (request_error, data) {
            if (request_error) callback(request_error, data || {});
            else done(data);
        });

        if (handled) return;

        if (network.quiet) network.quiet(proxy, done, failed, payload, params);
        else network.silent(proxy, done, failed, payload, params);
    }

    // Бейдж личной оценки Кинопоиска: тот же размер, что у рейтинга
    // TMDB, но внизу слева и с оранжевой заливкой.
    function updateUserVote(card) {
        var data = card && card.data;
        var node = card && (card.card || card.html);
        var view;
        var badge;
        var vote;

        if (!data || !node) return;

        if (!node.querySelector && node[0]) node = node[0];
        if (!node.querySelector) return;

        vote = Number(data._kp_user_rating) || 0;
        view = node.querySelector('.card__view');

        if (!view) return;

        badge = view.querySelector('.kp-user-vote');

        if (!vote) {
            if (badge && badge.parentNode) badge.parentNode.removeChild(badge);
            return;
        }

        if (!badge) {
            badge = document.createElement('div');
            badge.className = 'kp-user-vote';
            view.appendChild(badge);
        }

        badge.innerText = vote >= 10 ? '10' : String(vote);
        badge.style.cssText = 'position:absolute;left:0.3em;bottom:0.3em;background:rgba(255,92,0,0.5);color:#fff;' +
            'font-size:1.3em;font-weight:700;padding:0.2em 0.5em;border-radius:1em;z-index:1;line-height:1;';
    }

    function applyUserRatings(authoritative) {
        var map = getUserRatings();
        var changed = false;

        [LIST_PLANNED, LIST_WATCHED].forEach(function (kind) {
            var movies = getCachedMovies(kind);
            var list_changed = false;

            movies.forEach(function (item) {
                var value = Number(map[kpKey(item)]) || 0;

                if (value) {
                    if (item._kp_user_rating !== value) {
                        item._kp_user_rating = value;
                        list_changed = true;
                    }
                } else if (authoritative && item._kp_user_rating) {
                    delete item._kp_user_rating;
                    list_changed = true;
                }
            });

            if (list_changed) {
                Lampa.Storage.set(listConf(kind).storage, movies);
                changed = true;
            }
        });

        if (changed) refreshActive();
    }

    function syncUserRatings(force) {
        var last = Number(Lampa.Storage.get(RATINGS_SYNC, 0)) || 0;

        if (ratings_busy) return;
        if (!force && last && Date.now() - last < RATINGS_INTERVAL) {
            applyUserRatings(false);
            return;
        }
        if (String(Lampa.Storage.get('kinopoisk_enabled', false)) !== 'true') return;
        if (!Lampa.Storage.get('kinopoisk_access_token', '')) return;
        if (!getProxyUrl()) return;

        ratings_busy = true;

        requestRatings(function (error, data) {
            var meta = data && data.meta;
            var ratings = data && data.data && data.data.ratings;

            ratings_busy = false;

            if (error || !meta || meta.action !== 'ratings' || !meta.ok || !ratings) return;

            saveUserRatings(ratings);
            applyUserRatings(true);
            pruneRatedPendingRatings();
        }, !!force);
    }

    function favoriteIdMap(type) {
        var result = {};
        var cards = [];

        try {
            if (Lampa.Favorite && typeof Lampa.Favorite.get === 'function') {
                cards = Lampa.Favorite.get({ type: type }) || [];
            }
        } catch (e) {
            log('Favorite get error', e);
        }

        cards.forEach(function (card) {
            if (card && card.id != null) result[String(card.id)] = 1;
        });

        return result;
    }

    function markHistoryUserIntent(card) {
        if (!card || card.id == null) return;

        history_user_intents[String(card.id)] = Date.now();
    }

    function takeHistoryUserIntent(card) {
        return takeUserIntent(history_user_intents, card);
    }

    // Запуск воспроизведения (Favorite.add('history') из плеера/торрентов)
    // обрабатывается сразу в перехватчике, без окна оценки на событие.
    function markPlaybackIntent(card) {
        if (!card || card.id == null) return;

        history_play_intents[String(card.id)] = Date.now();
    }

    function takePlaybackIntent(card) {
        return takeUserIntent(history_play_intents, card);
    }

    function markLaterUserIntent(card) {
        if (!card || card.id == null) return;

        later_user_intents[String(card.id)] = Date.now();
    }

    function takeLaterUserIntent(card) {
        return takeUserIntent(later_user_intents, card);
    }

    function takeUserIntent(map, card) {
        var key;
        var at;

        if (!card || card.id == null) return false;

        key = String(card.id);
        at = map[key];

        if (!at) return false;

        delete map[key];

        return Date.now() - at < 10 * 60 * 1000;
    }

    // Наши собственные добавления в закладки идут мимо обёрток, поэтому не
    // считаются пользовательскими: на ТВ события аккаунта приходят с задержкой,
    // и по ним не должен открываться выбор оценки.
    function installFavoriteHooks() {
        if (favorite_add_orig || !Lampa.Favorite) return;
        if (typeof Lampa.Favorite.add !== 'function') return;

        favorite_add_orig = Lampa.Favorite.add;

        try {
            Lampa.Favorite.add = function (where, card, limit) {
                var result;

                if (where === 'history') markPlaybackIntent(card);
                else if (where === 'wath') markLaterUserIntent(card);

                result = favorite_add_orig.apply(Lampa.Favorite, arguments);

                // Favorite.add('history') вызывается плеером при запуске
                // торрента (в т.ч. «Одной кнопкой»): сразу отмечаем фильм
                // просмотренным, пока Лампа не ушла в фон под плеером.
                if (where === 'history') {
                    try {
                        handlePlaybackStart(card);
                    } catch (e) {
                        log('Playback start error', e);
                    }
                }

                return result;
            };
        } catch (e) {
            favorite_add_orig = null;
            log('Favorite add hook error', e);
        }

        if (typeof Lampa.Favorite.toggle !== 'function') return;

        favorite_toggle_orig = Lampa.Favorite.toggle;

        try {
            Lampa.Favorite.toggle = function (where, card) {
                var status = null;

                if ((where === 'history' || where === 'wath') && card && card.id != null) {
                    try {
                        status = typeof Lampa.Favorite.check === 'function' ? Lampa.Favorite.check(card) : null;
                    } catch (e) {}

                    if (where === 'history') {
                        if (status && status.history) delete history_user_intents[String(card.id)];
                        else markHistoryUserIntent(card);
                    } else {
                        if (status && status.wath) delete later_user_intents[String(card.id)];
                        else markLaterUserIntent(card);
                    }
                }

                return favorite_toggle_orig.apply(Lampa.Favorite, arguments);
            };
        } catch (e) {
            favorite_toggle_orig = null;
            log('Favorite toggle hook error', e);
        }
    }

    var account_push_queue = [];
    var account_push_timer = null;
    var account_push_refresh = null;
    var account_push_active = 0;
    var account_push_pause_until = 0;
    var account_push_pause_ms = 20000;
    var account_push_done = 0;
    var ACCOUNT_PUSH_GAP = 700;

    function accountSyncActive() {
        try {
            return !!(Lampa.Account && Lampa.Account.Permit && Lampa.Account.Permit.sync);
        } catch (e) {
            return false;
        }
    }

    function cleanBookmarkCard(card) {
        var result = {};

        Object.keys(card || {}).forEach(function (key) {
            if (key.charAt(0) === '_' || key === 'params') return;
            result[key] = card[key];
        });

        return result;
    }

    function accountApiUrl(path) {
        var proto = Lampa.Utils && typeof Lampa.Utils.protocol === 'function'
            ? Lampa.Utils.protocol()
            : location.protocol + '//';

        return proto + Lampa.Manifest.cub_domain + '/api/' + path;
    }

    function accountPushBookmark(type, card, callback) {
        var permit = Lampa.Account && Lampa.Account.Permit;
        var account = permit && permit.account;
        var token = permit && permit.token;
        var profile = account && account.profile && account.profile.id;

        if (!token || !profile) {
            callback(false, { status: 403 });
            return;
        }

        var post = {
            type: type,
            data: JSON.stringify(cleanBookmarkCard(card)),
            card_id: card.id,
            id: 0
        };

        network.quiet(
            accountApiUrl('bookmarks/add'),
            function (data) {
                if (data && data.secuses === false) callback(false, data);
                else callback(true, data);
            },
            function (err) {
                callback(false, err || {});
            },
            post,
            {
                timeout: 8000,
                headers: {
                    token: token,
                    profile: profile
                }
            }
        );
    }

    function accountRateLimited(err) {
        if (!err) return false;
        if (Number(err.status) === 429) return true;

        try {
            if (err.responseJSON && Number(err.responseJSON.code) === 429) return true;
            if (err.responseText && (/"code"\s*:\s*429/.test(err.responseText) || err.responseText.indexOf('Превышен лимит') >= 0)) return true;
        } catch (e) {}

        return false;
    }

    function accountRefreshBookmarksSoon() {
        if (account_push_refresh) return;

        account_push_refresh = setTimeout(function () {
            account_push_refresh = null;

            if (!Lampa.Account || !Lampa.Account.Bookmarks || typeof Lampa.Account.Bookmarks.update !== 'function') return;

            try {
                Lampa.Account.Bookmarks.update(function () {
                    try {
                        Lampa.Listener.send('state:changed', {
                            target: 'favorite',
                            reason: 'update'
                        });
                    } catch (e) {}
                });
            } catch (e) {
                log('Bookmarks refresh error', e);
            }
        }, 2000);
    }

    function accountSchedulePump(delay) {
        if (account_push_timer) return;

        account_push_timer = setTimeout(function () {
            account_push_timer = null;
            accountPumpBookmarks();
        }, Math.max(0, delay || 0));
    }

    // В облачном режиме Lampa отправляет закладки строго по одной, поэтому
    // массовый перенос идёт медленно и легко упирается в лимит запросов (429).
    // Шлём по одной с паузами, а при 429 выдерживаем увеличивающуюся паузу.
    function accountPumpBookmarks() {
        var now;
        var task;

        if (account_push_timer || account_push_active || !account_push_queue.length) return;

        now = Date.now();

        if (now < account_push_pause_until) {
            accountSchedulePump(account_push_pause_until - now);
            return;
        }

        task = account_push_queue.shift();
        account_push_active = 1;

        accountPushBookmark(task.type, task.card, function (ok, info) {
            account_push_active = 0;

            if (ok) {
                account_push_done++;
                account_push_pause_ms = 20000;
            } else if (accountRateLimited(info)) {
                account_push_queue.unshift(task);
                account_push_pause_until = Date.now() + account_push_pause_ms;
                account_push_pause_ms = Math.min(account_push_pause_ms * 2, 300000);
                accountSchedulePump(account_push_pause_until - Date.now());
                return;
            } else {
                log('Account bookmark push failed', task.type, task.card && task.card.id);

                if ((task.attempts || 0) < 2) {
                    task.attempts = (task.attempts || 0) + 1;
                    account_push_queue.push(task);
                }
            }

            if (!account_push_queue.length) {
                accountRefreshBookmarksSoon();
            } else if (account_push_done && account_push_done % 50 === 0) {
                accountRefreshBookmarksSoon();
            }

            accountSchedulePump(ACCOUNT_PUSH_GAP);
        });
    }

    function accountQueueBookmark(type, card) {
        account_push_queue.push({ type: type, card: card });
        accountPumpBookmarks();
    }

    function favoriteAddInternal(where, card, limit) {
        if (accountSyncActive() && card && card.id != null) {
            // В облачном режиме истории Lampa ведётся отдельно (watch_history);
            // закладки type=history через API не отображаются в её списке.
            if (where === 'history') return;

            if (where === 'wath') {
                accountQueueBookmark(where, card);
                return;
            }
        }

        var fn = favorite_add_orig || (Lampa.Favorite && Lampa.Favorite.add);

        if (typeof fn !== 'function') return;

        fn.call(Lampa.Favorite, where, card, limit);
    }

    // Добавляем фильм в закладку «История» Лампы. Если TMDB-id ещё не
    // догрузился, откладываем до завершения обогащения — Favorite.add
    // опирается на card.id.
    function addToHistory(item) {
        if (!item) return;
        if (!item.id) {
            item._kp_history_pending = true;
            return;
        }

        delete item._kp_history_pending;

        var kp = kpKey(item);
        if (kp) history_ignore[kp] = Date.now();
        history_queued_ids[String(item.id)] = Date.now();

        try {
            favoriteAddInternal('history', item);
        } catch (e) {
            log('History add error', e);
        }
    }

    // Добавляем фильм из «Буду смотреть» в закладку «Позже» Лампы.
    function addToLater(item) {
        if (!item) return;
        if (!item.id) {
            item._kp_later_pending = true;
            return;
        }

        delete item._kp_later_pending;

        var kp = kpKey(item);
        if (kp) later_ignore[kp] = Date.now();
        later_queued_ids[String(item.id)] = Date.now();

        try {
            favoriteAddInternal('wath', item);
        } catch (e) {
            log('Later add error', e);
        }
    }

    function queuedRecently(map, id) {
        var at = map[String(id)];

        if (!at) return false;

        if (Date.now() - at > 10 * 60 * 1000) {
            delete map[String(id)];
            return false;
        }

        return true;
    }

    // При включённой синхронизации аккаунта закладки сначала загружаются
    // с сервера: дожидаемся этого, иначе перенос увидит пустой список и
    // поставит в облачную очередь дубли уже существующих закладок.
    function whenAccountBookmarksReady(callback) {
        var sync = false;

        try {
            sync = !!(Lampa.Account && Lampa.Account.Permit && Lampa.Account.Permit.sync);
        } catch (e) {}

        if (!sync) {
            callback();
            return;
        }

        var done = false;

        function run() {
            if (done) return;
            done = true;
            callback();
        }

        try {
            if (Lampa.Account.Bookmarks && typeof Lampa.Account.Bookmarks.update === 'function') {
                Lampa.Account.Bookmarks.update(run);
                return;
            }
        } catch (e) {
            log('Bookmarks wait error', e);
        }

        run();
    }

    function laterSyncEnabled() {
        var value = Lampa.Storage.get('kinopoisk_sync_planned_to_later', true);

        return !(value === false || value === 'false' || value === 0 || value === '0');
    }

    function getWatchedSeen() {
        var value = Lampa.Storage.get(WATCHED_SEEN, {});
        var result = {};

        if (typeof value === 'string') {
            try {
                value = JSON.parse(value);
            } catch (e) {
                value = {};
            }
        }

        if (value && typeof value === 'object') {
            Object.keys(value).forEach(function (key) {
                result[key] = 1;
            });
        }

        return result;
    }

    function saveWatchedSeen(seen) {
        Lampa.Storage.set(WATCHED_SEEN, seen || {});
    }

    function markWatchedSeen(kp) {
        var seen;

        if (!kp) return;

        seen = getWatchedSeen();
        seen[String(kp)] = 1;
        saveWatchedSeen(seen);
    }

    // Новые фильмы из «Просмотрено» Кинопоиска добавляем в историю Лампы.
    // На первом запуске — только свежие, чтобы не залить всю историю.
    function ensureWatchedSeenVersion() {
        if (Number(Lampa.Storage.get(WATCHED_SEEN_VERSION, 0)) >= 2) return;

        // Старая версия помечала все фильмы перенесёнными, но добавляла
        // только 20. Сбрасываем список один раз, чтобы перенеслись все.
        Lampa.Storage.set(WATCHED_SEEN, {});
        Lampa.Storage.set(WATCHED_SEEN_VERSION, 2);
    }

    function syncWatchedToHistory() {
        if (history_syncing) return;

        history_syncing = true;
        whenAccountBookmarksReady(runWatchedToHistorySync);
    }

    function runWatchedToHistorySync() {
        var movies;
        var seen;
        var existing;
        var pending = [];

        movies = getCachedMovies(LIST_WATCHED);
        if (!movies.length) {
            history_syncing = false;
            return;
        }

        ensureWatchedSeenVersion();

        seen = getWatchedSeen();
        existing = favoriteIdMap('history');

        movies.forEach(function (item) {
            var kp = kpKey(item);

            if (!kp) return;

            // Сверяемся с фактическим содержимым закладок Лампы, а не только
            // со служебной картой: если история Лампы потеряла записи, фильмы
            // из «Просмотрено» добавятся снова.
            if (item.id != null && (existing[String(item.id)] || queuedRecently(history_queued_ids, item.id))) {
                if (!seen[kp]) seen[kp] = 1;
                return;
            }

            pending.push(item);
        });

        if (!pending.length) {
            saveWatchedSeen(seen);
            history_syncing = false;
            return;
        }

        // Добавляем от старых к новым, чтобы свежие оказались сверху истории.
        pending.reverse();

        // Добавляем порциями, чтобы сотни записей не подвесили Лампу.
        (function step() {
            var chunk = pending.splice(0, 20);

            chunk.forEach(function (movie) {
                addToHistory(movie);

                var key = kpKey(movie);
                if (key) seen[key] = 1;
            });

            saveWatchedSeen(seen);

            if (pending.length) setTimeout(step, 60);
            else history_syncing = false;
        })();
    }

    // Переносим «Буду смотреть» Кинопоиска в список «Позже» Лампы.
    function syncPlannedToLater() {
        if (later_syncing) return;
        if (String(Lampa.Storage.get('kinopoisk_enabled', false)) !== 'true') return;
        if (!laterSyncEnabled()) return;

        later_syncing = true;
        whenAccountBookmarksReady(runPlannedToLaterSync);
    }

    function runPlannedToLaterSync() {
        var movies;
        var existing;
        var pending = [];

        movies = getCachedMovies(LIST_PLANNED);
        if (!movies.length) {
            later_syncing = false;
            return;
        }

        existing = favoriteIdMap('wath');

        movies.forEach(function (item) {
            if (!item) return;
            if (item.id != null && (existing[String(item.id)] || queuedRecently(later_queued_ids, item.id))) return;

            pending.push(item);
        });

        if (!pending.length) {
            later_syncing = false;
            return;
        }

        pending.reverse();

        (function step() {
            var chunk = pending.splice(0, 20);

            chunk.forEach(function (item) {
                addToLater(item);
            });

            if (pending.length) setTimeout(step, 80);
            else later_syncing = false;
        })();
    }

    function findPlannedByKp(kp) {
        var movies = getCachedMovies(LIST_PLANNED);

        for (var i = 0; i < movies.length; i++) {
            if (kpKey(movies[i]) === kp) return movies[i];
        }

        return null;
    }

    // Лампа может сохранить карточку без наших полей, поэтому ищем
    // Кинопоиск-id и по TMDB-id среди закэшированных фильмов.
    function findKpByTmdb(tmdb) {
        var lists = [getCachedMovies(LIST_PLANNED), getCachedMovies(LIST_WATCHED)];
        var i;
        var j;
        var item;

        for (i = 0; i < lists.length; i++) {
            for (j = 0; j < lists[i].length; j++) {
                item = lists[i][j];

                if (item && item.id && String(item.id) === String(tmdb)) return kpKey(item);
            }
        }

        return '';
    }

    // Обратная связь: фильм добавили в список «Позже» Лампы — добавляем его
    // в «Буду смотреть» на Кинопоиске. kinopoisk_id обычно уже есть в карточке
    // (CUB и карточки плагина); иначе ищем по TMDB-id через alloha.
    function addPlannedToKinopoisk(kp) {
        var now = Date.now();

        if (!kp) return;
        if (later_ignore[kp] && now - later_ignore[kp] < 30000) return;
        if (findPlannedByKp(kp)) return;
        if (later_sync_at[kp] && now - later_sync_at[kp] < 5000) return;

        later_sync_at[kp] = now;

        requestPlanned(kp, function (error, data) {
            var meta = data && data.meta;

            if (error) {
                log('Planned add error', error);
                return;
            }

            if (!meta || meta.action !== 'planned') {
                log('Planned add unsupported proxy');
                return;
            }

            if (!meta.ok) {
                log('Planned add failed', meta.message);
                notify(meta.message ? 'Кинопоиск: ' + meta.message : 'Кинопоиск не добавил фильм в «Буду смотреть»');
                return;
            }

            resetListSync(LIST_PLANNED);
            notify('Кинопоиск: добавлено в «Буду смотреть»');
        });
    }

    function syncLaterToKinopoisk(card) {
        var kp;
        var now;
        var tmdbKey;

        if (!card) return;
        if (String(Lampa.Storage.get('kinopoisk_enabled', false)) !== 'true') return;
        if (!Lampa.Storage.get('kinopoisk_access_token', '')) return;
        if (!getProxyUrl()) return;

        kp = card.kinopoisk_id ? String(card.kinopoisk_id) : (card.kp_id ? String(card.kp_id) : '');
        if (!kp && card.id) kp = findKpByTmdb(card.id);

        if (kp) {
            addPlannedToKinopoisk(kp);
            return;
        }

        if (!card.id) return;

        now = Date.now();
        tmdbKey = 'tmdb:' + card.id;

        if (later_sync_at[tmdbKey] && now - later_sync_at[tmdbKey] < 5000) return;

        later_sync_at[tmdbKey] = now;

        requestAllohaTmdb(card.id, function (found) {
            if (!found) {
                log('Kp id not found for tmdb', card.id);
                notify('Кинопоиск: не удалось найти фильм для «Буду смотреть»');
                return;
            }

            addPlannedToKinopoisk(found);
        });
    }

    function updateCachedMovieRating(kp, rate) {
        var changed = false;
        var comp;

        if (!kp) return;

        [LIST_PLANNED, LIST_WATCHED].forEach(function (kind) {
            var movies = getCachedMovies(kind);
            var list_changed = false;

            movies.forEach(function (movie) {
                if (kpKey(movie) !== kp) return;

                if (rate) movie._kp_user_rating = rate;
                else delete movie._kp_user_rating;

                list_changed = true;
            });

            if (list_changed) {
                Lampa.Storage.set(listConf(kind).storage, movies);
                changed = true;
            }
        });

        if (rate) rememberUserRating(kp, rate);
        else forgetUserRating(kp);

        if (!changed) return;

        comp = active_comp;
        if (!comp || comp._kp_destroyed || !comp.items) return;

        for (var i = 0; i < comp.items.length; i++) {
            if (comp.items[i] && comp.items[i].data && kpKey(comp.items[i].data) === kp) {
                updateUserVote(comp.items[i]);
            }
        }
    }

    function sendHistoryReaction(kp, rate) {
        requestReaction(kp, rate, function (error, data) {
            var meta = data && data.meta;
            var item;

            if (error || !meta || meta.action !== 'watched' || !meta.ok) return;

            item = findPlannedByKp(kp);

            if (item) {
                history_ignore[kp] = Date.now();
                markWatchedSeen(kp);
                moveToWatched(item, rate);
                return;
            }

            // Фильма не было в «Буду смотреть»: обновляем оценку в уже
            // закэшированных списках и в карте личных оценок.
            updateCachedMovieRating(kp, rate);
        });
    }

    function syncHistoryWithKp(card, kp) {
        var now = Date.now();
        var title = card && (card.title || card.name) ? (card.title || card.name) : 'Фильм';
        var current = Number(card && card._kp_user_rating) || Number(getUserRatings()[kp]) || 0;
        var answered = false;

        if (!kp) return;
        if (history_ignore[kp] && now - history_ignore[kp] < 30000) return;
        if (history_sync_at[kp] && now - history_sync_at[kp] < 60000) return;

        history_sync_at[kp] = now;

        function finish(rate) {
            if (answered) return;
            answered = true;

            toggleContent();
            sendHistoryReaction(kp, rate);
        }

        if (!Lampa.Select || typeof Lampa.Select.show !== 'function') {
            finish(0);
            return;
        }

        try {
            Lampa.Select.show({
                title: 'Просмотрено: ' + title,
                items: ratingItems(current),
                onSelect: function (element) {
                    finish(Number(element.value) || 0);
                },
                onBack: function () {
                    // Закрыли выбор оценки — всё равно отмечаем просмотренным.
                    finish(0);
                }
            });
        } catch (e) {
            log('History rating menu error', e);
            finish(0);
        }
    }

    // Обратная связь: фильм добавили в историю Лампы (вручную или после
    // просмотра) — отмечаем его просмотренным на Кинопоиске и сразу
    // предлагаем поставить оценку.
    function syncHistoryToKinopoisk(card) {
        var now;
        var kp;
        var tmdbKey;

        if (!card) return;
        if (String(Lampa.Storage.get('kinopoisk_enabled', false)) !== 'true') return;
        if (!Lampa.Storage.get('kinopoisk_access_token', '')) return;
        if (!getProxyUrl()) return;

        kp = card.kinopoisk_id ? String(card.kinopoisk_id) : (card.kp_id ? String(card.kp_id) : '');
        if (!kp && card.id) kp = findKpByTmdb(card.id);

        if (kp) {
            syncHistoryWithKp(card, kp);
            return;
        }

        if (!card.id) return;

        now = Date.now();
        tmdbKey = 'tmdb:' + card.id;

        if (history_sync_at[tmdbKey] && now - history_sync_at[tmdbKey] < 5000) return;
        if (history_ignore[tmdbKey] && now - history_ignore[tmdbKey] < 30000) return;

        history_sync_at[tmdbKey] = now;

        requestAllohaTmdb(card.id, function (found) {
            if (!found) {
                log('Kp id not found for history tmdb', card.id);
                return;
            }

            syncHistoryWithKp(card, found);
        });
    }

    // ---------------------------------------------------------------------
    // Запуск просмотра торрента → сразу «Просмотрено»
    //
    // Favorite.add('history', ...) вызывается плеером в момент запуска
    // торрента (штатные торренты, «Одна кнопка»), до открытия плеера.
    // Фильм сразу отправляется в «Просмотрено» Кинопоиска (прокси сам
    // убирает его из «Буду смотреть») и удаляется из «Позже» Лампы.
    // Оценка не спрашивается поверх плеера: фильм кладётся в очередь
    // kinopoisk_pending_ratings, и окно оценки показывается при следующем
    // открытии Лампы. Если оценка уже стоит — окно не открывается.
    // Запрос на «Просмотрено» тоже сохраняется в очереди и досылается при
    // следующем запуске, если Лампа не успела его отправить.
    // ---------------------------------------------------------------------

    function readPendingList(key) {
        var list = Lampa.Storage.get(key, []);

        if (typeof list === 'string') {
            try {
                list = JSON.parse(list);
            } catch (e) {
                list = [];
            }
        }

        if (!Array.isArray(list)) return [];

        return list.filter(function (entry) {
            return entry && typeof entry === 'object';
        });
    }

    function savePendingList(key, list) {
        Lampa.Storage.set(key, Array.isArray(list) ? list : []);
    }

    function playbackTitle(card) {
        if (!card) return 'Фильм';

        return String(card.title || card.name || card.original_title || card.original_name || 'Фильм');
    }

    function playbackCardCopy(card) {
        var keys = ['id', 'kinopoisk_id', 'kp_id', 'title', 'name', 'original_title', 'original_name',
            'poster', 'poster_path', 'release_date', 'first_air_date', 'vote_average', 'source',
            '_kp_series', '_kp_user_rating'];
        var result = {};

        if (!card) return result;

        keys.forEach(function (key) {
            if (card[key] !== undefined && card[key] !== null) result[key] = card[key];
        });

        return result;
    }

    function cardKinopoiskId(card) {
        var value = '';

        if (!card) return '';

        if (card.kinopoisk_id) value = card.kinopoisk_id;
        else if (card.kp_id) value = card.kp_id;

        value = String(value || '').trim();

        if (/^\d{1,12}$/.test(value)) return value;
        if (kpKey(card)) return kpKey(card);
        if (card.id) return findKpByTmdb(card.id);

        return '';
    }

    // Убираем фильм из «Позже» Лампы, минуя наш перехватчик toggle:
    // это не пользовательское добавление в «Позже» и не должно слать
    // обратный запрос в «Буду смотреть».
    function removeFromLater(card) {
        var fn = favorite_toggle_orig || (Lampa.Favorite && Lampa.Favorite.toggle);
        var status = null;

        if (!card || card.id == null || !Lampa.Favorite || typeof fn !== 'function') return;

        try {
            status = typeof Lampa.Favorite.check === 'function' ? Lampa.Favorite.check(card) : null;
        } catch (e) {}

        if (status && status.wath) {
            delete later_user_intents[String(card.id)];

            try {
                fn.call(Lampa.Favorite, 'wath', card);
            } catch (e) {
                log('Later remove error', e);
            }
        }
    }

    function findCachedByKp(kind, kp) {
        var movies = getCachedMovies(kind);

        for (var i = 0; i < movies.length; i++) {
            if (kpKey(movies[i]) === String(kp)) return movies[i];
        }

        return null;
    }

    function isKnownRated(kp, card) {
        var planned;
        var watched;

        if (!kp) return false;
        kp = String(kp);

        if (Number(getUserRatings()[kp]) > 0) return true;
        if (card && Number(card._kp_user_rating) > 0) return true;

        planned = findCachedByKp(LIST_PLANNED, kp);
        if (planned && Number(planned._kp_user_rating) > 0) return true;

        watched = findCachedByKp(LIST_WATCHED, kp);
        if (watched && Number(watched._kp_user_rating) > 0) return true;

        return false;
    }

    function pendingWatchedIndex(list, entry) {
        var kp = entry && entry.kp ? String(entry.kp) : '';
        var tmdb = entry && entry.tmdb ? String(entry.tmdb) : '';

        for (var i = 0; i < list.length; i++) {
            if (kp && String(list[i].kp || '') === kp) return i;
            if (!kp && tmdb && !list[i].kp && String(list[i].tmdb || '') === tmdb) return i;
        }

        return -1;
    }

    function queuePendingWatched(card, kp, tmdb) {
        var list = readPendingList(PENDING_WATCHED);
        var kpValue = kp ? String(kp) : '';
        var tmdbValue = tmdb != null && tmdb !== '' ? String(tmdb) : '';
        var found = null;

        list.forEach(function (entry) {
            if (found) return;
            if (kpValue && (String(entry.kp || '') === kpValue || (!entry.kp && tmdbValue && String(entry.tmdb || '') === tmdbValue))) found = entry;
            else if (!kpValue && tmdbValue && !entry.kp && String(entry.tmdb || '') === tmdbValue) found = entry;
        });

        if (found) {
            if (kpValue) found.kp = kpValue;
            if (tmdbValue) found.tmdb = tmdbValue;
            if (!found.card) found.card = playbackCardCopy(card);
            found.title = playbackTitle(card) || found.title;
            found.at = Date.now();
        } else {
            list.unshift({
                kp: kpValue,
                tmdb: tmdbValue,
                title: playbackTitle(card),
                card: playbackCardCopy(card),
                at: Date.now()
            });
        }

        if (list.length > PENDING_LIMIT) list = list.slice(0, PENDING_LIMIT);

        savePendingList(PENDING_WATCHED, list);
    }

    function removePendingWatchedEntry(entry) {
        var list = readPendingList(PENDING_WATCHED);
        var index = pendingWatchedIndex(list, entry);

        if (index < 0) return;

        list.splice(index, 1);
        savePendingList(PENDING_WATCHED, list);
    }

    function resolvePendingWatchedEntry(entry, kp) {
        var list = readPendingList(PENDING_WATCHED);
        var index = pendingWatchedIndex(list, entry);

        if (index < 0) return;

        list[index].kp = String(kp);

        // Убираем дубли того же фильма, стоящие в очереди после него.
        list = list.filter(function (other, i) {
            return i <= index || String(other.kp || '') !== String(kp);
        });

        savePendingList(PENDING_WATCHED, list);
    }

    function queuePendingRating(card, kp, at) {
        var list;
        var kpValue;
        var known;
        var exists = false;
        var filtered;

        if (!kp) return;

        kpValue = String(kp);
        known = isKnownRated(kpValue, card);
        list = readPendingList(PENDING_RATINGS);

        filtered = list.filter(function (entry) {
            return String(entry.kp || '') !== kpValue;
        });

        if (known) {
            if (filtered.length !== list.length) savePendingList(PENDING_RATINGS, filtered);
            return;
        }

        list.forEach(function (entry) {
            if (String(entry.kp || '') !== kpValue) return;

            exists = true;
            if (!entry.title) entry.title = playbackTitle(card);
        });

        if (!exists) {
            list.push({
                kp: kpValue,
                title: playbackTitle(card),
                at: Number(at) || Date.now()
            });
        }

        if (list.length > PENDING_LIMIT) list = list.slice(list.length - PENDING_LIMIT);

        savePendingList(PENDING_RATINGS, list);
    }

    function removePendingRating(kp) {
        var list;
        var filtered;

        if (!kp) return;

        list = readPendingList(PENDING_RATINGS);
        filtered = list.filter(function (entry) {
            return String(entry.kp || '') !== String(kp);
        });

        if (filtered.length !== list.length) savePendingList(PENDING_RATINGS, filtered);
    }

    function pruneRatedPendingRatings() {
        var list = readPendingList(PENDING_RATINGS);
        var filtered = list.filter(function (entry) {
            return entry && entry.kp && !isKnownRated(entry.kp);
        });

        if (filtered.length !== list.length) savePendingList(PENDING_RATINGS, filtered);
    }

    function playbackWatchedItem(card, kp) {
        var item = playbackCardCopy(card);

        item.kinopoisk_id = String(kp);
        item._kp_list = LIST_WATCHED;

        if (!item.poster && item.poster_path) item.poster = TMDB_IMAGE_BASE + item.poster_path;
        if (!item.title && !item.name) item.name = playbackTitle(card);

        return item;
    }

    function applyPlaybackWatched(entry) {
        var kp = entry && entry.kp ? String(entry.kp) : '';
        var item;
        var rate;

        if (!kp) return;

        item = findCachedByKp(LIST_PLANNED, kp) || findCachedByKp(LIST_WATCHED, kp) || playbackWatchedItem(entry.card, kp);
        if (!item.kinopoisk_id) item.kinopoisk_id = kp;

        rate = Number(getUserRatings()[kp]) || Number(item._kp_user_rating) || Number(entry.card && entry.card._kp_user_rating) || 0;

        // Оценку не сбрасываем: она уже могла стоять на Кинопоиске.
        moveToWatched(item, rate, true);
    }

    function sendPendingWatched(entry, callback) {
        requestReaction(entry.kp, 0, function (error, data) {
            var meta = data && data.meta;

            if (error) {
                log('Playback watched request failed', error.status || 0);
                callback(false, false);
                return;
            }

            // Старый прокси не знает action "watched": повторять бессмысленно.
            if (!meta || meta.action !== 'watched') {
                say('Просмотрено: обновите прокси до версии 8');
                callback(true, false);
                return;
            }

            if (!meta.ok) {
                log('Playback watched rejected', meta.message || '');
                callback(false, false);
                return;
            }

            callback(true, true);
        });
    }

    function flushPendingWatched() {
        var moved = false;
        var skipped = {};

        if (pending_watched_busy) return;
        if (String(Lampa.Storage.get('kinopoisk_enabled', false)) !== 'true') return;
        if (!Lampa.Storage.get('kinopoisk_access_token', '')) return;
        if (!getProxyUrl()) return;

        pending_watched_busy = true;

        function finish() {
            pending_watched_busy = false;
            if (moved) refreshActive();
        }

        function next() {
            var raw = readPendingList(PENDING_WATCHED);
            var list = raw.filter(function (item) {
                return item.kp || item.tmdb;
            });
            var entry = null;
            var index;
            var i;

            if (list.length !== raw.length) savePendingList(PENDING_WATCHED, list);

            for (i = 0; i < list.length; i++) {
                if (list[i].kp) {
                    entry = list[i];
                    break;
                }

                if (!skipped[String(list[i].tmdb)]) {
                    entry = list[i];
                    break;
                }
            }

            if (!entry) {
                finish();
                return;
            }

            if (!entry.kp) {
                requestAllohaTmdb(entry.tmdb, function (found) {
                    if (!found) {
                        // Не нашли id сейчас (сеть/proxy): пробуем другой
                        // фильм, а этот оставляем до следующего запуска.
                        skipped[String(entry.tmdb)] = 1;
                        next();
                        return;
                    }

                    resolvePendingWatchedEntry(entry, found);

                    if (!isKnownRated(found, entry.card)) queuePendingRating(entry.card, found, entry.at);

                    next();
                });
                return;
            }

            entry.attempts = (Number(entry.attempts) || 0) + 1;

            index = pendingWatchedIndex(list, entry);
            if (index >= 0) {
                list[index].attempts = entry.attempts;
                savePendingList(PENDING_WATCHED, list);
            }

            sendPendingWatched(entry, function (remove, ok) {
                if (!remove && entry.attempts < PENDING_ATTEMPTS) {
                    // Сеть или Кинопоиск недоступны: повторим при следующем запуске.
                    finish();
                    return;
                }

                removePendingWatchedEntry(entry);

                if (ok) {
                    applyPlaybackWatched(entry);
                    moved = true;
                }

                // В очередь мог добавиться ещё один фильм — читаем её заново.
                next();
            });
        }

        next();
    }

    function handlePlaybackStart(card) {
        var kp;
        var tmdb;

        if (!card) return;

        // Фильм уже смотрим — из «Позже» Лампы убираем сразу.
        removeFromLater(card);

        if (String(Lampa.Storage.get('kinopoisk_enabled', false)) !== 'true') return;
        if (!Lampa.Storage.get('kinopoisk_access_token', '')) return;
        if (!getProxyUrl()) return;

        kp = cardKinopoiskId(card);
        tmdb = card.id != null ? String(card.id) : '';

        queuePendingWatched(card, kp, tmdb);

        if (kp) {
            queuePendingRating(card, kp);
            flushPendingWatched();
            return;
        }

        if (!tmdb) return;

        // kinopoisk_id неизвестен: ищем через alloha; если не вышло —
        // запись останется в очереди и повторится при следующем запуске.
        requestAllohaTmdb(tmdb, function (found) {
            if (!found) return;

            queuePendingWatched(card, found, tmdb);
            queuePendingRating(card, found);
            flushPendingWatched();
        });
    }

    function pendingRatingItems() {
        var items = [];

        for (var n = 1; n <= 10; n++) {
            items.push({
                title: String(n),
                value: n
            });
        }

        items.push({ title: 'Оценка', separator: true });
        items.push({ title: 'Без оценки', value: 0 });
        items.push({ title: 'Позже', value: -1 });

        return items;
    }

    function markPendingRated(entry, rate, callback) {
        requestRate(entry.kp, rate, function (error, data) {
            var meta = data && data.meta;

            if (error) {
                say(reactionErrorText(error));
                callback(true);
                return;
            }

            if (!meta || meta.action !== 'rate') {
                say('Оценка: обновите прокси до версии 9');
                callback(false);
                return;
            }

            if (!meta.ok) {
                say(meta.message ? 'Кинопоиск: ' + meta.message : 'Кинопоиск не сохранил оценку');
                callback(false);
                return;
            }

            updateCachedMovieRating(entry.kp, rate);
            say('Оценка ' + rate);
            callback(false);
        });
    }

    function pendingPromptBusy() {
        var name = '';

        try {
            if (Lampa.Player && typeof Lampa.Player.opened === 'function' && Lampa.Player.opened()) return true;
            if (Lampa.Select && typeof Lampa.Select.opened === 'function' && Lampa.Select.opened()) return true;
            if (Lampa.Modal && typeof Lampa.Modal.opened === 'function' && Lampa.Modal.opened()) return true;

            if (Lampa.Controller && typeof Lampa.Controller.enabled === 'function') {
                name = (Lampa.Controller.enabled() || {}).name || '';
                if (/^(player|settings|modal|select)/.test(name)) return true;
            }
        } catch (e) {}

        return false;
    }

    function openPendingRating(entry) {
        pending_prompt_opened = true;

        try {
            Lampa.Select.show({
                title: 'Просмотрено: ' + (entry.title || 'Фильм'),
                items: pendingRatingItems(),
                onSelect: function (element) {
                    var value = Number(element.value);

                    pending_prompt_opened = false;
                    toggleContent();

                    if (value === -1) {
                        // «Позже» — спросим при следующем открытии Лампы.
                        pending_prompt_paused = true;
                        return;
                    }

                    if (value === 0) {
                        // «Без оценки» — больше не спрашиваем, оценку не ставим.
                        removePendingRating(entry.kp);
                        setTimeout(showNextPendingRating, 400);
                        return;
                    }

                    markPendingRated(entry, value, function (keep) {
                        if (!keep) removePendingRating(entry.kp);
                        setTimeout(showNextPendingRating, 400);
                    });
                },
                onBack: function () {
                    // Закрыли — оставляем на следующий запуск.
                    pending_prompt_opened = false;
                    pending_prompt_paused = true;
                    toggleContent();
                }
            });
        } catch (e) {
            pending_prompt_opened = false;
            log('Pending rating menu error', e);
        }
    }

    function showNextPendingRating() {
        var list;
        var entry;

        if (pending_prompt_opened || pending_prompt_paused) return;
        if (String(Lampa.Storage.get('kinopoisk_enabled', false)) !== 'true') return;
        if (!Lampa.Storage.get('kinopoisk_access_token', '')) return;
        if (!getProxyUrl()) return;
        if (!Lampa.Select || typeof Lampa.Select.show !== 'function') return;

        if (pendingPromptBusy()) {
            schedulePendingRatings(15000);
            return;
        }

        list = readPendingList(PENDING_RATINGS);

        while (list.length) {
            entry = list[0];

            // Оценка уже стоит — не спрашиваем.
            if (!entry.kp || isKnownRated(entry.kp)) {
                list.shift();
                savePendingList(PENDING_RATINGS, list);
                continue;
            }

            // Фильм добавлен в этой же сессии: спросим при следующем запуске.
            if (Number(entry.at || 0) >= pending_session_at) return;

            // «Просмотрено» ещё не подтверждено (не было сети на прошлом
            // запуске): оценку ставить рано, отложим на следующий раз.
            if (readPendingList(PENDING_WATCHED).some(function (item) {
                return String(item.kp || '') === String(entry.kp);
            })) {
                return;
            }

            openPendingRating(entry);
            return;
        }
    }

    function schedulePendingRatings(delay) {
        if (pending_prompt_timer || pending_prompt_opened || pending_prompt_paused) return;

        pending_prompt_timer = setTimeout(function () {
            pending_prompt_timer = null;
            showNextPendingRating();
        }, typeof delay === 'number' ? delay : 8000);
    }

    function startPendingTasks() {
        flushPendingWatched();
        pruneRatedPendingRatings();
        // Даём Лампе стартовать и подтянуть оценки, чтобы не спрашивать
        // то, что уже оценено на Кинопоиске.
        schedulePendingRatings(8000);
    }

    // Переносим карточку между кэшами списков сразу: экран обновится без
    // ожидания прокси, а следующая синхронизация сверит результат с сервером.
    function moveToWatched(item, rate, keepRating) {
        var key = kpKey(item);
        var planned;
        var watched;
        var moved;

        if (!key) return;

        planned = getCachedMovies(LIST_PLANNED).filter(function (movie) {
            return kpKey(movie) !== key;
        });

        watched = getCachedMovies(LIST_WATCHED).filter(function (movie) {
            return kpKey(movie) !== key;
        });

        moved = item;
        moved._kp_list = LIST_WATCHED;

        if (rate) {
            moved._kp_user_rating = rate;
            rememberUserRating(key, rate);
        } else if (!keepRating) {
            delete moved._kp_user_rating;
            forgetUserRating(key);
        }

        removeFromLater(moved);

        markWatchedSeen(key);

        // Кинопоиск сортирует «Просмотрено» по времени изменения -
        // только что отмеченный фильм должен быть первым.
        watched.unshift(moved);

        Lampa.Storage.set(listConf(LIST_PLANNED).storage, planned);
        Lampa.Storage.set(listConf(LIST_WATCHED).storage, watched);

        // Оба списка изменились на сервере: заставляем их перечитать.
        resetListSync(LIST_PLANNED);
        resetListSync(LIST_WATCHED);

        delete enrich_queued[LIST_PLANNED + ':' + key];

        addToHistory(moved);

        refreshActive();
    }

    function applyUserRating(item, rate) {
        var key = kpKey(item);
        var kind;

        if (!key) return;

        kind = itemKind(item);

        if (rate) {
            item._kp_user_rating = rate;
            rememberUserRating(key, rate);
        } else {
            delete item._kp_user_rating;
            forgetUserRating(key);
        }

        Lampa.Storage.set(listConf(kind).storage, getCachedMovies(kind));

        if (!updateCardVisual(item)) refreshActive();
    }

    function markRated(item, rate) {
        var key = kpKey(item);

        if (reaction_busy) {
            say('Кинопоиск: подождите, сохраняем');
            return;
        }

        if (!key) {
            say('Кинопоиск: не удалось определить id фильма');
            return;
        }

        if (!Lampa.Storage.get('kinopoisk_access_token', '')) {
            say('Кинопоиск: сначала войдите в аккаунт');
            return;
        }

        if (!getProxyUrl()) {
            say('Кинопоиск: не задан адрес прокси (Настройки - Кинопоиск)');
            return;
        }

        reaction_busy = true;

        say('Кинопоиск: сохраняем…');

        try {
            requestRate(key, rate, callback);
        } catch (e) {
            reaction_busy = false;
            say('Кинопоиск: не удалось отправить запрос');
            log('Rate request failed', e);
        }

        function callback(error, data) {
            var meta = data && data.meta;

            reaction_busy = false;

            if (error) {
                say(reactionErrorText(error));
                return;
            }

            // Старый прокси не знает action "rate" и вернет ошибку/список.
            if (!meta || meta.action !== 'rate') {
                say('Оценка: обновите прокси до версии 9');
                return;
            }

            if (!meta.ok) {
                say(meta.message ? 'Кинопоиск: ' + meta.message : 'Кинопоиск не сохранил оценку');
                return;
            }

            applyUserRating(item, rate);

            if (rate) {
                say('Оценка ' + rate);
            } else {
                say('Оценка снята');
            }
        }
    }

    function markWatched(item, rate) {
        var key = kpKey(item);

        if (reaction_busy) {
            say('Кинопоиск: подождите, сохраняем');
            return;
        }

        if (!key) {
            say('Кинопоиск: не удалось определить id фильма');
            return;
        }

        if (!Lampa.Storage.get('kinopoisk_access_token', '')) {
            say('Кинопоиск: сначала войдите в аккаунт');
            return;
        }

        if (!getProxyUrl()) {
            say('Кинопоиск: не задан адрес прокси (Настройки - Кинопоиск)');
            return;
        }

        reaction_busy = true;

        say('Кинопоиск: сохраняем…');

        try {
            requestReaction(key, rate, callback);
        } catch (e) {
            reaction_busy = false;
            say('Кинопоиск: не удалось отправить запрос');
            log('Reaction request failed', e);
        }

        function callback(error, data) {
            var meta = data && data.meta;

            reaction_busy = false;

            if (error) {
                say(reactionErrorText(error));
                return;
            }

            // Старый прокси не знает action и вернет список.
            if (!meta || meta.action !== 'watched') {
                say('Просмотрено: обновите прокси до версии 8');
                return;
            }

            if (!meta.ok) {
                say(meta.message ? 'Кинопоиск: ' + meta.message : 'Кинопоиск не отметил фильм просмотренным');
                return;
            }

            moveToWatched(item, rate);

            if (meta.partial) {
                say('Отмечено просмотренным, но оценку поставить не удалось');
            } else if (rate) {
                say('Просмотрено, оценка ' + rate);
            } else {
                say('Отмечено просмотренным');
            }
        }
    }

    function ratingItems(current) {
        var items = [{
            title: 'Без оценки',
            value: 0,
            selected: !current
        }, {
            title: 'Оценка',
            separator: true
        }];

        for (var n = 1; n <= 10; n++) {
            items.push({
                title: String(n),
                value: n,
                selected: Number(current) === n
            });
        }

        return items;
    }

    function toggleContent() {
        try {
            Lampa.Controller.toggle('content');
        } catch (e) {}
    }

    function openRatingMenu(item) {
        var kind = itemKind(item);
        var title = item && (item.title || item.name) ? (item.title || item.name) : 'Фильм';
        var current = Number(item && item._kp_user_rating) || 0;

        if (!Lampa.Select || typeof Lampa.Select.show !== 'function') {
            say('Кинопоиск: выбор оценки недоступен в этой версии Лампы');
            return;
        }

        Lampa.Select.show({
            title: (kind === LIST_WATCHED ? 'Оценка: ' : 'Просмотрено: ') + title,
            items: ratingItems(current),
            onSelect: function (element) {
                var value = Number(element.value) || 0;

                toggleContent();

                if (kind === LIST_WATCHED) {
                    if (!value && !current) return;
                    markRated(item, value);
                } else {
                    markWatched(item, value);
                }
            },
            onBack: toggleContent
        });
    }

    function makeCardMenu(data) {
        var kind = itemKind(data);

        return function () {
            if (kind === LIST_WATCHED) {
                var current = Number(data._kp_user_rating) || 0;

                return [{
                    title: current ? 'Изменить оценку' : 'Поставить оценку',
                    subtitle: current ? 'Текущая оценка Кинопоиска: ' + current : 'Оценка на Кинопоиске',
                    onSelect: function () {
                        // Даем меню закрыться до открытия выбора оценки.
                        setTimeout(function () {
                            openRatingMenu(data);
                        }, 50);
                    }
                }];
            }

            return [{
                title: 'Просмотрено',
                subtitle: 'Переместить в «Просмотрено» и поставить оценку',
                onSelect: function () {
                    // Даем меню закрыться до открытия выбора оценки.
                    setTimeout(function () {
                        openRatingMenu(data);
                    }, 50);
                }
            }];
        };
    }

    function bindCard(card, data) {
        if (!card || !data) return;

        if (card._kp_actions_bound) return;

        card._kp_actions_bound = true;

        if (card.menu_list && typeof card.menu_list.push === 'function') {
            card.menu_list.push({
                title: 'Кинопоиск',
                menu: makeCardMenu(data)
            });
        }
    }

    function openCard(element, object) {
        if (!element) return;

        if (!element.id) {
            Lampa.Noty.show('Кинопоиск: фильм ещё загружается, подождите пару секунд');
            enrichItem(element);
            return;
        }

        Lampa.Activity.push({
            url: element.url,
            component: 'full',
            id: element.id,
            method: element.name ? 'tv' : 'movie',
            card: element,
            source: element.source || object.source
        });
    }

    function component(kind, object) {
        var comp = Lampa.Maker.make('Category', object, function (module) {
            return module.only('Items', 'Create', 'Empty');
        });

        kind = listConf(kind).kind;
        comp._kp_list = kind;

        comp.use({
            onCreate: function () {
                active_comp = comp;
                active_list_kind = kind;
                comp._kp_built = false;
                comp._kp_empty = false;

                mountRefreshButton();
                comp._kp_refresh_button = refresh_button;

                syncUserRatings(false);

                full(kind, object, function (data) {
                    var results;
                    var first;

                    if (comp._kp_destroyed) return;

                    results = data && data.results ? data.results : [];
                    first = results.slice(0, 60);

                    prepareRender(first);

                    comp.build(apiResponse(first));

                    if (results.length > first.length) appendChunks(comp, results.slice(first.length));
                }, function () {
                    if (!comp._kp_destroyed) comp.empty();
                });
            },

            onBuild: function () {
                comp._kp_built = true;
                comp._kp_empty = false;
                updateRefreshLabel();
            },

            onEmpty: function () {
                comp._kp_empty = true;
                updateRefreshLabel();
            },

            onInstance: function (card, element) {
                bindCard(card, element);

                card.use({
                    // Карточка получает html только в onCreate (после события
                    // instance), поэтому бейдж личной оценки рисуем здесь.
                    onCreate: function () {
                        updateUserVote(card);
                    },
                    onEnter: function () {
                        openCard(card.data, object);
                    },
                    onFocus: function () {
                        try {
                            Lampa.Background.change(Lampa.Utils.cardImgBackground(card.data));
                        } catch (e) {}
                    }
                });
            },

            onDestroy: function () {
                comp._kp_destroyed = true;

                if (active_comp === comp) active_comp = null;

                if (comp._kp_refresh_button && comp._kp_refresh_button === refresh_button) {
                    unmountRefreshButton();
                }

                comp._kp_refresh_button = null;
            }
        });

        comp.refreshList = function () {
            manualRefresh(kind);
        };

        return comp;
    }

    if (window.addEventListener) {
        window.addEventListener('beforeunload', flushSaves);
    }

    // getting/refreshing oauth kinopoisk token
    var KINOPOISK_CLIENT_ID = 'b8b9c7a09b79452094e12f6990009934';
    var KINOPOISK_CLIENT_SECRET = '0e7001e272944c05ae5a0df16e3ea8bd';

    var auth_poll_timer = null;
    var auth_poll_stopped = true;
    var proxy_setup_pending = false;

    function stopAuthPolling() {
        auth_poll_stopped = true;

        if (auth_poll_timer) {
            clearTimeout(auth_poll_timer);
            auth_poll_timer = null;
        }
    }

    function requestToken(device_code, refresh, callbacks) {
        callbacks = callbacks || {};

        var token_data;

        if (!refresh) {
            token_data = {
                'grant_type': 'device_code',
                'code': device_code,
                'client_id': KINOPOISK_CLIENT_ID,
                'client_secret': KINOPOISK_CLIENT_SECRET
            };
        } else { // refresh token
            token_data = {
                'grant_type': 'refresh_token',
                'refresh_token': device_code,
                'client_id': KINOPOISK_CLIENT_ID,
                'client_secret': KINOPOISK_CLIENT_SECRET
            };
        }

        network.silent('https://oauth.yandex.ru/token', function(data) { // on token success
            if (data.access_token) {
                stopAuthPolling();

                Lampa.Storage.set('kinopoisk_access_token', data.access_token);
                Lampa.Storage.set('kinopoisk_refresh_token', data.refresh_token);
                Lampa.Storage.set('kinopoisk_token_expires', data.expires_in * 1000 + Date.now());
                Lampa.Modal.close();
                getUserEmail();
                // после входа списки нужно забрать заново, даже если кэш свежий
                eachList(function (conf) {
                    resetListSync(conf.kind);
                });
                afterAuth(refresh);

                if (callbacks.success) callbacks.success(data);
            } else if (callbacks.error) {
                callbacks.error(null, data);
            } else {
                Lampa.Noty.show('Не удалось получить token');
                console.log('Kinopoisk', 'Error during OAuth', data.error);
            }
        }, function(data) { // on token error
            var error = data && data.responseJSON && data.responseJSON.error;

            if (callbacks.error) {
                callbacks.error(error, data);
            } else {
                Lampa.Noty.show((data && data.responseJSON && data.responseJSON.error_description) || 'Не удалось получить token');
                console.log('Kinopoisk', 'Token error', data);
            }
        }, token_data);
    }

    function getToken(device_code, refresh) {
        requestToken(device_code, refresh);
    }

    function startAuthPolling(device_code, interval, expires_in, onStatus) {
        stopAuthPolling();
        auth_poll_stopped = false;

        var delay = Math.max(2, Number(interval) || 5);
        var deadline = Date.now() + (Number(expires_in) || 300) * 1000;

        function schedule() {
            if (auth_poll_stopped) return;
            auth_poll_timer = setTimeout(poll, delay * 1000);
        }

        function poll() {
            if (auth_poll_stopped) return;

            if (Date.now() > deadline) {
                stopAuthPolling();
                if (onStatus) onStatus('expired');
                return;
            }

            requestToken(device_code, false, {
                success: function() {
                    stopAuthPolling();
                },
                error: function(error) {
                    if (error === 'authorization_pending') {
                        schedule();
                    } else if (error === 'slow_down') {
                        delay += 5;
                        schedule();
                    } else if (error === 'expired_token' || error === 'invalid_grant') {
                        stopAuthPolling();
                        if (onStatus) onStatus('expired');
                    } else {
                        stopAuthPolling();
                        if (onStatus) onStatus('error', error);
                    }
                }
            });
        }

        schedule();
    }

    // getting oauth user_code
    // https://yandex.ru/dev/id/doc/ru/codes/screen-code-oauth
    function getDeviceCode() {
        stopAuthPolling();

        // generating unique device id
        const uuid4 = () => {
            const ho = (n, p) => n.toString(16).padStart(p, 0);
            const data = crypto.getRandomValues(new Uint8Array(16));
            data[6] = (data[6] & 0xf) | 0x40;
            data[8] = (data[8] & 0x3f) | 0x80;
            const view = new DataView(data.buffer);
            return `${ho(view.getUint32(0), 8)}${ho(view.getUint16(4), 4)}${ho(view.getUint16(6), 4)}${ho(view.getUint16(8), 4)}${ho(view.getUint32(10), 8)}${ho(view.getUint16(14), 4)}`; /// Compile the canonical textual form from the array data
        };
        Lampa.Storage.set('kinopoisk_deviceid', uuid4());
        var device_code_data = {
            'client_id': KINOPOISK_CLIENT_ID,
            'device_id': Lampa.Storage.get('kinopoisk_deviceid', ''),
            'device_name': Lampa.Storage.get('device_name', 'Lampa')
        }
        network.silent('https://oauth.yandex.ru/device/code', function(data) { // on device code success
            if(data.user_code && data.device_code) {
                var verify_url = data.verification_url || 'https://oauth.yandex.ru/device';

                var modal = $(
                    '<div class="kinopoisk-auth">' +
                        '<div class="about kinopoisk-auth__hint"></div>' +
                        '<div class="kinopoisk-auth__qr"></div>' +
                        '<div class="kinopoisk-auth__code"><b>' + data.user_code + '</b></div>' +
                        '<div class="kinopoisk-auth__status about">Ожидание подтверждения…</div>' +
                        '<div class="broadcast__device selector kinopoisk-auth__done">Готово</div>' +
                    '</div>'
                );

                var qr = modal.find('.kinopoisk-auth__qr');
                var status = modal.find('.kinopoisk-auth__status');
                var hint = modal.find('.kinopoisk-auth__hint');
                var code_url = Lampa.Utils.addUrlComponent(verify_url, 'user_code=' + encodeURIComponent(data.user_code));
                var link = '<a href="' + code_url + '" target="_blank" rel="noopener">' + verify_url + '</a>';
                var show_qr = Lampa.Utils && Lampa.Utils.qrcode && (Lampa.Platform.tv() || Lampa.Platform.desktop() || Lampa.Platform.mouse());

                if (show_qr) {
                    hint.html('Отсканируйте QR-код или откройте ' + link + ' и введите код');
                    Lampa.Utils.qrcode(code_url, qr, function() {
                        qr.remove();
                    });
                } else {
                    hint.html('Откройте ' + link + ' и введите код');
                    qr.remove();
                }

                qr.find('svg').css({ width: '100%', height: 'auto', display: 'block' });
                qr.css({
                    display: 'inline-block',
                    background: '#fff',
                    padding: '10px',
                    borderRadius: '10px',
                    width: '260px',
                    maxWidth: '70vw',
                    margin: '16px auto'
                });
                modal.find('.kinopoisk-auth__code').css({
                    fontSize: '2em',
                    letterSpacing: '0.12em',
                    textAlign: 'center',
                    margin: '8px 0'
                });
                modal.find('.kinopoisk-auth__status').css('textAlign', 'center');
                modal.find('.kinopoisk-auth__done').css('textAlign', 'center');

                function showStatus(type) {
                    if (type === 'expired') {
                        status.text('Код истёк. Закройте окно и попробуйте снова.');
                    } else if (type === 'error') {
                        status.text('Не удалось проверить код. Попробуйте ещё раз.');
                    }
                }

                Lampa.Modal.open({
                    title: 'Авторизация Кинопоиска',
                    html: modal,
                    align: 'center',
                    onBack: () => {
                        stopAuthPolling();
                        Lampa.Modal.close();
                    },
                    onSelect: () => { // manual check, then continue waiting if pending
                        stopAuthPolling();
                        status.text('Проверяем…');

                        requestToken(data.device_code, false, {
                            error: function(error) {
                                if (error === 'authorization_pending') {
                                    status.text('Ещё не подтверждено, ждём…');
                                    startAuthPolling(data.device_code, data.interval, data.expires_in, showStatus);
                                } else if (error === 'slow_down') {
                                    status.text('Ещё не подтверждено, ждём…');
                                    startAuthPolling(data.device_code, (Number(data.interval) || 5) + 5, data.expires_in, showStatus);
                                } else if (error === 'expired_token' || error === 'invalid_grant') {
                                    status.text('Код истёк. Закройте окно и попробуйте снова.');
                                } else {
                                    status.text('Не удалось проверить код. Попробуйте ещё раз.');
                                    console.log('Kinopoisk', 'Token check error', error);
                                }
                            }
                        });
                    }
                });

                startAuthPolling(data.device_code, data.interval, data.expires_in, showStatus);
            } else {
                Lampa.Noty.show('Не удалось получить user_code');
                console.log('Kinopoisk', 'Failed to get user_code', data.error);
            }
        }, function(data) { // on device code error
            Lampa.Noty.show((data && data.responseJSON && data.responseJSON.error_description) || 'Не удалось получить код');
            console.log('Kinopoisk', 'Failed to get device code', data);
        }, device_code_data);
    }

    function getUserEmail() {
        network.silent('https://login.yandex.ru/info?format=json', function(data) {
            if (data.default_email) {
                Lampa.Storage.set('kinopoisk_email', data.default_email);

                $('div[data-name="kinopoisk_auth"]').find('.settings-param__name').text(data.default_email); // NOT WORKING?
            } else {
                Lampa.Noty.show('Не удалось получить email пользователя');
                console.log('Kinopoisk', 'Failed to get user email', data.error);                
            }
        }, function(data) { // on device code error
            Lampa.Noty.show(data.responseText);
            console.log('Kinopoisk', 'Failed to get user email', data);
        }, false, {
            type: 'get',
            headers: {
                'Authorization': 'OAuth ' + Lampa.Storage.get('kinopoisk_access_token')
            }
        });
        
    }

    // После первого входа предлагаем сразу настроить прокси: без него список
    // не загрузится. Два окна ввода Lampa: адрес прокси и ключ PROXY_KEY.
    function openProxyInput(params, callback, done) {
        try {
            Lampa.Input.edit(params, callback);
        } catch (e) {
            console.error('Kinopoisk', 'Proxy input error', e);
            Lampa.Noty.show('Не удалось открыть ввод. Настройте прокси в Настройки - Кинопоиск');
            done();
        }
    }

    function promptProxySetup(done) {
        done = done || function () {};

        if (!Lampa.Input || !Lampa.Input.edit) {
            Lampa.Noty.show('Кинопоиск: укажите адрес прокси в Настройки - Кинопоиск');
            done();
            return;
        }

        openProxyInput({
            title: 'Адрес прокси',
            value: getStoredProxyUrl(),
            nosave: true,
            nomic: true
        }, function (value) {
            var url = String(value || '').trim().replace(/\/+$/, '');

            if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;

            if (!url) {
                Lampa.Noty.show('Кинопоиск: без прокси список не загрузится. Адрес можно указать позже в Настройки - Кинопоиск');
                done();
                return;
            }

            Lampa.Storage.set('kinopoisk_proxy_url', url);

            openProxyInput({
                title: 'Ключ прокси (PROXY_KEY), если задан',
                value: Lampa.Storage.get('kinopoisk_proxy_key', ''),
                nosave: true,
                nomic: true
            }, function (key) {
                Lampa.Storage.set('kinopoisk_proxy_key', String(key || '').trim());
                Lampa.Noty.show('Кинопоиск: прокси сохранён');

                done();
            }, done);
        }, done);
    }

    function syncAllLists(options) {
        eachList(function (conf) {
            syncList(conf.kind, options || {});
        });
    }

    function afterAuth(refresh) {
        // обновление токена не должно открывать мастер настройки
        if (refresh || getStoredProxyUrl()) {
            syncAllLists();
            return;
        }

        if (proxy_setup_pending) return;

        proxy_setup_pending = true;

        // даем модалке авторизации закрыться, затем показываем ввод
        setTimeout(function () {
            promptProxySetup(function () {
                proxy_setup_pending = false;

                // без сохраненного адреса не дергаем прокси: иначе уйдем
                // на автоопределенный адрес GitHub Pages и получим 404
                if (getStoredProxyUrl()) syncAllLists();
            });
        }, 500);
    }

    function startPlugin() {
        installFavoriteHooks();

        // Если окно оценки закроют не через onSelect/onBack (например,
        // его скроет Player.destroy), не считаем его открытым до перезапуска.
        try {
            if (Lampa.Select && Lampa.Select.listener && typeof Lampa.Select.listener.follow === 'function') {
                Lampa.Select.listener.follow('hide', function () {
                    pending_prompt_opened = false;
                });
            }
        } catch (e) {}

        eachList(function (conf) {
            normalizeCachedPosters(conf.kind);
        });

        function isEnabled() {
            return String(Lampa.Storage.get('kinopoisk_enabled', false)) === 'true';
        }

        function refreshTokenIfNeeded() {
            if (!isEnabled()) return;

            if (Lampa.Storage.get('kinopoisk_access_token', '') !== '' && Lampa.Storage.get('kinopoisk_token_expires', 0) < Date.now()) { // refresh token needed
                console.log('Kinopoisk', 'Token should be refreshed');
                getToken(Lampa.Storage.get('kinopoisk_refresh_token', ''), true);
            }
        }

        var manifest = {
            type: 'video',
            version: '0.9.0',
            name: 'Кинопоиск',
            description: 'Списки «Буду смотреть» и «Просмотрено» через собственный CORS-прокси',
            component: LISTS.planned.component
        };
        Lampa.Manifest.plugins = manifest;

        eachList(function (conf) {
            Lampa.Component.add(conf.component, function (object) {
                return component(conf.kind, object);
            });
        });

        // Обратная связь: добавление фильма в историю Лампы (вручную или
        // после просмотра) отмечает его просмотренным на Кинопоиске.
        if (Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
            Lampa.Listener.follow('state:changed', function (e) {
                if (!e || e.target !== 'favorite') return;
                if (e.method !== 'add' && e.method !== 'added') return;

                if (e.type === 'history') {
                    // Запуск воспроизведения уже обработан в перехватчике
                    // Favorite.add (без окна оценки поверх плеера).
                    if (takePlaybackIntent(e.card)) return;
                    if (takeHistoryUserIntent(e.card)) syncHistoryToKinopoisk(e.card);
                } else if (e.type === 'wath') {
                    if (takeLaterUserIntent(e.card)) syncLaterToKinopoisk(e.card);
                }
            });
        }

        var KP_ICON = '<svg width="239" height="239" viewBox="0 0 239 239" fill="currentColor" xmlns="http://www.w3.org/2000/svg" xml:space="preserve"><path fill="currentColor" d="M215 121.415l-99.297-6.644 90.943 36.334a106.416 106.416 0 0 0 8.354-29.69z" /><path fill="currentColor" d="M194.608 171.609C174.933 197.942 143.441 215 107.948 215 48.33 215 0 166.871 0 107.5 0 48.13 48.33 0 107.948 0c35.559 0 67.102 17.122 86.77 43.539l-90.181 48.07L162.57 32.25h-32.169L90.892 86.862V32.25H64.77v150.5h26.123v-54.524l39.509 54.524h32.169l-56.526-57.493 88.564 46.352z" /><path d="M206.646 63.895l-90.308 36.076L215 93.583a106.396 106.396 0 0 0-8.354-29.688z" fill="currentColor"/></svg>';
        var WATCHED_ICON = '<svg width="239" height="239" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9.5"/><path d="M7.5 12.4l3 3 6-6.2"/></svg>';

        var menu_buttons = {};
        var auto_sync_timer = null;
        var startup_sync_done = false;

        function showWatched() {
            var value = Lampa.Storage.get('kinopoisk_show_watched', true);

            return !(value === false || value === 'false' || value === 0 || value === '0');
        }

        function addMenuButton(kind) {
            var conf = listConf(kind);
            var button;

            kind = conf.kind;

            if (menu_buttons[kind] && document.body.contains(menu_buttons[kind][0])) return;
            if (kind === LIST_WATCHED && !showWatched()) return;

            button = $(
                '<li class="menu__item selector">' +
                    '<div class="menu__ico">' + (kind === LIST_WATCHED ? WATCHED_ICON : KP_ICON) + '</div>' +
                    '<div class="menu__text">' + conf.menu + '</div>' +
                '</li>'
            );
            button.on('hover:enter', function() {
                if(Lampa.Storage.get('kinopoisk_access_token', '') == '') { // initial authorization needed
                    getDeviceCode();
                }
                Lampa.Activity.push({
                    url: '',
                    title: conf.menu,
                    component: conf.component,
                    page: 1
                });
            });
            $('.menu .menu__list').eq(0).append(button);
            // $('.head__actions').eq(0).append(button);

            menu_buttons[kind] = button;
            if (kind === LIST_PLANNED) window.kinopoisk_menu_button = button;
        }

        function removeMenuButton(kind) {
            kind = listConf(kind).kind;

            if (!menu_buttons[kind]) return;

            menu_buttons[kind].remove();
            menu_buttons[kind] = null;

            if (kind === LIST_PLANNED) window.kinopoisk_menu_button = null;
        }

        function syncMenu() {
            if (!isEnabled()) {
                eachList(function (conf) {
                    removeMenuButton(conf.kind);
                });
                return;
            }

            addMenuButton(LIST_PLANNED);

            if (showWatched()) addMenuButton(LIST_WATCHED);
            else removeMenuButton(LIST_WATCHED);

            refreshTokenIfNeeded();
            startPendingTasks();

            // При старте Лампы обновляем оба списка в фоне: проверяем
            // первую страницу, остальное — только если список изменился.
            if (!startup_sync_done && !auto_sync_timer) {
                auto_sync_timer = setTimeout(function () {
                    auto_sync_timer = null;

                    if (!isEnabled()) return;
                    if (!Lampa.Storage.get('kinopoisk_access_token', '')) return;
                    if (!getProxyUrl()) return;

                    startup_sync_done = true;

                    syncUserRatings(false);
                    syncAllLists({ check: true, startup: true });
                }, 3000);
            }
        }

        if(window.appready) syncMenu();
        else {
            Lampa.Listener.follow('app', function(e) {
                if(e.type == 'ready') syncMenu();
            });
        }

        // SETTINGS
        if(!window.kinopoisk_settings_ready) { // собственный пункт настроек плагина
            window.kinopoisk_settings_ready = true;
            Lampa.SettingsApi.addComponent({
                component: 'kinopoisk_settings',
                icon: '<svg width="239" height="239" viewBox="0 0 239 239" fill="currentColor" xmlns="http://www.w3.org/2000/svg" xml:space="preserve"><path d="M215 121.415l-99.297-6.644 90.943 36.334a106.416 106.416 0 0 0 8.354-29.69z"/><path d="M194.608 171.609C174.933 197.942 143.441 215 107.948 215 48.33 215 0 166.871 0 107.5 0 48.13 48.33 0 107.948 0c35.559 0 67.102 17.122 86.77 43.539l-90.181 48.07L162.57 32.25h-32.169L90.892 86.862V32.25H64.77v150.5h26.123v-54.524l39.509 54.524h32.169l-56.526-57.493 88.564 46.352z"/><path d="M206.646 63.895l-90.308 36.076L215 93.583a106.396 106.396 0 0 0-8.354-29.688z"/></svg>',
                name: 'Кинопоиск'
            });
        }
        Lampa.SettingsApi.addParam({
            component: 'kinopoisk_settings',
            param: {
                name: 'kinopoisk_enabled',
                type: 'trigger',
                values: '',
                default: false
            },
            field: {
                name: 'Включить',
                description: 'Показывает разделы «Кинопоиск» и «Просмотрено» в левом меню'
            },
            onChange: function () {
                syncMenu();
            }
        });
        Lampa.SettingsApi.addParam({
            component: 'kinopoisk_settings',
            param: {
                name: 'kinopoisk_show_watched',
                type: 'trigger',
                default: true
            },
            field: {
                name: 'Показывать «Просмотрено»',
                description: 'Отдельный пункт меню со списком просмотренных фильмов и сериалов'
            },
            onChange: function () {
                syncMenu();
            }
        });
        Lampa.SettingsApi.addParam({
            component: 'kinopoisk_settings',
            param: {
                type: 'title'
            },
            field: {
                name: 'Свой прокси',
            }
        })
        Lampa.SettingsApi.addParam({
            component: 'kinopoisk_settings',
            param: {
                name: 'kinopoisk_proxy_url',
                type: 'input',
                // values обязателен: Lampa регистрирует input через Params.select,
                // и без строки здесь падает update() при отрисовке настроек
                values: '',
                placeholder: 'не задан',
                default: ''
            },
            field: {
                name: 'Адрес прокси',
                description: 'URL функции Yandex Cloud, например https://functions.yandexcloud.net/<id>. Пусто — прокси не задан'
            }
        })
        Lampa.SettingsApi.addParam({
            component: 'kinopoisk_settings',
            param: {
                name: 'kinopoisk_proxy_key',
                type: 'input',
                values: '',
                placeholder: 'не задан',
                default: ''
            },
            field: {
                name: 'Ключ прокси',
                description: 'Необязательно: значение PROXY_KEY, заданное в функции'
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'kinopoisk_settings',
            param: {
                type: 'title'
            },
            field: {
                name: 'Аккаунт',
            }
        })
        var kinopoisk_email = Lampa.Storage.get('kinopoisk_email', false);
        Lampa.SettingsApi.addParam({
            component: 'kinopoisk_settings',
            param: {
                type: 'button',
                name: 'kinopoisk_auth'
            },
            field: {
                name: kinopoisk_email ? kinopoisk_email : 'Авторизоваться',
            },
            onChange: () => {
                if (Lampa.Storage.get('kinopoisk_email', false)) { // user authorized
                    Lampa.Select.show({
                        title: 'Выйти из аккаунта',
                        items: [{
                            title: 'Да',
                            confirm: true
                        }, {
                            title: 'Нет'
                        }],
                        onSelect: (a) => {
                            if(a.confirm) {
                                Lampa.Storage.set('kinopoisk_email', '');
                                Lampa.Storage.set('kinopoisk_access_token', '');
                                Lampa.Storage.set('kinopoisk_refresh_token', '');
                                Lampa.Storage.set('kinopoisk_token_expires', 0);
                                // чужой аккаунт не должен показывать старые списки
                                enrich_queue = [];
                                enrich_queued = {};
                                eachList(function (conf) {
                                    clearListCache(conf.kind);
                                });
                                Lampa.Storage.set(PENDING_WATCHED, []);
                                Lampa.Storage.set(PENDING_RATINGS, []);
                                $('div[data-name="kinopoisk_auth"]').find('.settings-param__name').text('Авторизоваться');
                            }

                            Lampa.Controller.toggle('settings_component');
                        },
                        onBack: ()=>{
                            Lampa.Controller.toggle('settings_component');
                        },
                    })
                } else { // user not authorized
                    Lampa.Controller.toContent(); // hide settings menu
                    getDeviceCode(); // start auth process
                }
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'kinopoisk_settings',
            param: {
                type: 'title'
            },
            field: {
                name: 'Списки',
            }
        })
        Lampa.SettingsApi.addParam({
            component: 'kinopoisk_settings',
            param: {
                name: 'kinopoisk_sync_planned_to_later',
                type: 'trigger',
                default: true
            },
            field: {
                name: 'Добавлять «Буду смотреть» в «Позже»',
                description: 'Фильмы из «Буду смотреть» Кинопоиска добавляются в список «Позже» Лампы'
            },
            onChange: function () {
                syncPlannedToLater();
            }
        })
        Lampa.SettingsApi.addParam({
            component: 'kinopoisk_settings',
            param: {
                type: 'button',
                name: 'kinopoisk_delete_cache'
            },
            field: {
                name: 'Очистить кэш фильмов',
                description: 'Очищает оба списка; необходимо при возникновении проблем'
            },
            onChange: () => {
                enrich_queue = [];
                enrich_queued = {};

                // Отменяем отложенные сохранения старых списков.
                Object.keys(save_timers).forEach(function (kind) {
                    if (save_timers[kind]) clearTimeout(save_timers[kind]);
                    save_timers[kind] = null;
                });

                eachList(function (conf) {
                    clearListCache(conf.kind);
                });

                // Сбрасываем и остальные кэши плагина: оценки, признак
                // перенесённых в историю и состояние текущих синхронизаций.
                Lampa.Storage.set(RATINGS_STORAGE, {});
                Lampa.Storage.set(RATINGS_SYNC, 0);
                Lampa.Storage.set('kinopoisk_watched_seen', {});
                Lampa.Storage.set(WATCHED_SEEN_VERSION, 2);
                Lampa.Storage.set(PENDING_WATCHED, []);
                Lampa.Storage.set(PENDING_RATINGS, []);
                sync_states = {};

                refreshActive();
                Lampa.Noty.show('Кэш Кинопоиска очищен');
            }
        });
    }
    if(!window.kinopoisk_ready) startPlugin();
})();
} catch (e) {
    console.error('[lampa-plagin] Кинопоиск — «Буду смотреть» не загрузился:', e);
}
