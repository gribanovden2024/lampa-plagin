/* ========================================================================
 * RuTube и VK Видео — поиск фильмов и сериалов (rutubevk)
 * регистрирует: раздел настроек rutubevk_settings (по умолчанию выключен);
 *   при включении — кнопку «RuTube / VK» на карточке фильма/сериала и
 *   компонент rutubevk со списком найденных роликов
 * примечание: в настройках один параметр «Источник»: все / RuTube / VK Видео
 *   (по умолчанию все); на экране результатов — кнопка «Источник» с выпадающим
 *   списком и общим списком роликов; поиск идёт напрямую через rutube.ru/api
 *   и гостевую сессию VK (api.vkvideo.ru, api.vk.com) без входа в аккаунт;
 *   запросы выполняются нативным HTTP Лампы (на Android TV без CORS), потоки
 *   HLS/MP4 играет штатный плеер Лампы; у продолжений сериалов сдвиг нумерации
 *   сезонов (карточка 1–2 → у источников 10–11) определяется разведочным
 *   поиском по названию с годом карточки
 * ======================================================================== */

try {
(function () {
    'use strict';

    if (!window.Lampa || window.rutubevk_plugin_ready) return;
    window.rutubevk_plugin_ready = true;

    var PLUGIN_NAME = 'RuTube и VK Видео';
    var COMPONENT = 'rutubevk_settings';
    var SCREEN = 'rutubevk';

    var STORAGE_ENABLED = 'rutubevk_enabled';
    var STORAGE_SOURCE = 'rutubevk_source';
    var STORAGE_QUALITY = 'rutubevk_quality';

    // Гостевой клиент VK Видео: без входа в аккаунт, только общедоступные ролики.
    var VK_CLIENT = '52461373';
    var VK_VERSION = '5.282';
    var VK_TOKEN_KEY = 'rutubevk_vk_token';

    var RUTUBE_LIMIT = 20;
    var VK_LIMIT = 20;

    var ICON = '<svg width="37" height="37" viewBox="0 0 37 37" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="4" y="7" width="29" height="23" rx="4" stroke="currentColor" stroke-width="3"/>' +
        '<path d="M15 13.5L23.5 18.5L15 23.5V13.5Z" fill="currentColor"/>' +
    '</svg>';

    var CSS = `
.rtvk{position:relative;box-sizing:border-box;padding:1.4em 2em 1.2em 1.6em;overflow:hidden;line-height:1.3;display:flex;flex-direction:column;height:100%}
.rtvk *{box-sizing:border-box}
.rtvk__controls{display:flex;flex-wrap:wrap;gap:.5em;margin-bottom:.8em;flex-shrink:0;position:relative;z-index:5}
.rtvk__chip{display:inline-flex;align-items:center;height:2.4em;padding:0 1.1em;border-radius:2em;background:rgba(255,255,255,.1);color:rgba(255,255,255,.88);font-size:.95em;cursor:pointer;max-width:28em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rtvk__chip span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rtvk__chip--active{background:rgba(255,255,255,.26);color:#fff;font-weight:600}
.rtvk__chip.focus{background:#fff;color:#111;box-shadow:0 0 0 .18em rgba(255,255,255,.45)}
.rtvk__scrollbox{position:relative;flex:1;min-height:0}
.rtvk__scroll{height:100%}
.rtvk__scroll .scroll__content{padding:.3em .4em .8em}
.rtvk__heading{font-size:.88em;letter-spacing:.04em;text-transform:uppercase;opacity:.55;padding:.35em .75em .55em}
.rtvk__section{font-size:.95em;font-weight:600;letter-spacing:.03em;opacity:.78;padding:1em .75em .45em}
.rtvk__section:first-child,.rtvk__heading + .rtvk__section{padding-top:.3em}
.rtvk__empty--in{text-align:left;padding:.6em .75em .9em;font-size:.95em}
.rtvk__row{display:flex;align-items:center;gap:1em;padding:.65em .8em;margin-bottom:.5em;border-radius:.6em;background:rgba(255,255,255,.055);cursor:pointer;position:relative}
.rtvk__row.focus{background:rgba(255,255,255,.16)}
.rtvk__row.focus::after{content:'';position:absolute;left:-.2em;top:-.2em;right:-.2em;bottom:-.2em;border:.18em solid #fff;border-radius:.8em;pointer-events:none;z-index:3}
.rtvk__thumb{width:13.5em;height:7.6em;flex:0 0 auto;border-radius:.45em;overflow:hidden;background:rgba(255,255,255,.08);display:flex;align-items:center;justify-content:center}
.rtvk__thumb img{width:100%;height:100%;object-fit:cover;display:block}
.rtvk__thumb--empty::after{content:'▶';font-size:2em;opacity:.35}
.rtvk__info{flex:1;min-width:0;display:flex;flex-direction:column;gap:.35em}
.rtvk__title{font-size:1.15em;font-weight:500;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.25;word-break:break-word}
.rtvk__meta{font-size:.9em;opacity:.62;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rtvk__empty{padding:2em .5em;font-size:1.05em;opacity:.65;text-align:center}
.rtvk__retry{display:block;width:max-content;max-width:100%;padding:.7em 1.4em;margin:.2em auto 0;border-radius:.5em;background:rgba(255,255,255,.12);cursor:pointer;font-size:1em}
.rtvk__retry.focus{background:#fff;color:#111}
@media screen and (max-width:767px){
.rtvk{padding:1em .8em}
.rtvk__thumb{width:9.5em;height:5.4em}
.rtvk__title{font-size:1em}
}
body.light--version .rtvk__chip{background:rgba(0,0,0,.08);color:#222}
body.light--version .rtvk__chip--active{background:rgba(0,0,0,.16);color:#000}
body.light--version .rtvk__chip.focus{background:#111;color:#fff}
body.light--version .rtvk__row{background:rgba(0,0,0,.06)}
body.light--version .rtvk__row.focus{background:rgba(0,0,0,.14)}
body.light--version .rtvk__row.focus::after{border-color:#111}
body.light--version .rtvk__thumb{background:rgba(0,0,0,.1)}
body.light--version .rtvk__retry{background:rgba(0,0,0,.08)}
body.light--version .rtvk__retry.focus{background:#111;color:#fff}
`;

    /* ---------- общие помощники ---------- */

    function trim(value) {
        return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
    }

    function toInt(value) {
        var number = parseInt(value, 10);

        return isNaN(number) || number < 0 ? 0 : number;
    }

    function safeHttps(url) {
        return typeof url === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(url) ? url : '';
    }

    function yearFromString(value) {
        var year = parseInt(String(value || '').slice(0, 4), 10);

        return year > 1900 && year < 2100 ? year : 0;
    }

    function yearFromTimestamp(value) {
        var timestamp = parseInt(value, 10);

        if (!(timestamp > 0)) return 0;

        var year = new Date(timestamp * 1000).getFullYear();

        return year > 1900 && year < 2100 ? year : 0;
    }

    function fieldBool(name, fallback) {
        try {
            var value = Lampa.Storage.field(name);

            if (value === true || value === 'true' || value === 1 || value === '1') return true;
            if (value === false || value === 'false' || value === 0 || value === '0') return false;
        } catch (e) {}

        return fallback;
    }

    function isEnabled() {
        return fieldBool(STORAGE_ENABLED, false);
    }

    // Источник из настроек: all (оба сервиса), rutube или vk.
    function selectedSourceSetting() {
        try {
            var value = String(Lampa.Storage.field(STORAGE_SOURCE) || '');

            if (value === 'rutube' || value === 'vk') return value;
        } catch (e) {}

        return 'all';
    }

    function enabledSources() {
        var value = selectedSourceSetting();

        if (value === 'rutube') return ['rutube'];
        if (value === 'vk') return ['vk'];

        return ['rutube', 'vk'];
    }

    function formatDuration(seconds) {
        seconds = toInt(seconds);

        if (!seconds) return '';

        var hours = Math.floor(seconds / 3600);
        var minutes = Math.floor((seconds % 3600) / 60);
        var rest = seconds % 60;
        var pad = function (number) {
            return (number < 10 ? '0' : '') + number;
        };

        return hours ? hours + ':' + pad(minutes) + ':' + pad(rest) : minutes + ':' + pad(rest);
    }

    function shorten(text, limit) {
        text = String(text || '');

        return text.length > limit ? text.slice(0, limit - 1) + '…' : text;
    }

    // Отправка запроса нативным HTTP Лампы: на Android TV без ограничений CORS.
    // tracker — массив, в котором можно отменить запросы через network.clear().
    function send(url, form, dataType, timeout, onOk, onErr, tracker) {
        var network = new Lampa.Reguest();
        var body = form ? $.param(form) : false;

        network.timeout(timeout || 15000);

        if (tracker) tracker.push(network);

        network.native(url, function (data) {
            try {
                onOk(data);
            } catch (e) {
                console.error('[lampa-plagin]', PLUGIN_NAME, e);
                if (onErr) onErr(e);
            }
        }, function (xhr) {
            if (onErr) onErr(xhr || {});
        }, body, { dataType: dataType || 'json' });

        return network;
    }

    function cancelAll(list) {
        if (!list) return;

        for (var i = 0; i < list.length; i++) {
            try {
                list[i].clear();
            } catch (e) {}
        }

        list.length = 0;
    }

    /* ---------- VK Видео ---------- */

    var tokenWaiters = [];
    var tokenLoading = false;

    function readVkToken() {
        try {
            var raw = localStorage.getItem(VK_TOKEN_KEY);
            if (!raw) return null;

            var data = JSON.parse(raw);
            var now = Math.floor(Date.now() / 1000);

            if (data && typeof data.access_token === 'string' && data.access_token &&
                (!data.expired_at || Number(data.expired_at) > now + 60)) {
                return data.access_token;
            }
        } catch (e) {}

        return null;
    }

    function storeVkToken(token, expiredAt) {
        try {
            localStorage.setItem(VK_TOKEN_KEY, JSON.stringify({
                access_token: token,
                expired_at: toInt(expiredAt)
            }));
        } catch (e) {}
    }

    function dropVkToken() {
        try {
            localStorage.removeItem(VK_TOKEN_KEY);
        } catch (e) {}
    }

    // Гостевая сессия VK: выдаётся на сутки, хранится в localStorage.
    function getVkToken(force, cb) {
        if (!force) {
            var cached = readVkToken();

            if (cached) return cb(null, cached);
        }

        tokenWaiters.push(cb);

        if (tokenLoading) return;

        tokenLoading = true;

        var url = 'https://api.vk.com/oauth/get_anonym_token?client_id=' + VK_CLIENT + '&scope=video';

        send(url, null, 'json', 12000, function (data) {
            var token = data && (data.token || (data.data && data.data.access_token));
            var expired = data && (data.expired_at || (data.data && data.data.expired_at));
            var waiters = tokenWaiters.splice(0);

            tokenLoading = false;

            if (typeof token === 'string' && token) {
                storeVkToken(token, expired);

                for (var i = 0; i < waiters.length; i++) waiters[i](null, token);
            } else {
                for (var j = 0; j < waiters.length; j++) waiters[j]('token');
            }
        }, function () {
            var waiters = tokenWaiters.splice(0);

            tokenLoading = false;

            for (var i = 0; i < waiters.length; i++) waiters[i]('net');
        });
    }

    // Вызов метода VK API с гостевым токеном и повтором при его истечении.
    function vkRequest(url, form, cb, tracker) {
        function call(token, retried) {
            var body = {}, name;

            for (name in form) {
                if (Object.prototype.hasOwnProperty.call(form, name)) body[name] = form[name];
            }

            body.access_token = token;

            send(url, body, 'json', 15000, function (data) {
                if (data && data.error) {
                    var code = Number(data.error.error_code);

                    if (code === 5 && !retried) {
                        dropVkToken();

                        return getVkToken(true, function (err, fresh) {
                            if (err) return cb(err);

                            call(fresh, true);
                        });
                    }

                    return cb('vk:' + code);
                }

                cb(null, data && data.response);
            }, function () {
                cb('net');
            }, tracker);
        }

        getVkToken(false, function (err, token) {
            if (err) return cb(err);

            call(token, false);
        });
    }

    function vkGroupNames(groups) {
        var map = {};

        if (!Array.isArray(groups)) return map;

        for (var i = 0; i < groups.length; i++) {
            var group = groups[i];

            if (group && typeof group.name === 'string' && group.id !== undefined) {
                map[String(group.id)] = trim(group.name);
            }
        }

        return map;
    }

    function vkThumb(imageList) {
        if (!Array.isArray(imageList)) return '';

        var best = '', bestScore = null;

        for (var i = 0; i < imageList.length; i++) {
            var image = imageList[i];

            if (!image) continue;

            var url = safeHttps(image.url);

            if (!url) continue;

            var width = toInt(image.width);
            var height = toInt(image.height);
            var score = [width < 320 ? 1 : 0, Math.abs(width - 320), Math.abs(width * 9 - height * 16)];
            var better = !bestScore ||
                score[0] < bestScore[0] ||
                (score[0] === bestScore[0] && (score[1] < bestScore[1] ||
                (score[1] === bestScore[1] && score[2] < bestScore[2])));

            if (better) {
                best = url;
                bestScore = score;
            }
        }

        return best;
    }

    function normalizeVk(entries, groups) {
        var names = vkGroupNames(groups);
        var items = [], seen = {};

        if (!Array.isArray(entries)) return items;

        for (var i = 0; i < entries.length && items.length < VK_LIMIT; i++) {
            var entry = entries[i];
            var video = entry && (entry.video || entry);

            if (!video || typeof video !== 'object') continue;

            var id = String(video.owner_id) + '_' + String(video.id);

            if (!/^-?[1-9][0-9]*_[1-9][0-9]*$/.test(id) || seen[id]) continue;

            if (video.live === 1 || video.live === '1' || video.live === true) continue;
            if (video.is_private || video.is_deleted || video.content_restricted ||
                video.processing || video.converting || video.upcoming) continue;
            if (video.can_view === 0 || video.can_view === '0' || video.can_view === false) continue;

            var title = trim(video.title);

            if (!title) continue;

            seen[id] = true;

            var author = '';

            if (video.owner_id < 0) author = names[String(-video.owner_id)] || '';
            if (!author && typeof video.owner_name === 'string') author = trim(video.owner_name);

            items.push({
                source: 'vk',
                id: id,
                title: title,
                author: author,
                duration: toInt(video.duration),
                uploadedYear: yearFromTimestamp(video.date),
                thumbnail: vkThumb(video.image) || vkThumb(video.first_frame),
                files: video.files && typeof video.files === 'object' ? video.files : null
            });
        }

        return items;
    }

    function searchVk(query, cb, tracker) {
        var url = 'https://api.vkvideo.ru/method/catalog.getVideoSearchWeb2?v=' + VK_VERSION +
            '&client_id=' + VK_CLIENT;

        vkRequest(url, { q: query, count: VK_LIMIT, content_type: 'video' }, function (err, response) {
            if (err) return cb(err);

            if (!response || typeof response !== 'object') return cb('bad');

            if (!Array.isArray(response.catalog_videos)) return cb(null, []);

            cb(null, normalizeVk(response.catalog_videos, response.groups));
        }, tracker);
    }

    // Настройка «Качество»: max (по умолчанию), lampa или число (2160/1440/1080/720/480).
    function selectedQualitySetting() {
        try {
            var value = String(Lampa.Storage.field(STORAGE_QUALITY) || 'max');

            if (value === 'max' || value === 'lampa') return value;

            var height = parseInt(value, 10);

            if (height > 0) return height;
        } catch (e) {}

        return 'max';
    }

    function pickQuality(quality) {
        var keys = [], key;

        for (key in quality) {
            if (Object.prototype.hasOwnProperty.call(quality, key)) {
                var height = toInt(key);

                if (height > 0 && quality[key]) keys.push(height);
            }
        }

        if (!keys.length) return '';

        keys.sort(function (a, b) { return b - a; });

        var setting = selectedQualitySetting();

        if (setting === 'max') return quality[keys[0] + 'p'];

        var preferred = setting === 'lampa'
            ? (toInt(Lampa.Storage.field('video_quality_default')) || 1080)
            : setting;

        if (quality[preferred + 'p']) return quality[preferred + 'p'];

        var below = 0, above = 99999;

        for (var i = 0; i < keys.length; i++) {
            if (keys[i] <= preferred && keys[i] > below) below = keys[i];
            if (keys[i] > preferred && keys[i] < above) above = keys[i];
        }

        if (below) return quality[below + 'p'];
        if (above !== 99999) return quality[above + 'p'];

        return quality[keys[0] + 'p'];
    }

    function vkStream(files) {
        if (!files || typeof files !== 'object') return null;

        var heights = [2160, 1440, 1080, 720, 480, 360, 240, 144];
        var quality = {}, count = 0;

        for (var i = 0; i < heights.length; i++) {
            var height = heights[i];
            var url = safeHttps(files['mp4_' + height]) ||
                safeHttps(files['url' + height]) ||
                safeHttps(files['cache' + height]);

            if (url) {
                quality[height + 'p'] = url;
                count++;
            }
        }

        if (count) return { url: pickQuality(quality), quality: quality };

        var hls = safeHttps(files.hls_fmp4) || safeHttps(files.hls) ||
            safeHttps(files.hls_url) || safeHttps(files.hls_ondemand);

        if (hls) return { url: hls };

        return null;
    }

    function resolveVk(item, cb, tracker) {
        var url = 'https://api.vk.com/method/video.getByIds?v=' + VK_VERSION + '&client_id=' + VK_CLIENT;

        vkRequest(url, { videos: item.id, video_fields: 'files' }, function (err, response) {
            var list = [];

            if (!err && response) {
                if (Array.isArray(response)) list = response;
                else if (Array.isArray(response.items)) list = response.items;
            }

            for (var i = 0; i < list.length; i++) {
                var video = list[i];

                if (!video || String(video.owner_id) + '_' + String(video.id) !== item.id) continue;

                if (video.is_private || video.is_deleted || video.content_restricted ||
                    video.processing || video.converting || video.upcoming) {
                    return cb('unavailable');
                }

                var stream = vkStream(video.files);

                if (stream) return cb(null, stream);
            }

            // Ссылки из выдачи VK тоже содержат потоки: они привязаны к IP и живут до ~суток.
            var fallback = item.files ? vkStream(item.files) : null;

            if (fallback) return cb(null, fallback);

            if (err && err !== 'vk:5') return cb(err);

            cb('no_stream');
        }, tracker);
    }

    /* ---------- RuTube ---------- */

    function normalizeRutube(results) {
        var items = [], seen = {};

        if (!Array.isArray(results)) return items;

        for (var i = 0; i < results.length && items.length < RUTUBE_LIMIT; i++) {
            var video = results[i];

            if (!video || typeof video !== 'object') continue;

            var id = String(video.id || '');

            if (!/^[0-9a-f]{32}$/.test(id) || seen[id]) continue;

            if (video.is_paid || video.is_deleted || video.is_hidden || video.is_locked || video.is_audio) continue;
            if (video.is_livestream === true || video.stream_type === 'broadcast') continue;

            var title = trim(video.title);

            if (!title) continue;

            seen[id] = true;

            items.push({
                source: 'rutube',
                id: id,
                title: title,
                author: video.author && typeof video.author.name === 'string' ? trim(video.author.name) : '',
                duration: toInt(video.duration),
                uploadedYear: yearFromString(video.publication_ts || video.created_ts),
                thumbnail: safeHttps(video.thumbnail_url) ||
                    safeHttps(video.author && video.author.avatar_url) || ''
            });
        }

        return items;
    }

    function searchRutube(query, cb, tracker) {
        var url = 'https://rutube.ru/api/search/video/?perpage=' + RUTUBE_LIMIT +
            '&query=' + encodeURIComponent(query.slice(0, 120));

        send(url, null, 'json', 15000, function (data) {
            if (!data || !Array.isArray(data.results)) return cb('bad');

            cb(null, normalizeRutube(data.results));
        }, function () {
            cb('net');
        }, tracker);
    }

    function absoluteUrl(base, reference) {
        if (/^https?:\/\//i.test(reference)) return reference;

        try {
            return new URL(reference, base).href;
        } catch (e) {}

        var origin = /^(https?:\/\/[^\/]+)/i.exec(base);

        if (!origin) return '';

        if (reference.charAt(0) === '/') return origin[1] + reference;

        return base.replace(/[^\/]*$/, '') + reference;
    }

    // Разбор master-плейлиста RuTube: доступные качества и признак отдельных аудиодорожек.
    function parseRutubeMaster(text, baseUrl) {
        var result = { audio: false, quality: {} };

        if (typeof text !== 'string' || text.indexOf('#EXTM3U') < 0) return result;

        var lines = text.split(/\r?\n/);

        for (var i = 0; i < lines.length; i++) {
            var line = trim(lines[i]);

            if (!line) continue;

            if (line.indexOf('#EXT-X-MEDIA:') === 0) {
                result.audio = true;
                continue;
            }

            if (line.indexOf('#EXT-X-STREAM-INF:') !== 0) continue;

            if (/(?:^|[:,])AUDIO=/i.test(line)) result.audio = true;

            var resolution = /(?:^|[:,])RESOLUTION=(\d{1,5})x(\d{1,5})/i.exec(line);
            var next = '';

            for (var j = i + 1; j < lines.length; j++) {
                var candidate = trim(lines[j]);

                if (!candidate || candidate.charAt(0) === '#') continue;

                next = candidate;
                i = j;
                break;
            }

            if (!resolution || !next) continue;

            var height = parseInt(resolution[2], 10);

            if (!(height > 0) || height > 4320) continue;

            var variant = safeHttps(absoluteUrl(baseUrl, next));

            if (!variant) continue;

            var qualityKey = height + 'p';

            if (!result.quality[qualityKey]) result.quality[qualityKey] = variant;
        }

        return result;
    }

    function resolveRutubeStream(masterUrl, cb, tracker) {
        // «Как в настройках Лампы» — отдаём master и адаптивный HLS выбирает уровень сам.
        if (selectedQualitySetting() === 'lampa') return cb(null, { url: masterUrl });

        if (masterUrl.indexOf('.m3u8') < 0) return cb(null, { url: masterUrl });

        send(masterUrl, null, 'text', 12000, function (text) {
            var parsed = parseRutubeMaster(text, masterUrl);

            // С отдельными аудиодорожками (EXT-X-MEDIA) master не дробим: плеер покажет выбор дорожек.
            if (parsed.audio || !Object.keys(parsed.quality).length) return cb(null, { url: masterUrl });

            var picked = pickQuality(parsed.quality);

            if (!picked) return cb(null, { url: masterUrl });

            cb(null, { url: picked, quality: parsed.quality });
        }, function () {
            cb(null, { url: masterUrl });
        }, tracker);
    }

    function resolveRutube(item, cb, tracker) {
        var url = 'https://rutube.ru/api/play/options/' + encodeURIComponent(item.id) + '/?format=json';

        send(url, null, 'json', 15000, function (data) {
            if (!data || typeof data !== 'object') return cb('bad');

            if (data.is_paid || data.is_deleted || data.is_hidden || data.is_locked || data.is_audio) {
                return cb('unavailable');
            }

            if (data.drm_token) return cb('drm');

            if (data.has_video === false || data.has_video === 0) return cb('unavailable');

            var access = data.acl_access;

            if (access && typeof access === 'object' &&
                (access.allowed === false || access.allowed === 0 || access.allowed === '0')) {
                return cb('unavailable');
            }

            var balancer = data.video_balancer || {};
            var candidates = [balancer.m3u8, balancer.hls, balancer.default, balancer.mp4];
            var stream = '';

            for (var i = 0; i < candidates.length; i++) {
                stream = safeHttps(candidates[i]);
                if (stream) break;
            }

            if (!stream) return cb('no_stream');

            resolveRutubeStream(stream, cb, tracker);
        }, function () {
            cb('net');
        }, tracker);
    }

    var SOURCES = {
        rutube: { id: 'rutube', name: 'RuTube', search: searchRutube, resolve: resolveRutube },
        vk: { id: 'vk', name: 'VK Видео', search: searchVk, resolve: resolveVk }
    };

    function errorText(source, err) {
        err = String(err || '');

        if (err === 'net') {
            return source === 'rutube'
                ? 'RuTube не ответил. В браузере запросы к RuTube блокирует CORS — работает в Android-приложении Лампы.'
                : 'VK Видео не ответил. В браузере запросы к VK блокирует CORS — работает в Android-приложении Лампы.';
        }

        if (err === 'token') return 'VK не открыл гостевую сессию. Попробуйте позже.';
        if (err === 'unavailable') return source === 'rutube' ? 'RuTube ограничил доступ к этому видео.' : 'VK ограничил доступ к этому видео.';
        if (err === 'drm') return 'Это видео RuTube защищено DRM и не воспроизводится напрямую.';
        if (err === 'no_stream') return source === 'rutube' ? 'RuTube не выдал ссылку на поток.' : 'VK не выдал прямую ссылку — попробуйте другой ролик.';
        if (err === 'bad') return 'Источник вернул неожиданный ответ.';

        if (err.indexOf('vk:') === 0) {
            var code = parseInt(err.slice(3), 10);

            if (code === 6) return 'Слишком много запросов к VK. Повторите позже.';
            if (code === 5) return 'VK отклонил гостевую сессию. Попробуйте ещё раз.';
            if (code === 7 || code === 15 || code === 30 || code === 203 || code === 204) return 'VK ограничил гостевой поиск.';
            if (code === 14 || code === 17) return 'VK требует подтвердить вход или пройти проверку.';

            return 'VK вернул ошибку ' + code + '.';
        }

        return 'Не удалось получить видео.';
    }

    /* ---------- данные карточки ---------- */

    // Сезон и серия из заголовка ролика: «Клиника 10 сезон 1 серия»,
    // «Клиника. Сезон 10. Серия 1», «Scrubs.2026.S02E09», «2 сезон 11 - 15 серии».
    function parseSeasonEpisode(title) {
        var text = String(title || '');
        var season = 0, episode = 0, episodeEnd = 0, match, rest = text;

        if ((match = /\bS\s*0*(\d{1,2})\s*[._ -]?\s*E\s*0*(\d{1,4})/i.exec(text))) {
            season = parseInt(match[1], 10);
            episode = parseInt(match[2], 10);
        } else if ((match = /\b0*(\d{1,2})\s*[xх]\s*0*(\d{1,4})\b/i.exec(text))) {
            season = parseInt(match[1], 10);
            episode = parseInt(match[2], 10);
        } else if ((match = /\bS\s*0*(\d{1,2})\b/i.exec(text))) {
            season = parseInt(match[1], 10);
        } else {
            if ((match = /(\d{1,2})\s*(?:-?й\s*)?(?:сезон|season)/i.exec(text))) {
                season = parseInt(match[1], 10);
            } else if ((match = /(?:сезон|season)\s*[.:№#-]?\s*(\d{1,2})(?!\d)/i.exec(text))) {
                season = parseInt(match[1], 10);
            }

            if (season > 0 && match) {
                rest = text.slice(0, match.index) + ' ' + text.slice(match.index + match[0].length);
            }
        }

        if (!episode) {
            if ((match = /(\d{1,4})(?:\s*[-–—]\s*(\d{1,4}))?\s*(?:-?я\s*)?(?:серия|серии|серию|серий|эпизод|episodes?)/i.exec(rest))) {
                episode = parseInt(match[1], 10);
                if (match[2]) episodeEnd = parseInt(match[2], 10);
            } else if ((match = /(?:серия|серии|серию|серий|эпизод|episodes?)\s*[.:№#-]?\s*(\d{1,4})(?:\s*[-–—]\s*(\d{1,4}))?/i.exec(rest))) {
                episode = parseInt(match[1], 10);
                if (match[2]) episodeEnd = parseInt(match[2], 10);
            }
        }

        if (season > 99) season = 0;
        if (episode > 999) episode = 0;
        if (episodeEnd > 999) episodeEnd = 0;

        return { season: season, episode: episode, episodeEnd: episodeEnd };
    }

    // Годы в заголовке: «(сериал, 2026)», «(2026–...)», «(2001–2010)».
    function titleYears(title) {
        var years = [], match;
        var re = /\b((?:19|20)\d{2})\b/g;
        var text = String(title || '');

        while ((match = re.exec(text))) years.push(parseInt(match[1], 10));

        return years;
    }

    // Диапазон сезонов: «1-4 сезон», «[s01-s04]», «Сезон 1-4».
    // Не путать с «11 сезон 1-2 серии» — там диапазон серий.
    function hasSeasonRange(title) {
        var text = String(title || '');

        if (/\[s\s*\d{1,2}\s*[-–—]\s*\d{1,2}\]/i.test(text)) return true;
        if (/\d{1,2}\s*[-–—]\s*\d{1,2}\s*(?:-?й\s*)?(?:сезон|season)/i.test(text)) return true;
        if (/(?:сезон|season)\s*[:№#-]?\s*\d{1,2}\s*[-–—]\s*\d{1,2}(?!\d)(?!\s*(?:-?я\s*)?(?:серия|серии|серию|серий|эпизод|episode))/i.test(text)) return true;

        return false;
    }

    function isSeriesCard(card) {
        if (!card) return false;

        return card.media_type === 'tv' ||
            (card.media_type !== 'movie' && !!(
                card.first_air_date ||
                card.number_of_seasons ||
                (card.seasons && card.seasons.length) ||
                (!card.release_date && (card.name || card.original_name))
            ));
    }

    function cardInfo(card) {
        var series = isSeriesCard(card);
        var title, alt;

        if (series) {
            title = card.name || card.original_name || card.title || card.original_title;
            alt = card.original_name || card.original_title;
        } else {
            title = card.title || card.original_title || card.name || card.original_name;
            alt = card.original_title || card.original_name;
        }

        title = trim(title);
        alt = trim(alt);

        if (alt.toLowerCase() === title.toLowerCase()) alt = '';

        return { series: series, title: title, alt: alt };
    }

    /* ---------- экран результатов ---------- */

    function SearchComponent(object) {
        var root = $('<div class="rtvk layer--wheight"></div>');
        var controlsEl = null;
        var scrollBox = null;
        var scroll = null;
        var destroyed = false;
        var initialized = false;
        var seq = 0;
        var requests = [];
        var discoveryRequests = [];
        var resolveRequests = [];
        var busy = false;
        var playToken = 0;

        var movie = (object && object.movie) || {};
        var series = !!(object && object.isSeries);
        var state = {
            base: trim(object && object.search),
            alt: trim(object && object.altSearch),
            season: 0,
            extraSeason: 0,
            extraSeasons: [],
            episode: 0,
            filter: 'all',
            focusKey: '',
            year: 0,
            seasonOffset: 0,
            discoveryDone: false,
            data: {
                rutube: { status: 'idle', items: [], error: '' },
                vk: { status: 'idle', items: [], error: '' }
            }
        };

        if (!state.base) {
            var info = cardInfo(movie);

            state.base = info.title;
            state.alt = info.alt;
            series = info.series;
        }

        state.year = cardYear();

        if (series && state.year) {
            var cachedMapping = readCachedMapping();

            if (cachedMapping) {
                state.seasonOffset = cachedMapping.offset;
                state.extraSeasons = cachedMapping.extras;
                state.discoveryDone = true;
            }
        }

        function sourceKey() { return 'chip:source'; }
        function itemKey(source, item) { return 'item:' + source + ':' + item.id; }
        function seasonKey() { return 'chip:season'; }
        function episodeKey() { return 'chip:episode'; }
        function queryKey() { return 'chip:query'; }
        function retryKey() { return 'chip:retry'; }

        // Фильтр «Источник» на экране результатов: all / rutube / vk.
        function ensureFilter() {
            var sources = enabledSources();

            if (state.filter !== 'all' && sources.indexOf(state.filter) < 0) state.filter = 'all';
        }

        // Видимые источники с учётом фильтра на экране результатов.
        function visibleSources() {
            var sources = enabledSources();

            if (!sources.length) return [];

            ensureFilter();

            if (state.filter !== 'all' && sources.indexOf(state.filter) >= 0) return [state.filter];

            return sources;
        }

        function mappedSeason() {
            if (state.extraSeason > 0) return state.extraSeason;
            if (state.season > 0) return state.season + state.seasonOffset;

            return 0;
        }

        function findExtraSeason(number) {
            for (var i = 0; i < state.extraSeasons.length; i++) {
                if (state.extraSeasons[i].number === number) return state.extraSeasons[i];
            }

            return null;
        }

        function currentEpisodeTotal() {
            if (state.extraSeason > 0) {
                var extra = findExtraSeason(state.extraSeason);

                return extra ? extra.episodes || 0 : 0;
            }

            return state.season > 0 ? episodeCount(state.season) : 0;
        }

        function hasSeasonSelector() {
            return series && (seasonNumbers().length > 0 || state.extraSeasons.length > 0);
        }

        function suffix() {
            var season = mappedSeason();
            var result = '';

            if (season > 0) result += ' ' + season + ' сезон';
            if (state.episode > 0) result += ' ' + state.episode + ' серия';
            // У продолжения без выбранного сезона «все» ищем по году карточки,
            // иначе выдача из старых сезонов того же названия.
            if (!season && state.seasonOffset > 0 && state.year) result += ' ' + state.year;

            return result;
        }

        function seasonLabel() {
            if (state.extraSeason > 0) {
                var extra = findExtraSeason(state.extraSeason);

                return 'Сезон ' + state.extraSeason + (extra && extra.year ? ' (' + extra.year + ')' : '');
            }

            if (!state.season) return 'Сезон: все';

            var mapped = state.season + state.seasonOffset;

            return mapped !== state.season ? 'Сезон ' + state.season + ' → ' + mapped : 'Сезон ' + state.season;
        }

        function cardYear() {
            var date = movie.first_air_date || (Array.isArray(movie.seasons) && movie.seasons[0] && movie.seasons[0].air_date) || '';
            var year = parseInt(String(date).slice(0, 4), 10);

            return year > 1900 && year < 2100 ? year : 0;
        }

        // Последний известный год карточки: last_air_date, даты сезонов, первый год.
        function cardLastYear() {
            var last = state.year;
            var date = movie.last_air_date || '';
            var year = parseInt(String(date).slice(0, 4), 10);

            if (year > last && year < 2100) last = year;

            var list = Array.isArray(movie.seasons) ? movie.seasons : [];

            for (var i = 0; i < list.length; i++) {
                year = parseInt(String(list[i] && list[i].air_date || '').slice(0, 4), 10);
                if (year > last && year < 2100) last = year;
            }

            return last;
        }

        function mapCacheKey() {
            return 'rutubevk_seasonmap2_' + (movie.id || movie.tmdb_id || state.base) + '_' +
                state.year + '_' + seasonNumbers().join('-');
        }

        function readCachedMapping() {
            try {
                var raw = localStorage.getItem(mapCacheKey());

                if (!raw) return null;

                var entry = JSON.parse(raw);

                if (entry && typeof entry.offset === 'number' && entry.offset >= 0 && entry.offset <= 50 &&
                    Date.now() - (entry.at || 0) < (entry.ttl || 7 * 24 * 3600 * 1000)) {
                    return {
                        offset: entry.offset,
                        extras: Array.isArray(entry.extras) ? entry.extras : []
                    };
                }
            } catch (e) {}

            return null;
        }

        function writeCachedMapping(offset, extras, ttl) {
            try {
                localStorage.setItem(mapCacheKey(), JSON.stringify({
                    offset: offset,
                    extras: extras || [],
                    at: Date.now(),
                    ttl: ttl || 7 * 24 * 3600 * 1000
                }));
            } catch (e) {}
        }

        // Подходит ли ролик под год карточки: по годам в заголовке («(сериал, 2026)»,
        // «(2001–2010)») или по году загрузки, если в заголовке года нет.
        function resultMatchesYear(item, year) {
            var years = titleYears(item && item.title);

            if (years.length) {
                for (var i = 0; i < years.length; i++) if (years[i] === year) return true;

                if (years.length >= 2) {
                    var min = Math.min.apply(null, years);
                    var max = Math.max.apply(null, years);

                    if (year >= min && year <= max && max - min <= 15) return true;
                }

                return false;
            }

            return !!(item && item.uploadedYear && Math.abs(item.uploadedYear - year) <= 1);
        }

        function itemLatestYear(item) {
            var years = titleYears(item && item.title);
            var latest = 0;

            for (var i = 0; i < years.length; i++) if (years[i] > latest) latest = years[i];

            if (item && item.uploadedYear > latest) latest = item.uploadedYear;

            return latest;
        }

        function collectDiscovery(items, stats, filterByYear) {
            if (!Array.isArray(items)) return;

            for (var i = 0; i < items.length; i++) {
                var item = items[i];

                if (!item || !item.title) continue;
                if (hasSeasonRange(item.title)) continue;

                var parsed = parseSeasonEpisode(item.title);

                if (!(parsed.season > 0)) continue;
                if (filterByYear && !resultMatchesYear(item, state.year)) continue;

                var entry = stats[parsed.season] || (stats[parsed.season] = { maxEpisode: 0, count: 0, latestYear: 0 });

                entry.count++;

                var episode = Math.max(parsed.episode || 0, parsed.episodeEnd || 0);

                if (episode > entry.maxEpisode) entry.maxEpisode = episode;

                var year = itemLatestYear(item);

                if (year > entry.latestYear) entry.latestYear = year;
            }
        }

        function hasDiscoveryStats(stats) {
            for (var key in stats) {
                if (Object.prototype.hasOwnProperty.call(stats, key)) return true;
            }

            return false;
        }

        // Сдвиг нумерации: карточка «Клиника» (2026) нумерует сезоны 1–2,
        // а на RuTube/VK это 10-й и 11-й (продолжение после первых 9 сезонов).
        // Сначала сверяем число серий в сезоне из карточки с максимумом серий
        // в найденных заголовках, иначе берём максимальный номер сезона в выдаче.
        function inferSeasonOffset(stats) {
            var list = seasonNumbers();
            var maxSeason = 0, maxCard = 0, key, i;

            for (key in stats) {
                if (Object.prototype.hasOwnProperty.call(stats, key) && parseInt(key, 10) > maxSeason) {
                    maxSeason = parseInt(key, 10);
                }
            }

            for (i = 0; i < list.length; i++) if (list[i] > maxCard) maxCard = list[i];

            var votes = {};

            for (key in stats) {
                if (!Object.prototype.hasOwnProperty.call(stats, key)) continue;

                var seasonNumber = parseInt(key, 10);
                var entry = stats[key];

                if (!(seasonNumber > 0) || !(entry.maxEpisode > 0)) continue;

                for (i = 0; i < list.length; i++) {
                    var number = list[i];
                    var episodes = episodeCount(number);

                    if (episodes > 0 && entry.maxEpisode === episodes) {
                        var delta = seasonNumber - number;

                        if (delta >= 0 && delta <= 50) votes[delta] = (votes[delta] || 0) + 1;
                    }
                }
            }

            var best = null, bestVotes = 0;

            for (key in votes) {
                if (!Object.prototype.hasOwnProperty.call(votes, key)) continue;

                var voteDelta = parseInt(key, 10);
                var count = votes[key];

                if (count > bestVotes ||
                    (count === bestVotes && maxSeason > maxCard && (best === null || voteDelta > best))) {
                    best = voteDelta;
                    bestVotes = count;
                }
            }

            if (best !== null && bestVotes > 0) return best;

            // Запасной вариант — только если в выдаче есть номера выше всех
            // сезонов карточки и их столько же, сколько сезонов в карточке.
            var high = {}, highCount = 0;

            for (key in stats) {
                if (!Object.prototype.hasOwnProperty.call(stats, key)) continue;

                var season = parseInt(key, 10);

                if (season > maxCard && season <= maxCard + 50 && !high[season]) {
                    high[season] = true;
                    highCount++;
                }
            }

            if (maxSeason > maxCard && highCount >= Math.max(1, maxCard)) return maxSeason - maxCard;

            return 0;
        }

        // Сезоны выше максимума карточки, вышедшие заметно позже её последнего
        // сезона: например, у старой «Клиники» (2001, сезоны 1–9) это 10 и 11 (2026).
        function extractExtraSeasons(stats) {
            var list = seasonNumbers();
            var maxCard = 0, lastYear = cardLastYear(), extras = [], i;

            for (i = 0; i < list.length; i++) if (list[i] > maxCard) maxCard = list[i];

            for (var key in stats) {
                if (!Object.prototype.hasOwnProperty.call(stats, key)) continue;

                var number = parseInt(key, 10);
                var entry = stats[key];

                if (!(number > maxCard && number <= maxCard + 50) || !entry) continue;
                if (!(entry.latestYear >= lastYear + 2)) continue;

                extras.push({
                    number: number,
                    episodes: Math.min(entry.maxEpisode || 0, 60),
                    year: entry.latestYear
                });
            }

            extras.sort(function (a, b) { return a.number - b.number; });

            return extras;
        }

        function gatherDiscovery(sources, query, filterByYear, done) {
            var stats = {};
            var left = sources.length;
            var succeeded = 0;

            sources.forEach(function (id) {
                SOURCES[id].search(query, function (err, items) {
                    if (destroyed) return;

                    if (!err) {
                        succeeded++;
                        collectDiscovery(items, stats, filterByYear);
                    }

                    left--;

                    if (left === 0) done(succeeded, stats);
                }, discoveryRequests);
            });
        }

        // Разведочный поиск по «название + год карточки»: узнаём, как источники
        // нумеруют сезоны продолжения, и кэшируем сдвиг для этой карточки.
        function startDiscovery() {
            if (!series || state.discoveryDone || !state.year || !state.base) return;

            var sources = enabledSources();

            if (!sources.length) return;

            state.discoveryDone = true;

            gatherDiscovery(sources, trim(state.base + ' ' + state.year), true, function (succeeded, stats) {
                if (destroyed || !succeeded) return;

                var before = currentQuery();
                var hasStats = hasDiscoveryStats(stats);
                var offset = inferSeasonOffset(stats);

                if (offset > 0) {
                    state.seasonOffset = offset;
                    state.extraSeasons = [];
                    writeCachedMapping(offset, [], hasStats ? 0 : 24 * 3600 * 1000);

                    if (initialized && currentQuery() !== before) runSearch();

                    return;
                }

                // Сезоны карточки могут быть не последними: продолжение бывает
                // отдельной карточкой (старая «Клиника» 1–9, новая 1–2 = 10–11
                // у источников). Ищем сезоны выше максимума карточки в общей выдаче.
                gatherDiscovery(sources, state.base, false, function (ok, allStats) {
                    if (destroyed) return;

                    var extras = ok ? extractExtraSeasons(allStats) : [];

                    state.seasonOffset = 0;
                    state.extraSeasons = extras;

                    writeCachedMapping(0, extras, (hasStats || extras.length) ? 0 : 24 * 3600 * 1000);
                });
            });
        }

        function currentQuery() {
            return trim(state.base + suffix());
        }

        function altQuery() {
            return state.alt ? trim(state.alt + suffix()) : '';
        }

        function seasonNumbers() {
            var map = {}, i;

            var list = Array.isArray(movie.seasons) ? movie.seasons : [];

            for (i = 0; i < list.length; i++) {
                var number = parseInt(list[i] && list[i].season_number, 10);

                if (number > 0 && number <= 50) map[number] = true;
            }

            var total = parseInt(movie.number_of_seasons, 10);

            if (total > 0 && total <= 50) {
                for (i = 1; i <= total; i++) map[i] = true;
            }

            return Object.keys(map).map(Number).sort(function (a, b) { return a - b; });
        }

        function episodeCount(season) {
            var count = 0;

            var list = Array.isArray(movie.seasons) ? movie.seasons : [];

            for (var i = 0; i < list.length; i++) {
                var item = list[i];

                if (!item || parseInt(item.season_number, 10) !== season) continue;

                var episodes = parseInt(item.episode_count, 10);

                if (episodes > count) count = episodes;
            }

            if (!count && parseInt(movie.number_of_seasons, 10) === 1) {
                var total = parseInt(movie.number_of_episodes, 10);

                if (total > 0) count = total;
            }

            return Math.min(count || 0, 60);
        }

        function isCurrent() {
            try {
                if (!Lampa.Activity || typeof Lampa.Activity.active !== 'function') return false;

                return Lampa.Activity.active() === object;
            } catch (e) {
                return false;
            }
        }

        function isContentActive() {
            try {
                if (!isCurrent() || !Lampa.Controller || typeof Lampa.Controller.enabled !== 'function') return false;

                return Lampa.Controller.enabled().name === 'content';
            } catch (e) {
                return false;
            }
        }

        function findFocusable(key) {
            if (!key) return null;

            var list = root.find('.selector');

            for (var i = 0; i < list.length; i++) {
                if (list.eq(i).attr('data-key') === key) return list[i];
            }

            return null;
        }

        function defaultFocusKey() {
            var sources = enabledSources();

            if (!sources.length) return '';

            var visible = visibleSources();

            for (var i = 0; i < visible.length; i++) {
                var data = state.data[visible[i]];

                if (data && data.status === 'done' && data.items.length) {
                    return itemKey(visible[i], data.items[0]);
                }
            }

            return sources.length > 1 ? sourceKey() : '';
        }

        function ensureVisible(row) {
            if (!scroll || !row || !row.length) return;

            var scroller = scroll.render(true);

            if (scroller && typeof scroll.shift === 'function') {
                var scrollerRect = scroller.getBoundingClientRect();
                var rowRect = row[0].getBoundingClientRect();
                var margin = 8;
                var delta = 0;

                if (rowRect.top < scrollerRect.top + margin) delta = rowRect.top - scrollerRect.top - margin;
                else if (rowRect.bottom > scrollerRect.bottom - margin) delta = rowRect.bottom - scrollerRect.bottom + margin;

                if (delta) scroll.shift(delta);
            } else {
                scroll.update(row);
            }
        }

        function makeChip(label, key, active, onEnter) {
            var chip = $('<div class="rtvk__chip selector"><span></span></div>');

            chip.attr('data-key', key);

            if (active) chip.addClass('rtvk__chip--active');

            chip.find('span').text(label);
            chip.on('hover:focus', function () { state.focusKey = key; });
            chip.on('hover:enter', function () { onEnter(); });

            return chip;
        }

        function renderControls() {
            controlsEl.empty();

            var sources = enabledSources();

            if (!sources.length) return;

            ensureFilter();

            if (sources.length > 1) {
                var filterLabel = state.filter === 'all'
                    ? 'Источник: все'
                    : 'Источник: ' + SOURCES[state.filter].name;

                controlsEl.append(makeChip(filterLabel, sourceKey(), false, pickSource));
            }

            if (hasSeasonSelector()) {
                controlsEl.append(makeChip(seasonLabel(), seasonKey(), false, pickSeason));
            }

            if ((state.season > 0 || state.extraSeason > 0) && currentEpisodeTotal() > 0) {
                controlsEl.append(makeChip(
                    state.episode ? 'Серия ' + state.episode : 'Серия: все',
                    episodeKey(), false, pickEpisode
                ));
            }

            controlsEl.append(makeChip(
                'Запрос: ' + shorten(currentQuery(), 34),
                queryKey(), false, editQuery
            ));
        }

        function buildRow(item, withSource) {
            var key = itemKey(item.source, item);
            var row = $(
                '<div class="rtvk__row selector">' +
                    '<div class="rtvk__thumb"></div>' +
                    '<div class="rtvk__info">' +
                        '<div class="rtvk__title"></div>' +
                        '<div class="rtvk__meta"></div>' +
                    '</div>' +
                '</div>'
            );

            row.attr('data-key', key);
            row.find('.rtvk__title').text(item.title);

            var meta = [];

            if (withSource) meta.push(SOURCES[item.source].name);
            if (item.author) meta.push(item.author);
            if (item.duration) meta.push(formatDuration(item.duration));

            row.find('.rtvk__meta').text(meta.join(' · '));

            if (item.thumbnail) {
                var image = $('<img alt="">');

                image.on('error', function () { image.remove(); });
                image.attr('src', item.thumbnail);
                row.find('.rtvk__thumb').append(image);
            } else {
                row.find('.rtvk__thumb').addClass('rtvk__thumb--empty');
            }

            row.on('hover:focus', function () {
                state.focusKey = key;
                ensureVisible(row);
            });
            row.on('hover:enter', function () {
                play(item);
            });

            return row;
        }

        function makeRetryRow() {
            var retry = $('<div class="rtvk__retry selector"><span>Повторить поиск</span></div>');

            retry.attr('data-key', retryKey());
            retry.on('hover:focus', function () {
                state.focusKey = retryKey();
                ensureVisible(retry);
            });
            retry.on('hover:enter', function () { runSearch(); });

            return retry;
        }

        function renderList() {
            scroll.clear();

            var sources = enabledSources();

            if (!sources.length) {
                scroll.append($('<div class="rtvk__empty"></div>').text(
                    'Включите RuTube или VK Видео в «Мои плагины → ' + PLUGIN_NAME + '».'
                ));
                return;
            }

            var visible = visibleSources();
            var single = visible.length === 1;
            var loading = false, done = 0, itemsCount = 0;
            var errors = [], i;

            for (i = 0; i < visible.length; i++) {
                var info = state.data[visible[i]] || { status: 'idle', items: [], error: '' };

                if (info.status === 'done') {
                    done++;
                    itemsCount += info.items.length;
                } else if (info.status === 'error') {
                    errors.push(visible[i]);
                } else {
                    loading = true;
                }
            }

            if (!done && !errors.length) {
                var names = [];

                for (i = 0; i < visible.length; i++) names.push(SOURCES[visible[i]].name);

                scroll.append($('<div class="rtvk__empty"></div>').text('Поиск: ' + names.join(' и ') + '…'));
                return;
            }

            var heading = $('<div class="rtvk__heading"></div>');

            heading.text(single
                ? SOURCES[visible[0]].name + ' — «' + currentQuery() + '»'
                : '«' + currentQuery() + '»');
            scroll.append(heading);

            if (!itemsCount && !loading && !errors.length) {
                scroll.append($('<div class="rtvk__empty"></div>').text(
                    'Ничего не найдено. Измените запрос или выберите другой сезон/серию.'
                ));
                return;
            }

            var needHeadings = !single;

            for (i = 0; i < visible.length; i++) {
                var id = visible[i];
                var source = SOURCES[id];
                var data = state.data[id] || { status: 'idle', items: [], error: '' };

                if (needHeadings) {
                    scroll.append($('<div class="rtvk__section"></div>').text(
                        source.name + (data.status === 'done' ? ' · ' + data.items.length : '')
                    ));
                }

                if (data.status === 'done') {
                    if (!data.items.length) {
                        scroll.append($('<div class="rtvk__empty rtvk__empty--in"></div>').text('Ничего не найдено'));
                        continue;
                    }

                    for (var j = 0; j < data.items.length; j++) {
                        scroll.append(buildRow(data.items[j], needHeadings));
                    }
                } else if (data.status === 'error') {
                    scroll.append($('<div class="rtvk__empty rtvk__empty--in"></div>').text(errorText(id, data.error)));
                } else {
                    scroll.append($('<div class="rtvk__empty rtvk__empty--in"></div>').text('Поиск: ' + source.name + '…'));
                }
            }

            if (errors.length) scroll.append(makeRetryRow());
        }

        function renderAll(focus) {
            ensureFilter();
            renderControls();
            renderList();

            if (focus === false || !isContentActive()) return;

            var key = state.focusKey;

            if (!findFocusable(key)) key = defaultFocusKey();

            state.focusKey = key;

            var element = findFocusable(key);

            if (element) {
                Lampa.Controller.collectionSet(root[0]);
                Lampa.Controller.collectionFocus(element, root[0]);
            }
        }

        function applyResult(id, err, items, mySeq) {
            if (destroyed || mySeq !== seq) return;

            state.data[id] = {
                status: err ? 'error' : 'done',
                items: items || [],
                error: err || ''
            };

            var data = state.data[id];

            if (data.status === 'done' && data.items.length && state.focusKey === sourceKey() &&
                (state.filter === 'all' || state.filter === id)) {
                state.focusKey = itemKey(id, data.items[0]);
            }

            renderAll();
        }

        function searchWithFallback(id, mySeq) {
            var source = SOURCES[id];
            var query = currentQuery();
            var alternative = altQuery();

            source.search(query, function (err, items) {
                if (destroyed || mySeq !== seq) return;

                if (err || (items && items.length) || !alternative || alternative === query) {
                    return applyResult(id, err, items, mySeq);
                }

                source.search(alternative, function (err2, items2) {
                    if (destroyed || mySeq !== seq) return;

                    applyResult(id, null, err2 ? [] : (items2 || []), mySeq);
                }, requests);
            }, requests);
        }

        function runSearch() {
            seq++;

            var mySeq = seq;

            cancelAll(requests);

            var sources = enabledSources();

            if (!sources.length) {
                state.focusKey = '';
                renderAll();
                return;
            }

            ensureFilter();

            var focusWasItem = state.focusKey.indexOf('item:') === 0;

            for (var i = 0; i < sources.length; i++) {
                state.data[sources[i]] = { status: 'loading', items: [], error: '' };
            }

            if (!state.focusKey || focusWasItem) {
                state.focusKey = sources.length > 1 ? sourceKey() : '';
            }

            renderAll();

            for (var j = 0; j < sources.length; j++) searchWithFallback(sources[j], mySeq);
        }

        function pickSource() {
            if (!Lampa.Select || typeof Lampa.Select.show !== 'function') return;

            var sources = enabledSources();

            if (sources.length < 2) return;

            var items = [{ title: 'Все', value: 'all', selected: state.filter === 'all' }];

            sources.forEach(function (id) {
                var data = state.data[id];
                var title = SOURCES[id].name + (data && data.status === 'done' ? ' (' + data.items.length + ')' : '');

                items.push({ title: title, value: id, selected: state.filter === id });
            });

            Lampa.Select.show({
                title: 'Источник',
                items: items,
                onSelect: function (item) {
                    if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('content');

                    state.filter = item.value;
                    state.focusKey = sourceKey();
                    renderAll();
                },
                onBack: function () {
                    if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('content');
                }
            });
        }

        function pickSeason() {
            if (!Lampa.Select || typeof Lampa.Select.show !== 'function') return;

            var items = [{
                title: 'Все сезоны',
                value: 0,
                selected: !state.season && !state.extraSeason
            }];

            seasonNumbers().forEach(function (number) {
                var mapped = number + state.seasonOffset;

                items.push({
                    title: mapped !== number
                        ? 'Сезон ' + number + ' (в источниках ' + mapped + ')'
                        : 'Сезон ' + number,
                    value: number,
                    selected: !state.extraSeason && state.season === number
                });
            });

            if (state.extraSeasons.length) {
                items.push({ title: 'Продолжение', separator: true });

                state.extraSeasons.forEach(function (extra) {
                    items.push({
                        title: 'Сезон ' + extra.number + (extra.year ? ' (' + extra.year + ')' : ''),
                        value: extra.number,
                        extra: true,
                        selected: state.extraSeason === extra.number
                    });
                });
            }

            Lampa.Select.show({
                title: 'Сезон',
                items: items,
                onSelect: function (item) {
                    if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('content');

                    if (item.extra) {
                        state.extraSeason = item.value;
                        state.season = 0;
                        state.episode = 0;
                    } else {
                        state.extraSeason = 0;
                        state.season = item.value;

                        if (state.episode > 0 && !(state.season > 0 && episodeCount(state.season) >= state.episode)) {
                            state.episode = 0;
                        }
                    }

                    state.focusKey = seasonKey();
                    runSearch();
                },
                onBack: function () {
                    if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('content');
                }
            });
        }

        function pickEpisode() {
            if (!Lampa.Select || typeof Lampa.Select.show !== 'function') return;

            var total = currentEpisodeTotal();

            if (!total) return;

            var items = [{ title: 'Все серии', value: 0, selected: state.episode === 0 }];

            for (var i = 1; i <= total; i++) {
                items.push({ title: 'Серия ' + i, value: i, selected: state.episode === i });
            }

            Lampa.Select.show({
                title: 'Серия',
                items: items,
                onSelect: function (item) {
                    if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('content');

                    state.episode = item.value;
                    state.focusKey = episodeKey();
                    runSearch();
                },
                onBack: function () {
                    if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('content');
                }
            });
        }

        function editQuery() {
            if (!Lampa.Input || typeof Lampa.Input.edit !== 'function') return;

            Lampa.Input.edit({
                title: 'Название для поиска',
                value: state.base,
                free: true,
                nosave: true
            }, function (value) {
                if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('content');

                value = trim(value);

                if (!value || value === state.base) return;

                state.base = value;
                state.alt = '';
                state.season = 0;
                state.extraSeason = 0;
                state.episode = 0;
                state.focusKey = queryKey();
                runSearch();
            });
        }

        function play(item) {
            if (busy) return;

            busy = true;

            var token = ++playToken;
            var controller = 'content';

            try {
                controller = Lampa.Controller.enabled().name || 'content';
            } catch (e) {}

            if (Lampa.Loading && typeof Lampa.Loading.start === 'function') {
                Lampa.Loading.start(function () {
                    playToken++;
                    busy = false;

                    if (Lampa.Loading.stop) Lampa.Loading.stop();
                });
            }

            SOURCES[item.source].resolve(item, function (err, stream) {
                if (token !== playToken || destroyed) return;

                busy = false;

                if (Lampa.Loading && typeof Lampa.Loading.stop === 'function') Lampa.Loading.stop();

                if (err || !stream || !stream.url) {
                    Lampa.Noty.show(errorText(item.source, err || 'no_stream'));
                    return;
                }

                var video = { title: item.title, url: stream.url };

                if (stream.quality) video.quality = stream.quality;

                // Как штатные торренты и online-плагины Лампы: запуск ролика
                // добавляет фильм в историю. По этому событию Кинопоиск (если
                // включён) сразу отмечает фильм просмотренным.
                if (movie && movie.id) {
                    try {
                        Lampa.Favorite.add('history', movie, 100);
                    } catch (e) {
                        console.error('[lampa-plagin]', PLUGIN_NAME, 'history add error', e);
                    }
                }

                try {
                    Lampa.Player.play(video);
                    Lampa.Player.playlist([video]);
                    Lampa.Player.callback(function () {
                        try {
                            Lampa.Controller.toggle(controller);
                        } catch (e) {}
                    });
                } catch (e) {
                    console.error('[lampa-plagin]', PLUGIN_NAME, e);
                    Lampa.Noty.show('Не удалось запустить плеер');
                }
            }, resolveRequests);
        }

        function build() {
            root.html(
                '<div class="rtvk__controls"></div>' +
                '<div class="rtvk__scrollbox"></div>'
            );

            controlsEl = root.find('.rtvk__controls');
            scrollBox = root.find('.rtvk__scrollbox');
            scroll = new Lampa.Scroll({ over: true });
            scroll.render().addClass('rtvk__scroll').appendTo(scrollBox);
        }

        this.create = function () {
            build();

            state.filter = 'all';
            state.focusKey = '';
            ensureFilter();

            if (enabledSources().length > 1) state.focusKey = sourceKey();

            renderAll(false);

            return root;
        };

        this.start = function () {
            if (destroyed) return;

            Lampa.Layer.update(root);

            Lampa.Controller.add('content', {
                invisible: true,
                toggle: function () {
                    Lampa.Controller.collectionSet(root[0]);

                    var key = state.focusKey;

                    if (!findFocusable(key)) key = defaultFocusKey();

                    state.focusKey = key;
                    Lampa.Controller.collectionFocus(findFocusable(key) || false, root[0]);
                },
                left: function () {
                    if (window.Navigator && Navigator.canmove('left')) Navigator.move('left');
                    else Lampa.Controller.toggle('menu');
                },
                up: function () {
                    if (window.Navigator && Navigator.canmove('up')) Navigator.move('up');
                    else Lampa.Controller.toggle('head');
                },
                down: function () {
                    if (window.Navigator && Navigator.canmove('down')) Navigator.move('down');
                },
                right: function () {
                    if (window.Navigator && Navigator.canmove('right')) Navigator.move('right');
                },
                back: function () {
                    if (Lampa.Activity && Lampa.Activity.backward) Lampa.Activity.backward();
                }
            });

            Lampa.Controller.toggle('content');

            if (!initialized) {
                initialized = true;
                startDiscovery();
                runSearch();
            }
        };

        this.render = function () {
            return root;
        };

        this.destroy = function () {
            destroyed = true;
            seq++;
            playToken++;

            var wasBusy = busy;

            busy = false;

            cancelAll(requests);
            cancelAll(discoveryRequests);
            cancelAll(resolveRequests);

            if (wasBusy && Lampa.Loading && typeof Lampa.Loading.stop === 'function') {
                try { Lampa.Loading.stop(); } catch (e) {}
            }

            if (scroll) {
                try {
                    scroll.clear();
                    scroll.destroy();
                } catch (e) {}
            }

            root.remove();
        };
    }

    /* ---------- кнопка на карточке ---------- */

    function openFromCard(card) {
        var info = cardInfo(card);

        if (!info.title) {
            Lampa.Noty.show('У карточки нет названия для поиска');
            return;
        }

        Lampa.Activity.push({
            component: SCREEN,
            url: '',
            title: 'RuTube / VK Видео',
            movie: card,
            search: info.title,
            altSearch: info.alt,
            isSeries: info.series
        });
    }

    function addCardButton(event) {
        if (!isEnabled() || !event || event.type !== 'complite') return;

        var card = event.data && event.data.movie;

        if (!card) return;

        var render = event.object && event.object.activity && event.object.activity.render
            ? event.object.activity.render()
            : null;

        if (!render || !render.length) return;

        render.find('.rutubevk-watch').remove();

        var container = render.find('.full-start-new__buttons').first();

        if (!container.length) container = render.find('.full-start__buttons').first();
        if (!container.length) return;

        var button = $(
            '<div class="full-start__button selector rutubevk-watch">' +
                '<svg class="rutubevk-watch__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
                    '<circle cx="10.5" cy="10.5" r="7"></circle>' +
                    '<path d="M15.8 15.8L21 21"></path>' +
                    '<path d="M8.8 7.8L13 10.5L8.8 13.2V7.8Z" fill="currentColor" stroke="none"></path>' +
                '</svg>' +
                '<span>RuTube / VK</span>' +
            '</div>'
        );

        button.on('hover:enter', function () {
            openFromCard(card);
        });

        container.prepend(button);
    }

    /* ---------- настройки ---------- */

    function addSettings() {
        if (window.rutubevk_settings_ready) return;
        window.rutubevk_settings_ready = true;

        Lampa.SettingsApi.addComponent({
            component: COMPONENT,
            icon: ICON,
            name: PLUGIN_NAME
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: STORAGE_ENABLED,
                type: 'trigger',
                values: '',
                default: false
            },
            field: {
                name: 'Включить',
                description: 'Добавляет кнопку «RuTube / VK» на страницу фильма или сериала'
            }
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: STORAGE_SOURCE,
                type: 'select',
                values: {
                    all: 'Все',
                    rutube: 'RuTube',
                    vk: 'VK Видео'
                },
                default: 'all'
            },
            field: {
                name: 'Источник',
                description: 'Где искать: оба сервиса, только RuTube или только VK Видео'
            }
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: STORAGE_QUALITY,
                type: 'select',
                values: {
                    max: 'Максимальное',
                    lampa: 'Как в настройках Лампы',
                    '2160': '2160p (4K)',
                    '1440': '1440p',
                    '1080': '1080p',
                    '720': '720p',
                    '480': '480p'
                },
                default: 'max'
            },
            field: {
                name: 'Качество',
                description: 'Максимальное — лучшее доступное у источника (VK до 2160p, RuTube до 1080p); «Как в настройках Лампы» использует «Качество видео по умолчанию»'
            }
        });
    }

    function addCss() {
        if (document.getElementById('rutubevk-style')) return;

        var style = document.createElement('style');

        style.id = 'rutubevk-style';
        style.type = 'text/css';
        style.appendChild(document.createTextNode(CSS));
        document.head.appendChild(style);
    }

    /* ---------- запуск ---------- */

    var inited = false;

    function init() {
        if (inited) return;

        inited = true;
        window.rutubevk_inited = true;

        addCss();
        addSettings();

        if (Lampa.Component && typeof Lampa.Component.add === 'function' &&
            typeof Lampa.Component.get === 'function' && !Lampa.Component.get(SCREEN)) {
            Lampa.Component.add(SCREEN, SearchComponent);
        }

        try {
            if (Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
                Lampa.Listener.follow('full', addCardButton);
            }
        } catch (e) {
            console.error('[lampa-plagin]', PLUGIN_NAME, 'не удалось подписаться на карточку:', e);
        }

        console.log('[lampa-plagin] RuTube и VK Видео подключён');
    }

    var bootTries = 0;

    (function boot() {
        if (window.rutubevk_inited) return;

        if (window.appready) {
            init();
            return;
        }

        if (window.Lampa && Lampa.Listener && !boot._followed) {
            boot._followed = true;

            try {
                Lampa.Listener.follow('app', function (event) {
                    if (event && event.type === 'ready') init();
                });
            } catch (e) {}
        }

        if (bootTries++ < 120) setTimeout(boot, 500);
    })();
})();
} catch (e) {
    console.error('[lampa-plagin] RuTube и VK Видео не загрузился:', e);
}
