/*!
 * One Button — фильм с одного нажатия через TorrServer.
 * Copyright (c) 2026 foreveryoungxxx
 * MIT License: см. LICENSES/one-button-MIT.txt.
 * Источник: https://github.com/foreveryoungxxx/lampa-one-button
 *
 * Перенесено в набор lampa-plagin; логика отбора сохранена. Правки набора:
 * встроено в установщик, настройки вынесены в «Мои плагины», по умолчанию
 * выключено, добавлены кэши разбора раздач и состояния сериала, а также
 * внешний запуск фильма/сериала по URL (см. README, «Запуск по ссылке»).
 */
(function(){
    'use strict';

    if(window.onebtn_plugin_ready) return;
    window.onebtn_plugin_ready = true;

    var GB = 1073741824;
    var FORMATS = ['asf','wmv','divx','avi','mp4','m4v','mov','3gp','3g2','mkv','trp','tp','mts','mpg','mpeg','dat','vob','rm','rmvb','m2ts','ts'];
    var DEFAULT_VOICES = 'Дубляж, LostFilm, HDrezka, NewStudio, Кубик в Кубе, Jaskier, Пифагор, Red Head Sound, TVShows, Сербин, ' +
        'Кравец, РЕН ТВ, Первый канал, НТВ, СТС, ТНТ, Кинопоиск, Amedia, AlexFilm, NovaFilm, Pazl Voice, Гаврилов, Живов, Михалёв, Володарский, Пучков, Невафильм, SDI Media, Мосфильм-Мастер, iTunes';

    /* ======================================================================
       PURE LOGIC (no DOM, no Lampa required)
       ====================================================================== */

    // Cyrillic-safe "word" token (JS \b works only for ASCII)
    function cyr(word){
        return new RegExp('(^|[^А-Яа-яЁёA-Za-z])(' + word + ')(?![А-Яа-яЁёA-Za-z])', 'i');
    }

    var RE_DUB_TITLE = /Дубляж|Дублированный|\bDub\b|\| D \||\| D$/i;
    var RE_DB = cyr('ДБ');
    var RE_RUS_SIGNAL = /Rus|Рус|MVO|AVO|Дубляж|\bDub\b/i;
    var RE_RUS_SHORT = cyr('ПМ|ЛМ|АП');
    var RE_RU_SIGNAL = cyr('РУ|RU');
    var RE_CAM = /\b(CAM|CAMRip|HDCAM|TS|TSRip|HDTS|TeleSync|TC|Telecine)\b/i;
    var RE_DV = /Dolby Vision|DoVi|\bDV\b/i;
    var RE_HDR_OK = /HDR10|SDR/i;

    function toInt(v){
        var n = parseInt(v, 10);
        return isNaN(n) ? null : n;
    }

    function audioStreams(item){
        var out = [];
        var list = item && item.ffprobe;

        if(list && list.length){
            for(var i = 0; i < list.length; i++){
                if(list[i] && list[i].codec_type == 'audio') out.push(list[i]);
            }
        }

        return out;
    }

    function streamIsRus(s){
        var t = s.tags || {};
        return /\brus\b|russian|рус/i.test((t.language || '') + ' ' + (t.title || ''));
    }

    // width/height -> quality; keeps standard heights, classifies letterboxed video by its long side
    function qualityFromDimensions(w, h){
        var short = Math.min(w, h);
        var long  = Math.max(w, h);
        var standards = [2160, 1440, 1080, 720, 576, 480];
        var i;

        for(i = 0; i < standards.length; i++){
            if(Math.abs(short - standards[i]) <= 8) return standards[i];
        }

        if(long >= 3200) return 2160;
        if(long >= 2200) return 1440;
        if(long >= 1600) return 1080;
        if(long >= 1100) return 720;
        if(long >= 700) return 480;

        return short;
    }

    // height from text: 2160p/1080i/720p/576p/480p, 1920x1080, 4K/UHD, Full HD, HD, SD
    function qualityFromText(text){
        text = (text || '') + '';

        var m = text.match(/(\d{3,4})\s*[pPiI](?![A-Za-zА-Яа-яЁё])/);
        if(m) return parseInt(m[1], 10);

        // Cyrillic «р» is also the year marker (2020 р.), so only known heights
        m = text.match(/(2160|1440|1080|720|576|480)\s*[рР](?![A-Za-zА-Яа-яЁё])/);
        if(m) return parseInt(m[1], 10);

        m = text.match(/(\d{3,4})\s*[xх×]\s*(\d{3,4})/);
        if(m) return qualityFromDimensions(parseInt(m[1], 10), parseInt(m[2], 10));

        if(/\b(?:4K|UHD)\b/i.test(text)) return 2160;
        if(/\b(?:Full\s*HD|FHD)\b/i.test(text)) return 1080;

        m = text.match(/\b(2160|1080|720|576|480)\b/);
        if(m) return parseInt(m[1], 10);

        if(/\bHD\b/i.test(text)) return 720;
        if(/\bSD\b/i.test(text)) return 480;

        return 0;
    }

    // video size from ffprobe, including non-standard resolutions (1920x800 etc.)
    function ffprobeQuality(item){
        var list = item && item.ffprobe;

        if(!list || !list.length) return 0;

        var best = 0;

        for(var i = 0; i < list.length; i++){
            var s = list[i];

            if(!s || s.codec_type != 'video') continue;

            var w = toInt(s.width);
            var h = toInt(s.height);
            var q = 0;

            if(w > 0 && h > 0) q = qualityFromDimensions(w, h);
            else if(h > 0) q = h;
            else if(w > 0) q = w;

            if(q > best) best = q;
        }

        return best;
    }

    function parseQuality(title, info, item){
        var q = qualityFromText(title);

        if(!q && info && info.quality) q = toInt(info.quality) || qualityFromText(info.quality);
        if(!q) q = ffprobeQuality(item);

        return q || 0;
    }

    // seasons: array (maybe empty = unknown); epFrom/epTo: null when whole season(s)
    function parseSeries(title, info){
        var seasons = [];
        var epFrom = null;
        var epTo = null;
        var m, a, b, i;

        function addRange(x, y){
            x = toInt(x);
            y = y === undefined || y === null || y === '' ? x : toInt(y);
            if(x === null || y === null || y < x || y - x > 40) return;
            for(var k = x; k <= y; k++) if(seasons.indexOf(k) < 0) seasons.push(k);
        }

        // seasons from title
        if((m = title.match(/\bS(\d{1,2})\s*[-–]\s*S?(\d{1,2})\b/i))) addRange(m[1], m[2]);
        else if((m = title.match(/\bS(\d{1,2})(?!\d)/i)) && !/\bS\d{1,2}E\d/i.test(title)) addRange(m[1]);

        if(!seasons.length && (m = title.match(/(?:^|\D)(\d{1,2})\s*[xх]\s*(\d{1,3})(?!\d)(?:\s*[-–]\s*(\d{1,3}))?/))){
            addRange(m[1]);
            epFrom = toInt(m[2]);
            epTo = m[3] ? toInt(m[3]) : epFrom;
        }

        if(!seasons.length && (m = title.match(/(\d{1,2})\s*[-–]\s*(\d{1,2})\s*сезон/i))) addRange(m[1], m[2]);
        if(!seasons.length && (m = title.match(/(\d{1,2})\s*сезон/i))) addRange(m[1]);
        if(!seasons.length && (m = title.match(/Сезон[ыа]?\s*:?\s*(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?/i))) addRange(m[1], m[2]);
        if(!seasons.length && (m = title.match(/Season\s*:?\s*(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?/i))) addRange(m[1], m[2]);

        // info.seasons wins when present
        if(info && info.seasons && info.seasons.length){
            seasons = [];
            for(i = 0; i < info.seasons.length; i++){
                a = toInt(info.seasons[i]);
                if(a !== null) seasons.push(a);
            }
        }

        // episode range
        if(epFrom === null){
            if((m = title.match(/Серии?\s*:?\s*(\d+)\s*[-–]\s*(\d+)/i))){
                epFrom = toInt(m[1]); epTo = toInt(m[2]);
            }
            else if((m = title.match(/(\d+)\s*[-–]\s*(\d+)\s*сери[яиюй]/i))){
                epFrom = toInt(m[1]); epTo = toInt(m[2]);
            }
            else if((m = title.match(/\(\s*(\d+)\s*[-–]\s*(\d+)\s+из\s+\d+\s*\)/i))){
                epFrom = toInt(m[1]); epTo = toInt(m[2]);
            }
        }

        if(epFrom !== null && (epTo === null || epTo < epFrom)){ epFrom = null; epTo = null; }

        return {seasons: seasons, epFrom: epFrom, epTo: epTo};
    }

    /* ---------- wrong-film guard ---------- */

    var RE_SEQUEL = /^(часть (2|вторая|ii|3|третья|iii)|part (2|two|ii|3|three|iii)|2|3|ii|iii|возвращение)( |$)/;

    function normTitle(s){
        return (s + '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').replace(/^ | $/g, '');
    }

    function yearOf(d){
        var y = parseInt(((d || '') + '').slice(0, 4), 10);
        return y > 0 ? y : 0;
    }

    function collectYears(text, info){
        var out = [];
        var re = /(?:^|[^\d])((?:19|20)\d\d)(?!\d)(?!\s*[xх×]\s*\d)/g;
        var m;

        while((m = re.exec(text))) out.push(parseInt(m[1], 10));

        var rel = info && parseInt(info.relased, 10);
        if(rel > 0) out.push(rel);

        return out;
    }

    // '' = same film, else the rule that rejected it: 'title' | 'year' | 'noyear' | 'sequel'
    function titleVerdict(item, card){
        if(!card) return '';

        var info = (item && item.info) || {};
        var serial = !!card.original_name;
        var wanted = [];
        var names = [card.title, card.original_title];
        var i, j;

        if(serial) names.push(card.name, card.original_name);

        for(i = 0; i < names.length; i++){
            var n = names[i] ? normTitle(names[i]) : '';
            if(n && wanted.indexOf(n) < 0) wanted.push(n);
        }

        var texts = [normTitle((item && item.Title) || '')];
        if(info.name) texts.push(normTitle(info.name));
        if(info.originalname) texts.push(normTitle(info.originalname));

        if(wanted.length){
            var found = false;

            for(i = 0; i < texts.length && !found; i++){
                for(j = 0; j < wanted.length; j++){
                    if((' ' + texts[i] + ' ').indexOf(' ' + wanted[j] + ' ') >= 0){ found = true; break; }
                }
            }

            if(!found) return 'title';

            if(!serial){
                var full = ' ' + texts[0] + ' ';
                for(j = 0; j < wanted.length; j++){
                    var at = full.indexOf(' ' + wanted[j] + ' ');
                    while(at >= 0){
                        var rest = full.slice(at + wanted[j].length + 2).replace(/^ +/, '');
                        if(RE_SEQUEL.test(rest)) return 'sequel';
                        at = full.indexOf(' ' + wanted[j] + ' ', at + 1);
                    }
                }
            }
        }

        var cardYear = yearOf(serial ? card.first_air_date : card.release_date);
        if(!cardYear) return '';

        var years = collectYears((item && item.Title) || '', info);

        if(!serial){
            if(!years.length) return 'noyear';
            for(i = 0; i < years.length; i++) if(Math.abs(years[i] - cardYear) <= 1) return '';
            return 'year';
        }

        if(!years.length){
            var exact = [normTitle(info.originalname || ''), normTitle(info.name || '')];
            var cn = [normTitle(card.original_name || ''), normTitle(card.name || '')];
            for(i = 0; i < exact.length; i++){
                if(exact[i] && cn.indexOf(exact[i]) >= 0) return '';
            }
            return 'noyear';
        }

        for(i = 0; i < years.length; i++) if(years[i] >= cardYear - 1) return '';
        return 'year';
    }

    function sameTitle(item, card){
        return titleVerdict(item, card) === '';
    }

    function parseRelease(item){
        item = item || {};

        var title = item.Title || '';
        var info = item.info || {};
        var voices = [];
        var i, t;

        if(info.voices && info.voices.length){
            for(i = 0; i < info.voices.length; i++) if(info.voices[i]) voices.push(info.voices[i] + '');
        }

        var isDub = false;
        for(i = 0; i < voices.length; i++) if(/дубляж/i.test(voices[i])) isDub = true;
        if(!isDub && (RE_DUB_TITLE.test(title) || RE_DB.test(title))) isDub = true;

        var textLower = (voices.join(' ') + ' ' + title + (isDub ? ' дубляж' : '')).toLowerCase();

        // language / russian detection
        var hasLangField = !!(item.languages && item.languages.length);
        var langRus = hasLangField && item.languages.indexOf('rus') >= 0;
        var langUkr = hasLangField && item.languages.indexOf('ukr') >= 0;
        var audio = audioStreams(item);
        var ffRus = false;
        var audioTagged = false;

        for(i = 0; i < audio.length; i++){
            var at = audio[i].tags || {};

            if(at.language || at.title) audioTagged = true;
            if(streamIsRus(audio[i])) ffRus = true;
        }

        var titleRus = RE_RUS_SIGNAL.test(title) || RE_RUS_SHORT.test(title) || RE_RU_SIGNAL.test(title);

        var hasRus;
        if(hasLangField && !langRus && !titleRus) hasRus = false;
        else if(audio.length && !ffRus && audioTagged && !titleRus) hasRus = false;
        else hasRus = voices.length > 0 || langRus || ffRus || isDub || titleRus;

        var ukrOnly = langUkr && !langRus;

        var firstAudioTags = audio.length ? (audio[0].tags || {}) : {};
        var firstAudioRus = audio.length ? ((firstAudioTags.language || firstAudioTags.title) ? streamIsRus(audio[0]) : null) : null;

        var ser = parseSeries(title, info);

        return {
            quality: parseQuality(title, info, item),
            voice: isDub ? 'Дубляж' : (voices[0] || ''),
            voices: voices,
            isDub: isDub,
            voiceRank: -1, // filled by pickCandidates (needs the priority list)
            textLower: textLower,
            hasRus: hasRus,
            ukrOnly: ukrOnly,
            firstAudioRus: firstAudioRus,
            isCam: RE_CAM.test(title),
            badAudio: /\bLine\b|\bAD\b|тифлокомментар/i.test(title),
            is3d: /\b3D\b/i.test(title),
            dvOnly: RE_DV.test(title) && !RE_HDR_OK.test(title),
            sizeGb: (parseFloat(item.Size) || 0) / GB,
            seasons: ser.seasons,
            epFrom: ser.epFrom,
            epTo: ser.epTo
        };
    }

    function voiceRankOf(rel, voices){
        for(var i = 0; i < voices.length; i++){
            var name = (voices[i] + '').toLowerCase();
            if(name && rel.textLower.indexOf(name) >= 0) return i;
        }
        return voices.length;
    }

    function coversEpisode(rel, target){
        if(!target) return true;

        var seasons = rel.seasons || [];

        if(seasons.indexOf(target.season) < 0) return false;

        if(seasons.length == 1 && rel.epFrom !== null && rel.epFrom !== undefined){
            return target.episode >= rel.epFrom && target.episode <= rel.epTo;
        }

        return true;
    }

    function seasonEpisodeCount(card, s){
        var list = card && card.seasons;
        if(list){
            for(var i = 0; i < list.length; i++){
                if(list[i].season_number == s && list[i].episode_count > 0) return list[i].episode_count;
            }
        }
        return 10;
    }

    function episodeCount(rel, card, target){
        if(rel.epFrom !== null && rel.epFrom !== undefined) return rel.epTo - rel.epFrom + 1;

        var seasons = rel.seasons && rel.seasons.length ? rel.seasons : (target ? [target.season] : [1]);
        var n = 0;
        for(var i = 0; i < seasons.length; i++) n += seasonEpisodeCount(card, seasons[i]);
        return n || 10;
    }

    function btihOf(item){
        var m = (item.MagnetUri || item.Link || '').match(/btih:([a-z0-9]+)/i);
        return m ? m[1].toLowerCase() : '';
    }

    /* ---------- per-item caches ---------- */

    var RELEASE_CACHE = {};
    var RELEASE_COUNT = 0;
    var PROFILE_CACHE = {};
    var PROFILE_COUNT = 0;

    function profileKey(item){
        if(!item) return '';
        return btihOf(item) || ((item.Link || item.MagnetUri) || '') || (item.Title || '');
    }

    function resetVoiceCache(){
        RELEASE_CACHE = {};
        RELEASE_COUNT = 0;
        PROFILE_CACHE = {};
        PROFILE_COUNT = 0;
    }

    function parseReleaseCached(item){
        var key = profileKey(item);
        if(key && RELEASE_CACHE[key]) return RELEASE_CACHE[key];

        var rel = parseRelease(item);

        if(key){
            if(!RELEASE_CACHE[key] && ++RELEASE_COUNT > 600){
                RELEASE_CACHE = {};
                RELEASE_COUNT = 1;
            }
            RELEASE_CACHE[key] = rel;
        }

        return rel;
    }

    function pickCandidates(results, card, opts){
        opts = opts || {};

        resetVoiceCache();

        var voices = opts.voices || [];
        var maxSize = opts.maxSizeGb || 25;
        var maxSize4k = Math.max(maxSize * 2.4, 60);
        var isSerial = !!opts.isSerial;
        var preferred = parseInt(opts.preferQuality, 10) || (opts.prefer4k ? 2160 : 1080);
        var target = isSerial ? (opts.target || null) : null;
        var remembered = (opts.rememberedVoice || '').toLowerCase();
        var seen = {};
        var list = [];
        var i;

        results = results || [];

        for(i = 0; i < results.length; i++){
            var item = results[i];
            if(!item || !(item.MagnetUri || item.Link)) continue;

            var seeders = parseInt(item.Seeders, 10) || 0;
            if(seeders < 1) continue;

            var key = btihOf(item) || item.Link || item.Title;
            if(seen[key]) continue;

            var rel = parseReleaseCached(item);

            if(!rel.hasRus || rel.ukrOnly || rel.isCam || rel.is3d || rel.badAudio) continue;
            if(!sameTitle(item, card)) continue;
            if(rel.quality < 480) continue;

            var lim = preferred >= 2160 && rel.quality >= 2160 ? maxSize4k : maxSize;

            if(isSerial){
                if(!rel.seasons.length && card && card.number_of_seasons == 1 && target && target.season == 1) rel.seasons = [1];
                if(target && !coversEpisode(rel, target)) continue;
                if(rel.sizeGb / episodeCount(rel, card, target) > lim / 4) continue;
            }
            else{
                if(rel.sizeGb > lim || rel.sizeGb < 1) continue;
            }

            seen[key] = true;

            rel.item = item;
            rel.title = item.Title || '';
            rel.seeders = seeders;
            rel.btih = btihOf(item);
            var prof = voiceProfile(item);

            rel.voiceRank = voiceRankOf(rel, voices);
            rel.vtier = prof.tier == 'rec' ? 0 : 1;
            if(!isDubLabel(prof.label)) rel.dubRank = 1;
            else rel.dubRank = prof.dubRank;
            list.push(rel);
        }

        function tier(s){ return s >= 20 ? 0 : (s >= 5 ? 1 : 2); }

        var isLast = false;
        if(target && card && card.seasons){
            for(var si = 0; si < card.seasons.length; si++){
                if(card.seasons[si].season_number == target.season && card.seasons[si].episode_count > 0){
                    isLast = target.episode >= card.seasons[si].episode_count;
                }
            }
        }

        function keys(r){
            var cover = (target && !isLast && !coversEpisode(r, {season: target.season, episode: target.episode + 1})) ? 1 : 0;
            var mem = (isSerial && remembered && r.textLower.indexOf(remembered) >= 0) ? 0 : 1;
            var qk = qualityRankKey(r.quality, preferred);

            // 4K preference: coarse seed split (alive / weak) so a 4K release with fewer seeds is not buried
            if(preferred >= 2160){
                return [r.seeders >= 5 ? 0 : 1, r.vtier, r.dubRank, cover, qk[0], qk[1], mem, r.firstAudioRus === false ? 1 : 0, r.dvOnly ? 1 : 0, r.voiceRank, -r.seeders];
            }

            return [
                tier(r.seeders),
                r.vtier,
                r.dubRank,
                cover,
                qk[0],
                qk[1],
                mem,
                r.firstAudioRus === false ? 1 : 0,
                r.dvOnly ? 1 : 0,
                r.voiceRank,
                -r.seeders
            ];
        }

        for(i = 0; i < list.length; i++) list[i]._k = keys(list[i]);

        list.sort(function(a, b){
            for(var k = 0; k < a._k.length; k++){
                if(a._k[k] != b._k[k]) return a._k[k] - b._k[k];
            }
            return 0;
        });

        return list;
    }

    // one scan for both "next episode" and the season list
    // viewFn(s, e) -> percent
    function buildSeriesState(card, viewFn){
        var src = (card && card.seasons) || [];
        var raw = [];
        var i, e;

        for(i = 0; i < src.length; i++){
            if(src[i].season_number > 0 && src[i].episode_count > 0){
                raw.push({s: src[i].season_number, n: src[i].episode_count});
            }
        }

        raw.sort(function(a, b){ return a.s - b.s; });

        var scan = raw.length ? raw : [{s: 1, n: 30, defaults: true}];
        var lim = airedLimit(card);
        var last = null;
        var lastPercent = 0;
        var seasons = [];

        for(i = 0; i < scan.length; i++){
            var s = scan[i].s;
            var n = scan[i].n;
            var count = n;
            var listed = !scan[i].defaults;
            var all = true;

            if(lim && listed){
                if(s > lim.season_number) listed = false;
                else if(s == lim.season_number && lim.episode_number < count) count = lim.episode_number;
            }

            for(e = 1; e <= n; e++){
                var p = viewFn(s, e) || 0;

                if(p > 0){ last = {s: s, e: e, n: n, idx: i}; lastPercent = p; }
                if(listed && e <= count && p < 90) all = false;
            }

            if(listed) seasons.push({season: s, count: count, watched: all, current: false});
        }

        var next;

        if(!last) next = {season: scan[0].s, episode: 1, watched: false};
        else{
            next = {season: last.s, episode: last.e, watched: true};

            if(lastPercent >= 90){
                var ns = null, ne = null;

                if(last.e < last.n){ ns = last.s; ne = last.e + 1; }
                else if(last.idx + 1 < scan.length){ ns = scan[last.idx + 1].s; ne = 1; }

                if(ns !== null){
                    var lim2 = card && card.last_episode_to_air;
                    var blocked = lim2 && lim2.season_number && lim2.episode_number &&
                        (ns > lim2.season_number || (ns == lim2.season_number && ne > lim2.episode_number));

                    if(!blocked) next = {season: ns, episode: ne, watched: true};
                }
            }
        }

        for(i = 0; i < seasons.length; i++){
            seasons[i].current = next.watched && next.season == seasons[i].season;
        }

        return {next: next, seasons: seasons};
    }

    // viewFn(s, e) -> percent
    function nextEpisode(card, viewFn){
        return buildSeriesState(card, viewFn).next;
    }

    var SERIES_CACHE = {};
    var SERIES_COUNT = 0;
    var SERIES_TTL = 30000;
    var SERIES_MAX = 120;

    function seriesCacheClear(){
        SERIES_CACHE = {};
        SERIES_COUNT = 0;
    }

    function seriesCacheDel(card){
        var key = cardKey(card);

        if(key && SERIES_CACHE[key]){
            delete SERIES_CACHE[key];
            SERIES_COUNT--;
        }
    }

    function seriesStateCached(card){
        var key = cardKey(card);

        if(!key) return buildSeriesState(card, viewFnFor(card));

        var hit = SERIES_CACHE[key];

        if(hit && (now() - hit.time) < SERIES_TTL) return hit;

        var state = buildSeriesState(card, viewFnFor(card));
        state.time = now();

        if(!SERIES_CACHE[key] && ++SERIES_COUNT > SERIES_MAX){
            seriesCacheClear();
            SERIES_COUNT = 1;
        }

        SERIES_CACHE[key] = state;

        return state;
    }

    function fileExt(path){
        var p = (path + '').split('.');
        return p.length > 1 ? p.pop().toLowerCase() : '';
    }

    function torserverApi(){
        return window.Lampa && window.Lampa.Torserver;
    }

    // fallback for names like «4.sezon» / «10.serya» that Lampa's parser misses
    function fileEpisode(path){
        var out = {season: null, episode: null};
        var name = (path + '').split(/[\\/]/).pop();
        var m = (path + '').match(/(?:^|[^0-9])(\d{1,2})[ ._\-]*(?:sezon|season|сезон)/i);

        if(m) out.season = parseInt(m[1], 10);

        m = name.match(/(?:^|[^0-9])(\d{1,3})[ ._\-]*(?:seriya|serya|seria|серия|серии)/i);
        if(m) out.episode = parseInt(m[1], 10);

        // leading number: "10. Женский доктор.avi"
        if(!out.episode){
            m = name.match(/^(\d{1,3})\.\s*/);
            if(m) out.episode = parseInt(m[1], 10);
        }

        // bare trailing number: "4.sezon/10.avi" or "Show.10.avi"
        if(!out.episode){
            m = name.match(/(?:^|[ ._\-])(\d{1,3})\.(?:mkv|avi|mp4|m4v|mov|ts|m2ts|wmv)$/i);
            if(m) out.episode = parseInt(m[1], 10);
        }

        return out;
    }

    // video files with parsed season/episode: [{file, season, episode}]
    function listEpisodes(files, card){
        var vids = [];
        var i;

        for(i = 0; i < files.length; i++){
            if(FORMATS.indexOf(fileExt(files[i].path)) >= 0) vids.push(files[i]);
        }

        var T = torserverApi();
        if(T && T.clearFileName) T.clearFileName(vids);

        var out = [];
        for(i = 0; i < vids.length; i++){
            var f = vids[i];
            var info = {season: null, episode: null};

            if(T && T.parse){
                info = T.parse({movie: card, files: vids, filename: f.path_human || f.path, path: f.path}) || info;
            }

            var own = fileEpisode(f.path || f.path_human);

            if(own.episode){
                info.season = own.season;
                info.episode = own.episode;
            }
            else if(own.season){
                info.season = own.season;
            }

            out.push({file: f, season: info.season, episode: info.episode});
        }

        return out;
    }

    function otherSeasonPresent(eps, season){
        for(var i = 0; i < eps.length; i++){
            if(eps[i].season && eps[i].season != season) return true;
        }
        return false;
    }

    // eps of target season sorted by episode (for the playlist)
    function seasonEpisodes(files, card, target){
        var eps = listEpisodes(files, card);
        var out = [];

        for(var i = 0; i < eps.length; i++){
            if(eps[i].episode && (eps[i].season == target.season || (!eps[i].season && !otherSeasonPresent(eps, target.season)))) out.push(eps[i]);
        }

        out.sort(function(a, b){ return a.episode - b.episode; });
        return out;
    }

    function pickFile(files, card, target){
        var eps, i;

        if(!target){
            var best = null;
            eps = listEpisodes(files, card);
            for(i = 0; i < eps.length; i++){
                if(!best || (eps[i].file.length || 0) > (best.length || 0)) best = eps[i].file;
            }
            return best;
        }

        eps = seasonEpisodes(files, card, target);
        for(i = 0; i < eps.length; i++){
            if(eps[i].episode == target.episode) return eps[i].file;
        }

        return null;
    }

    /* ---------- main voice label (what the player plays first) ---------- */

    var RE_VTYPE = /^[\s\[\(|]*(?:Russian\s+)?(Dub|Дубляж|ДБ|MVO|ПМ|DVO|AVO|VO|АП)(?![A-Za-zА-Яа-яЁё])/i;
    var RE_STUDIO_BAD = /kbps|\bch\b|^AC-?\d|^DTS|^\d|Original|Licen|Лиценз|Ліценз/i;

    function typeWord(code){
        var c = code.toLowerCase();
        if(c == 'dub' || c == 'дубляж' || c == 'дб') return 'Дубляж';
        if(c == 'mvo' || c == 'пм') return 'Многоголосый';
        if(c == 'dvo') return 'Двухголосый';
        return 'Одноголосый';
    }

    function trimStr(s){ return (s + '').replace(/^\s+|\s+$/g, ''); }

    function labelFromTrackTitle(t){
        var m = RE_VTYPE.exec(t || '');
        if(!m) return '';

        var label = typeWord(m[1]);
        var rest = t.slice(m[0].length).replace(/^\s*[|,:-]\s*(?:неофициальн\S*|unofficial)(?=\s*[|,:-])/i, '');
        var sm = rest.match(/^\s*(?:[-–—,:|]|\[|\()\s*([^\/,\]\[()|]+)/);

        if(sm){
            var studio = trimStr(sm[1]);
            if(studio && !RE_STUDIO_BAD.test(studio)) label += ' (' + studio + ')';
        }

        return label;
    }

    var RE_STUDIO_TITLE = /(LostFilm|HDRezka|NewStudio|Jaskier|TVShows|Кубик в Кубе|Red Head Sound|Сербин|Пифагор)/i;

    var RE_DUB_UNOFF = /red ?head|\bRHS\b|ред ?хед|rezka|резка|левитаци|levitation|dragon ?money|jaskier|tv ?shows|lost ?film|кубик|new ?studio|alex ?film|viruse/i;
    var RE_UNOFF_WORD = /неофициальн|unofficial|\bfan\b/i;
    var RE_DUB_OFF = /moviedalen|movie dalen|пифагор|pifagor|невафильм|neva ?film|sdi media|мосфильм|itunes|кинопоиск|kinopoisk|blu-?ray cee|лиценз|licen|central partnership|централ партнершип|\bivi\b|\bokko\b|амедиа|amedia/i;

    function firstTrackTitle(item){
        var audio = audioStreams(item);
        return audio.length && audio[0].tags ? (audio[0].tags.title || '') : '';
    }

    // label before the official/unofficial split: «Дубляж (studio)» etc.
    function computeBaseVoiceLabel(item, rel){
        var audio = audioStreams(item);

        if(audio.length){
            var tags = audio[0].tags || {};
            var l = labelFromTrackTitle(tags.title || '');
            if(l) return l;

            // track without a type word but with a known studio: «MovieDalen» -> «Дубляж (MovieDalen)»
            var tt = trimStr(tags.title || '');
            if(tt && (RE_DUB_UNOFF.test(tt) || RE_DUB_OFF.test(tt)) && rel.isDub){
                var st = trimStr(tt.split(/[\/,|(\[]/)[0]);
                return st ? 'Дубляж (' + st + ')' : 'Дубляж';
            }
        }

        if(rel.isDub){
            var dm = ((item && item.Title) || '').match(/(?:Dub|Дубляж)\s*\(([^)]+)\)/i);
            if(dm){
                var x = trimStr(dm[1].split(',')[0]);
                if(x) return 'Дубляж (' + x + ')';
            }
            return 'Дубляж';
        }

        for(var i = 0; i < rel.voices.length; i++){
            if(!/дубляж/i.test(rel.voices[i])) return rel.voices[i];
        }

        var tm = ((item && item.Title) || '').match(RE_STUDIO_TITLE);
        if(tm) return tm[1];

        return 'Русская озвучка';
    }

    function isDubLabel(label){
        return label.indexOf('Дубляж') === 0 || label.indexOf('Официальный дубляж') === 0;
    }

    // 'official' | 'plain' | 'unofficial' (meaningful for dub labels only)
    function computeDubKind(item, base){
        var sm = base.match(/\(([^)]*)\)\s*$/);
        var studio = sm ? sm[1] : '';
        var track = firstTrackTitle(item);

        if(RE_DUB_UNOFF.test(studio) || RE_DUB_UNOFF.test(track) || RE_UNOFF_WORD.test(track)) return 'unofficial';
        if(RE_DUB_OFF.test(studio) || RE_DUB_OFF.test(track)) return 'official';

        // no studio on the track: the first studio named by the release decides
        var vs = (item && item.info && item.info.voices) || [];
        for(var i = 0; i < vs.length; i++){
            if(/дубляж/i.test(vs[i])) continue;
            if(RE_DUB_OFF.test(vs[i])) return 'official';
            if(RE_DUB_UNOFF.test(vs[i])) return 'unofficial';
            break;
        }
        return 'plain';
    }

    // studio named by the release (info.voices) when the track gives none
    function releaseDubStudio(item){
        var vs = (item && item.info && item.info.voices) || [];
        for(var i = 0; i < vs.length; i++){
            if(/дубляж/i.test(vs[i])) continue;
            if(RE_DUB_OFF.test(vs[i]) || RE_DUB_UNOFF.test(vs[i])) return vs[i];
            break;
        }
        return '';
    }

    function computeMainVoiceLabel(item, base, kind){
        if(base == 'Дубляж' && releaseDubStudio(item)) base = 'Дубляж (' + releaseDubStudio(item) + ')';

        if(base.indexOf('Дубляж') === 0 && kind == 'official') return 'Официальный дубляж' + base.slice('Дубляж'.length);

        return base;
    }

    function qualityLabel(q){
        if(!(q > 0)) return 'SD';
        if(q >= 2160) return '4K';
        if(q >= 1080) return 'Full HD';
        if(q >= 720) return '720p';
        if(q >= 480) return '480p';
        return q + 'p';
    }

    // preference order: exact, then higher (nearest first), then lower (nearest first)
    function qualityRankKey(q, preferred){
        if(!(q > 0)) return [3, 0];
        if(q === preferred) return [0, 0];
        if(q > preferred) return [1, q - preferred];
        return [2, preferred - q];
    }

    // known studios (lowercase, ё->е); dub of any studio is recommended too
    var REC_RES = [
        /lost ?film|лост ?фильм/, /rezka|резка/, /tv ?shows|тв ?шоус/, /кубик|kubik/, /new ?studio|нью ?студио/,
        /jaskier|яскер/, /red ?head|ред ?хед/, /кравец|kravec|kravets/, /рен ?тв|ren ?tv/, /первый канал/,
        cyr('НТВ|СТС|ТНТ'), /кинопоиск|kinopoisk/, /amedia|амедиа/, /alex ?film|алекс ?фильм/, /nova ?film|нова ?фильм/,
        /pazl|пазл/, /гаврилов|gavrilov/, /сербин|serbin/, /живов|zhivov/, /михалев|mikhalev|mihalev/,
        /володарск|volodarsk/, /пучков|гоблин|goblin/, /нева ?фильм|neva ?film/, /пифагор|pifagor|pythagor/,
        /sdi media/, /мосфильм|mosfilm/, /itunes/
    ];

    // 'rec' (official dub or a known studio) | 'other'
    function computeVoiceTier(item, label, rel){
        if(isDubLabel(label)) return 'rec';

        var text = label;

        if(label == 'Русская озвучка' || label == 'Многоголосый' || label == 'Двухголосый' || label == 'Одноголосый'){
            var audio = audioStreams(item);
            text += ' ' + ((item && item.Title) || '') + ' ' + rel.voices.join(' ') + ' ' + (audio.length && audio[0].tags ? audio[0].tags.title || '' : '');
        }

        text = text.toLowerCase().replace(/ё/g, 'е');

        for(var i = 0; i < REC_RES.length; i++) if(REC_RES[i].test(text)) return 'rec';

        return 'other';
    }

    // all label/tier work for one release, computed once and cached by btih/link
    function voiceProfile(item){
        var key = profileKey(item);

        if(key && PROFILE_CACHE[key]) return PROFILE_CACHE[key];

        var rel = parseReleaseCached(item);
        var base = computeBaseVoiceLabel(item, rel);
        var kind = computeDubKind(item, base);
        var label = computeMainVoiceLabel(item, base, kind);
        var prof = {
            rel: rel,
            base: base,
            kind: kind,
            label: label,
            tier: computeVoiceTier(item, label, rel),
            dubRank: {official: 0, plain: 1, unofficial: 2}[kind]
        };

        if(key){
            if(!PROFILE_CACHE[key] && ++PROFILE_COUNT > 600){
                PROFILE_CACHE = {};
                PROFILE_COUNT = 1;
            }
            PROFILE_CACHE[key] = prof;
        }

        return prof;
    }

    function baseVoiceLabel(item){ return voiceProfile(item).base; }
    function dubKind(item){ return voiceProfile(item).kind; }
    function mainVoiceLabel(item){ return voiceProfile(item).label; }
    function voiceTier(item){ return voiceProfile(item).tier; }
    function dubKindRank(item){ return voiceProfile(item).dubRank; }

    // menu lines in two tiers: recommended (max 6) then others (max 3, 8 total).
    // dub = one line per quality, other voices = one line per label; remembered release first in its tier;
    // generic «Русская озвучка» only when nothing else exists
    function menuItems(ranked, rememberedBtih, fullDub){
        var seen = {};
        var memIdx = -1;
        var i;

        if(rememberedBtih){
            for(i = 0; i < ranked.length; i++){
                if(ranked[i].btih && ranked[i].btih == rememberedBtih){ memIdx = i; break; }
            }
        }

        var g = {
            rec: {dubs: [], others: [], generic: []},
            other: {dubs: [], others: [], generic: []}
        };
        var real = memIdx >= 0;

        for(i = 0; i < ranked.length; i++){
            var label = mainVoiceLabel(ranked[i].item);
            var isDub = isDubLabel(label);
            var key = isDub && !fullDub ? 'dub|' + qualityLabel(ranked[i].quality) : label;

            if(i == memIdx){ seen[key] = true; continue; }
            if(seen[key]) continue;
            seen[key] = true;

            var bucket = g[voiceTier(ranked[i].item)];

            if(isDub) bucket.dubs.push(i);
            else if(label == 'Русская озвучка') bucket.generic.push(i);
            else bucket.others.push(i);

            if(label != 'Русская озвучка') real = true;
        }

        function order(tier){
            var o = [];
            var d = g[tier].dubs.map(function(x, n){ return {i: x, n: n}; });
            d.sort(function(a, b){
                var da = dubKindRank(ranked[a.i].item), db = dubKindRank(ranked[b.i].item);
                return da != db ? da - db : a.n - b.n;
            });
            d = d.map(function(x){ return x.i; });
            if(memIdx >= 0 && voiceTier(ranked[memIdx].item) == tier) o.push(memIdx);
            return o.concat(d, g[tier].others, real ? [] : g[tier].generic);
        }

        var rec = order('rec').slice(0, 6);
        var oth = order('other').slice(0, Math.min(3, 8 - rec.length));
        var items = [];

        function add(idx, tier){
            var r = ranked[idx];
            var isMem = idx == memIdx;

            items.push({
                title: mainVoiceLabel(r.item) + ' · ' + qualityLabel(r.quality),
                subtitle: (Math.round(r.sizeGb * 10) / 10 + '').replace('.', ',') + ' ГБ' + (r.seeders >= 50 ? ' · быстро загрузится' : '') + (isMem ? ' · смотрели в прошлый раз' : ''),
                index: idx,
                tier: tier,
                focus: isMem
            });
        }

        for(i = 0; i < rec.length; i++) add(rec[i], 'rec');
        for(i = 0; i < oth.length; i++) add(oth[i], 'other');

        return items;
    }

    function qualityBucket(q){
        if(q >= 2160) return 2160;
        if(q >= 1080) return 1080;
        if(q >= 720) return 720;
        if(q >= 480) return 480;
        return q > 0 ? Math.round(q / 120) * 120 : 0;
    }

    // quality steps for the two-step menu, ordered by the preferred quality
    // -> [{quality, label, voices (distinct voice lines), indices (into ranked), items}]
    function qualityGroups(ranked, rememberedBtih, preferred){
        preferred = parseInt(preferred, 10) || 1080;

        var by = {};
        var i, q, k;

        for(i = 0; i < ranked.length; i++){
            q = qualityBucket(ranked[i].quality);
            if(!by[q]) by[q] = {quality: q, label: qualityLabel(q), voices: 0, indices: []};
            by[q].indices.push(i);
        }

        var out = [];

        for(q in by){
            if(!by.hasOwnProperty(q)) continue;

            var g = by[q];
            var sub = [];

            for(k = 0; k < g.indices.length; k++) sub.push(ranked[g.indices[k]]);

            g.items = menuItems(sub, rememberedBtih, true); // reuse on step 2
            g.voices = g.items.length;
            out.push(g);
        }

        out.sort(function(a, b){
            var ka = qualityRankKey(a.quality, preferred);
            var kb = qualityRankKey(b.quality, preferred);

            if(ka[0] != kb[0]) return ka[0] - kb[0];
            if(ka[1] != kb[1]) return ka[1] - kb[1];

            return b.quality - a.quality;
        });

        return out;
    }

    /* ---------- season / episode lists ---------- */

    function airedLimit(card){
        var lim = card && card.last_episode_to_air;
        return lim && lim.season_number && lim.episode_number ? lim : null;
    }

    // [{season, count, watched, current}]
    function seasonList(card, viewFn){
        return buildSeriesState(card, viewFn).seasons;
    }

    // counts don't depend on watch progress, so no viewFn is needed here
    function seasonCounts(card){
        var src = (card && card.seasons) || [];
        var lim = airedLimit(card);
        var out = [];

        for(var i = 0; i < src.length; i++){
            var s = src[i].season_number;
            var n = src[i].episode_count;

            if(!(s > 0) || !(n > 0)) continue;
            if(lim){
                if(s > lim.season_number) continue;
                if(s == lim.season_number && lim.episode_number < n) n = lim.episode_number;
            }

            out.push({season: s, count: n});
        }

        return out;
    }

    // [{episode, percent, status: 'watched'|'started'|''}]
    function episodeList(card, season, viewFn){
        var list = seasonCounts(card);
        var n = 0;
        var out = [];

        for(var i = 0; i < list.length; i++) if(list[i].season == season) n = list[i].count;

        for(var e = 1; e <= n; e++){
            var p = viewFn(season, e) || 0;
            out.push({episode: e, percent: p, status: p >= 90 ? 'watched' : (p > 0 ? 'started' : '')});
        }

        return out;
    }

    /* ---------- countdown ---------- */

    // st: {raw: seconds, prev: shown number or null, fresh: new phase/candidate}
    // never below 3 (UI shows «Ещё чуть-чуть…» there), never jumps up by more than 5 unless fresh
    function etaSeconds(st){
        var v = Math.round(st.raw);

        if(!(v > 0)) v = 0;
        if(v > 300) v = 300;
        if(!st.fresh && st.prev !== null && st.prev !== undefined && v > st.prev) v = st.prev;

        return v < 3 ? 3 : v;
    }

    window.OneButton = {
        pickCandidates: pickCandidates,
        parseRelease: parseRelease,
        nextEpisode: nextEpisode,
        coversEpisode: coversEpisode,
        pickFile: pickFile,
        seasonEpisodes: seasonEpisodes,
        mainVoiceLabel: mainVoiceLabel,
        dubKind: dubKind,
        menuItems: menuItems,
        seasonList: seasonList,
        episodeList: episodeList,
        etaSeconds: etaSeconds,
        qualityGroups: qualityGroups,
        voiceTier: voiceTier,
        sameTitle: sameTitle,
        titleVerdict: titleVerdict,
        launchParse: launchParse,
        launchScore: launchScore,
        launchCardYear: launchCardYear,
        fileEpisode: fileEpisode
    };

    /* ======================================================================
       LAMPA PART
       ====================================================================== */

    var flow = null; // active flow (only one at a time)

    function L(){ return window.Lampa; }

    function isSerialCard(card){ return !!(card && card.original_name); }

    function cardKey(card){ return (card.original_name ? 'tv_' : 'movie_') + card.id; }

    function now(){ return new Date().getTime(); }

    function parseVoices(str){
        var parts = (str || '').split(',');
        var out = [];
        for(var i = 0; i < parts.length; i++){
            var v = parts[i].replace(/^\s+|\s+$/g, '');
            if(v) out.push(v);
        }
        return out;
    }

    // selected preference; the old 4K toggle migrates to 2160
    function preferredQuality(S){
        var v = parseInt(S.get('onebtn_quality', ''), 10);

        if(v > 0) return v;

        if(S.get('onebtn_4k', false)){
            try{ S.set('onebtn_quality', '2160'); }catch(e){}
            return 2160;
        }

        return 1080;
    }

    function getOpts(card, target, rememberedVoice){
        var S = L().Storage;
        return {
            isSerial: isSerialCard(card),
            target: target,
            voices: parseVoices(S.get('onebtn_voices', DEFAULT_VOICES) || DEFAULT_VOICES),
            maxSizeGb: parseFloat(S.field('onebtn_maxsize')) || 25,
            preferQuality: preferredQuality(S),
            rememberedVoice: rememberedVoice || ''
        };
    }

    /* ---------- memory ---------- */

    function memGetAll(){
        var m = L().Storage.get('onebtn_memory', '{}');
        return m && typeof m == 'object' ? m : {};
    }

    function memGet(card){ return memGetAll()[cardKey(card)] || null; }

    function memSet(card, rel){
        var all = memGetAll();

        all[cardKey(card)] = {
            link: rel.item.MagnetUri || rel.item.Link,
            title: rel.title,
            voice: rel.voice,
            quality: rel.quality,
            sizeGb: rel.sizeGb,
            btih: rel.btih,
            seasons: rel.seasons,
            epFrom: rel.epFrom,
            epTo: rel.epTo,
            time: now()
        };

        var keys = [];
        for(var k in all) if(all.hasOwnProperty(k)) keys.push(k);

        if(keys.length > 200){
            keys.sort(function(a, b){ return (all[b].time || 0) - (all[a].time || 0); });
            for(var i = 200; i < keys.length; i++) delete all[keys[i]];
        }

        L().Storage.set('onebtn_memory', all);
    }

    function memDel(card){
        var all = memGetAll();
        delete all[cardKey(card)];
        L().Storage.set('onebtn_memory', all);
    }

    /* ---------- overlay ---------- */

    var ETA_BOX = null;

    function overlayEnsure(){
        var el = $('.onebtn-overlay');
        if(el.length){
            ETA_BOX = el.find('.onebtn-overlay__eta');
            return el;
        }

        el = $('<div class="onebtn-overlay"><div class="onebtn-overlay__body">' +
            '<div class="onebtn-overlay__spin"></div>' +
            '<div class="onebtn-overlay__text"></div>' +
            '<div class="onebtn-overlay__eta"></div>' +
            '<div class="onebtn-overlay__hint"></div>' +
            '<div class="selector onebtn-overlay__sel"></div>' +
            '</div></div>');

        $('body').append(el);

        ETA_BOX = el.find('.onebtn-overlay__eta');

        L().Controller.add('onebtn_wait', {
            toggle: function(){
                L().Controller.collectionSet(el);
                L().Controller.collectionFocus(el.find('.onebtn-overlay__sel')[0], el);
            },
            enter: function(){
                if(!flow) return releaseRemote();
                if(flow.errorShown) cancel();
            },
            back: function(){
                if(!flow) return releaseRemote();
                cancel();
            }
        });

        return el;
    }

    function overlayShow(text, hint, isError){
        var el = overlayEnsure();

        el.show();
        el.toggleClass('onebtn-overlay--error', !!isError);
        el.find('.onebtn-overlay__text').text(text);
        if(isError) el.find('.onebtn-overlay__eta').hide();
        el.find('.onebtn-overlay__hint').text(hint || 'Кнопка «Назад» — отменить');

        if(L().Controller.enabled().name != 'onebtn_wait') L().Controller.toggle('onebtn_wait');
    }

    function overlayRemove(){
        ETA_BOX = null;
        $('.onebtn-overlay').remove();
    }

    // give the remote back to Lampa if it is still held by the (removed) wait overlay
    function releaseRemote(){
        overlayRemove();
        try{
            if(L().Controller.enabled().name == 'onebtn_wait') L().Controller.toggle('content');
        }catch(e){}
    }

    function renderEta(F){
        var box = ETA_BOX && ETA_BOX.length ? ETA_BOX : $('.onebtn-overlay__eta');
        if(!box.length) return;

        if(F.eta === null || F.errorShown){
            box.hide();
            return;
        }

        if(F.eta <= 3) box.text('Ещё чуть-чуть…');
        else box.html('Осталось примерно <b></b> сек').find('b').text(F.eta);

        box.show();
    }

    // new phase / candidate: raw seconds, shown as is
    // the only countdown of a button press: search timeout + 25 s (series + 35 s)
    function etaStart(card){
        return (parseInt(L().Storage.field('parse_timeout'), 10) || 15) + (isSerialCard(card) ? 35 : 25);
    }

    // after the user picked a release: loading only
    function etaLoadStart(card){
        return isSerialCard(card) ? 35 : 25;
    }

    function setEta(F, raw){
        F.eta = etaSeconds({raw: raw, prev: null, fresh: true});
        renderEta(F);
    }

    // re-estimate inside a phase (can only go down)
    function updateEta(F, raw){
        if(F.eta === null) return setEta(F, raw);
        F.eta = etaSeconds({raw: raw, prev: F.eta, fresh: false});
        renderEta(F);
    }

    function clearEta(F){
        F.eta = null;
        renderEta(F);
    }

    function showError(text){
        if(!flow) return;
        flow.errorShown = true;
        flow.eta = null;
        overlayShow(text, 'Нажмите ОК или «Назад», чтобы закрыть', true);
    }

    /* ---------- flow plumbing ---------- */

    function removeTorrent(base, hash){
        if(!hash) return;
        var n = new (L().Reguest)();
        n.timeout(8000);
        n.silent(base + '/torrents', function(){}, function(){}, JSON.stringify({action: 'rem', hash: hash}), {dataType: 'text'});
    }

    function stopAll(F){
        F.cancelled = true;

        if(F.tick) clearInterval(F.tick);
        F.tick = null;

        var timers = F.timers;
        F.timers = [];
        for(var i = 0; i < timers.length; i++) clearTimeout(timers[i]);

        var nets = F.nets;
        F.nets = [];
        for(var j = 0; j < nets.length; j++){
            try{ nets[j].clear(); }catch(e){}
        }

        try{ if(L().Parser && L().Parser.clear) L().Parser.clear(); }catch(e2){}
    }

    // user cancel / close of error screen
    function cancel(){
        var F = flow;
        if(!F) return;

        flow = null;
        stopAll(F);

        if(F.hash) removeTorrent(F.base, F.hash);

        overlayRemove();
        L().Controller.toggle('content');
    }

    // successful start: just drop the overlay, player takes over
    function finish(){
        var F = flow;
        if(!F) return;

        flow = null;
        stopAll(F);
        overlayRemove();
    }

    function later(F, fn, ms){
        var id = setTimeout(function(){
            var at = F.timers.indexOf(id);
            if(at >= 0) F.timers.splice(at, 1);
            if(!F.cancelled) fn();
        }, ms);

        F.timers.push(id);
    }

    function request(F, url, body, ok, fail, timeoutMs, params){
        var n = new (L().Reguest)();
        F.nets.push(n);
        n.timeout(timeoutMs || 10000);

        function done(){
            var at = F.nets.indexOf(n);
            if(at >= 0) F.nets.splice(at, 1);
        }

        n.silent(url, function(d){
            done();
            if(!F.cancelled) ok(d);
        }, function(e){
            done();
            if(!F.cancelled && fail) fail(e);
        }, body ? JSON.stringify(body) : undefined, params);
    }

    /* ---------- trying one candidate ---------- */

    function timelineFor(card, season, episode){
        var T = L().Timeline;
        var U = L().Utils;

        if(season === undefined || season === null){
            return T.view(U.hash(card.original_title), T.link(card));
        }

        return T.view(U.hash([season, season > 10 ? ':' : '', episode, card.original_name || card.original_title].join('')), T.link(card, season, episode));
    }

    function buildElement(F, cand, hash, file, season, episode){
        var card = F.card;
        var el = {
            url: L().Torserver.stream(file.path, hash, file.id),
            title: episode ? episode + ' серия' : (card.title || card.name),
            card: card,
            torrent_hash: hash,
            ffprobe: cand.item.ffprobe || false,
            timeline: episode ? timelineFor(card, season, episode) : timelineFor(card),
            subtitles: false
        };

        if(episode){
            el.season = season;
            el.episode = episode;
        }

        return el;
    }

    function startPlayback(F, cand, hash, files, file){
        var card = F.card;
        var list = [];
        var el = null;
        var i;

        if(F.target){
            var eps = seasonEpisodes(files, card, F.target);
            for(i = 0; i < eps.length; i++){
                var e = buildElement(F, cand, hash, eps[i].file, F.target.season, eps[i].episode);
                list.push(e);
                if(eps[i].file === file) el = e;
            }
        }

        if(!el){
            el = buildElement(F, cand, hash, file, F.target ? F.target.season : null, F.target ? F.target.episode : null);
            list = [el];
        }

        memSet(card, cand);

        if(card.id) L().Favorite.add('history', card, 100);

        F.hash = null; // torrent must stay alive now

        finish();

        // hand the remote back to Lampa before starting playback:
        // the built-in player takes it over itself, but an external Android player
        // (Just Player, VLC...) never calls Player.callback, so without this the
        // remote stays on the removed overlay and Lampa ignores every key
        releaseRemote();

        L().Player.play(el);
        L().Player.playlist(list);
        L().Player.callback(function(){
            L().Controller.toggle('content');
        });
    }

    // cb(true) when playback started, cb(false) when the candidate failed
    function tryCandidate(F, cand, cb){
        var base = F.base;
        var t0 = now();
        var hash = null;
        var done = false;
        var item = cand.item;
        var loadT0 = null;
        var loadB0 = 0;

        if(F.tries > 0) overlayShow('Загружаю, ещё немного…');

        F.tries++;

        function fail(){
            if(done || F.cancelled) return;
            done = true;

            if(hash){
                removeTorrent(base, hash);
                if(F.hash == hash) F.hash = null;
            }

            cb(false);
        }

        function elapsed(){ return now() - t0; }

        function waitStream(files, file){
            var parts = (file.path + '').split('\\').pop().split('/');
            var u = base + '/stream/' + encodeURIComponent(parts[parts.length - 1]) + '?link=' + hash + '&index=' + file.id;

            overlayShow('Загружаю, ещё немного…');

            request(F, u + '&preload', null, function(){}, function(){}, 2000);

            function poll(){
                if(done) return;
                if(elapsed() > 75000) return fail();

                request(F, u + '&stat', null, function(st){
                    st = st || {};
                    var got = st.preloaded_bytes || 0;
                    var need = st.preload_size || 0;
                    var target = need > 0 ? Math.min(40 * 1024 * 1024, need * 0.95) : 40 * 1024 * 1024;

                    // speed = average since the loading phase started; first estimate only after 3 s
                    if(loadT0 === null){ loadT0 = now(); loadB0 = got; }

                    var secs = (now() - loadT0) / 1000;

                    if(secs >= 3){
                        var speed = (got - loadB0) / secs;
                        if(!(speed > 0)) speed = 20;

                        var est = (target - got) / speed + 3;
                        updateEta(F, est);
                    }

                    if(got >= 40 * 1024 * 1024 || (need > 0 && got >= need * 0.95)){
                        if(done) return;
                        done = true;
                        startPlayback(F, cand, hash, files, file);
                        cb(true);
                        return;
                    }

                    if(got === 0 && elapsed() > 25000) return fail();

                    later(F, poll, 1500);
                }, function(){
                    if(elapsed() > 25000) return fail();
                    later(F, poll, 1500);
                }, 5000);
            }

            later(F, poll, 1500);
        }

        function pollFiles(){
            if(done) return;
            if(elapsed() > 25000) return fail();

            request(F, base + '/torrents', {action: 'get', hash: hash}, function(json){
                var files = json && json.file_stats;

                if(files && files.length){
                    var file = pickFile(files, F.card, F.target);
                    if(!file) return fail();
                    return waitStream(files, file);
                }

                later(F, pollFiles, 2000);
            }, function(){
                later(F, pollFiles, 2000);
            }, 8000);
        }

        request(F, base + '/torrents', {
            action: 'add',
            link: item.MagnetUri || item.Link,
            title: '[LAMPA] ' + cand.title,
            poster: F.card.img || '',
            data: JSON.stringify({lampa: true, movie: L().Utils.clearCard(F.card)}),
            save_to_db: false,
            category: F.target ? 'tv' : 'movie'
        }, function(json){
            if(json && json.hash){
                hash = json.hash;
                F.hash = hash;
                later(F, pollFiles, 500);
            }
            else fail();
        }, fail, 20000);
    }

    // try list sequentially, max 3
    function tryList(F, list, index, cb){
        if(F.cancelled) return;
        if(index >= list.length || index >= 3) return cb(false);

        tryCandidate(F, list[index], function(ok){
            if(ok) return cb(true);
            tryList(F, list, index + 1, cb);
        });
    }

    /* ---------- search & main flow ---------- */

    function searchParams(card){
        // У TV-карточек TMDB поля называются name/original_name,
        // у фильмов — title/original_title; поддерживаем оба варианта.
        var title = card.title || card.name || '';
        var original = card.original_title || card.original_name || title;
        var year = ((card.first_air_date || card.release_date || '0000') + '').slice(0, 4);
        var combos = {
            'df': original,
            'df_year': original + ' ' + year,
            'df_lg': original + ' ' + title,
            'df_lg_year': original + ' ' + title + ' ' + year,
            'lg': title,
            'lg_year': title + ' ' + year,
            'lg_df': title + ' ' + original,
            'lg_df_year': title + ' ' + original + ' ' + year
        };

        return {
            url: '',
            title: '',
            component: 'torrents',
            search: combos[L().Storage.field('parse_lang')] || original || title,
            search_one: title,
            search_two: original,
            movie: card,
            page: 1
        };
    }

    function failMessage(F){
        return 'Не получилось включить. Попробуйте позже или выберите другой фильм.';
    }

    function notFoundMessage(F){
        return (F.target ? 'Этот сериал' : 'Этот фильм') + ' пока не нашёлся с русской озвучкой в хорошем качестве.';
    }

    function pickRelease(F, order){
        if(!flow || flow !== F) return;

        F.tries = 0;
        overlayShow('Загружаю, ещё немного…');
        setEta(F, etaLoadStart(F.card));
        runList(F, order);
    }

    function menuBack(F){
        cancel();
        if(F.upFn) setTimeout(F.upFn, 0);
    }

    // voice step. sub = candidates shown (subset of ranked, same order); onBack = back action
    function showVoices(F, ranked, sub, rememberedBtih, fullDub, onBack, precomputed){
        var list = precomputed || menuItems(sub, rememberedBtih, fullDub);
        var rows = [];
        var lastTier = '';

        for(var i = 0; i < list.length; i++){
            if(list[i].tier != lastTier){
                lastTier = list[i].tier;
                rows.push({header: lastTier == 'rec' ? 'Рекомендуемые' : 'Другие озвучки'});
            }

            rows.push({
                title: list[i].title,
                subtitle: list[i].subtitle,
                badge: i === 0 ? 'Лучший выбор' : '',
                focus: list[i].focus,
                index: list[i].index
            });
        }

        clearEta(F);
        $('.onebtn-overlay').hide();

        choiceScreen({
            title: 'Выберите озвучку',
            hint: 'Лучшие варианты — сверху. «Назад» — отменить',
            items: rows,
            onPick: function(a){
                var chosen = sub[a.index];
                var order = [chosen];
                var k;

                // same quality first (by rank), then the rest
                for(k = 0; k < sub.length && order.length < 3; k++) if(sub[k] !== chosen) order.push(sub[k]);
                for(k = 0; k < ranked.length && order.length < 3; k++) if(order.indexOf(ranked[k]) < 0) order.push(ranked[k]);

                pickRelease(F, order);
            },
            onBack: onBack
        });
    }

    function showMenu(F, ranked, rememberedBtih){
        var S = L().Storage;
        var groups = !S.field('onebtn_auto') ? qualityGroups(ranked, rememberedBtih, preferredQuality(S)) : [];

        if(!groups.length){
            showVoices(F, ranked, ranked, rememberedBtih, false, function(){ menuBack(F); });
            return;
        }

        function voicesOf(g){
            var sub = [];
            for(var i = 0; i < g.indices.length; i++) sub.push(ranked[g.indices[i]]);
            return sub;
        }

        if(groups.length == 1){
            showVoices(F, ranked, voicesOf(groups[0]), rememberedBtih, true, function(){ menuBack(F); }, groups[0].items);
            return;
        }

        function stepQuality(){
            var rows = [];

            for(var i = 0; i < groups.length; i++){
                rows.push({
                    title: groups[i].label,
                    subtitle: groups[i].voices + ' ' + plural(groups[i].voices, 'вариант', 'варианта', 'вариантов') + ' озвучки',
                    badge: i === 0 ? 'Лучший выбор' : '',
                    group: i
                });
            }

            clearEta(F);
            $('.onebtn-overlay').hide();

            choiceScreen({
                title: 'Выберите качество',
                hint: '«Назад» — отменить',
                items: rows,
                onPick: function(a){
                    var g = groups[a.group];
                    showVoices(F, ranked, voicesOf(g), rememberedBtih, true, function(){
                        if(!flow || flow !== F) return;
                        stepQuality();
                    }, g.items);
                },
                onBack: function(){ menuBack(F); }
            });
        }

        stepQuality();
    }

    function plural(n, one, few, many){
        var m10 = n % 10;
        var m100 = n % 100;
        if(m10 == 1 && m100 != 11) return one;
        if(m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
        return many;
    }

    function runList(F, list){
        tryList(F, list, 0, function(ok){
            if(ok || F.cancelled) return;
            showError(failMessage(F));
        });
    }

    function afterSearch(F, results, remembered){
        var opts = getOpts(F.card, F.target, remembered && remembered.voice);
        var ranked = pickCandidates(results, F.card, opts);

        if(!ranked.length) return showError(notFoundMessage(F));

        if(L().Storage.field('onebtn_auto')) runList(F, ranked);
        else showMenu(F, ranked, remembered && remembered.btih);
    }

    function search(F, remembered){
        var params = searchParams(F.card);

        L().Parser.get(params, function(json){
            if(F.cancelled) return;
            afterSearch(F, json && json.Results ? json.Results : [], remembered);
        }, function(){
            if(F.cancelled) return;
            showError(notFoundMessage(F));
        });
    }

    function viewFnFor(card){
        return function(s, e){
            return L().Timeline.watchedEpisode(card, s, e, true).percent;
        };
    }

    function backToContent(){
        setTimeout(function(){ L().Controller.toggle('content'); }, 0);
    }

    // fullscreen choice screen. items: {title, subtitle, badge, focus} or {header} (non-selectable section title)
    function choiceScreen(o){
        $('.onebtn-choice').remove();

        var scr = $('<div class="onebtn-choice"><div class="onebtn-choice__head"></div><div class="onebtn-choice__hint"></div><div class="onebtn-choice__list"></div></div>');
        var list = scr.find('.onebtn-choice__list');
        var rows = [];
        var cur = 0;
        var done = false;

        scr.find('.onebtn-choice__head').text(o.title);
        scr.find('.onebtn-choice__hint').text(o.hint || '');

        function scrollTo(i){
            var box = list[0];
            var r = rows[i][0];
            box.scrollTop = r.offsetTop - box.clientHeight / 2 + r.offsetHeight / 2;
        }

        function close(){
            done = true;
            scr.remove();
        }

        function mk(it){
            if(it.header){
                list.append($('<div class="onebtn-choice__section"></div>').text(it.header));
                return;
            }

            var i = rows.length;
            var row = $('<div class="selector onebtn-choice__row"><div class="onebtn-choice__num"></div><div class="onebtn-choice__label"></div><div class="onebtn-choice__right"><div class="onebtn-choice__sub"></div></div></div>');

            row.find('.onebtn-choice__num').text(i + 1);
            row.find('.onebtn-choice__label').text(it.title);
            if(it.badge) row.find('.onebtn-choice__label').append($('<span class="onebtn-choice__badge"></span>').text(it.badge));
            row.find('.onebtn-choice__sub').text(it.subtitle || '');

            row.on('hover:focus', function(){
                cur = i;
                scrollTo(i);
            });

            row.on('hover:enter', function(){
                if(done) return;
                close();
                o.onPick(it);
            });

            list.append(row);
            rows.push(row);

            if(it.focus) cur = i;
        }

        for(var i = 0; i < o.items.length; i++) mk(o.items[i]);

        $('body').append(scr);

        L().Controller.add('onebtn_menu', {
            toggle: function(){
                L().Controller.collectionSet(scr);
                L().Controller.collectionFocus(rows[cur][0], scr);
            },
            up: function(){
                if(cur > 0) L().Controller.collectionFocus(rows[cur - 1][0], scr);
            },
            down: function(){
                if(cur < rows.length - 1) L().Controller.collectionFocus(rows[cur + 1][0], scr);
            },
            back: function(){
                if(done) return;
                close();
                setTimeout(o.onBack, 0);
            }
        });

        L().Controller.toggle('onebtn_menu');
    }

    // one picker level on our own fullscreen screen: onPick(item) / onUp() on Back
    function selectStep(title, items, onPick, onUp){
        choiceScreen({
            title: title,
            hint: 'Кнопка «Назад» — вернуться',
            items: items,
            onPick: onPick,
            onBack: onUp
        });
    }

    function askEpisode(card, season, viewFn, up, cb){
        var list = episodeList(card, season, viewFn);
        var items = [];
        var focused = false;

        for(var i = 0; i < list.length; i++){
            items.push({
                title: list[i].episode + ' серия',
                subtitle: list[i].status == 'watched' ? 'просмотрено' : (list[i].status == 'started' ? 'начато' : ''),
                episode: list[i].episode,
                focus: list[i].status != 'watched' && !focused && (focused = true)
            });
        }

        selectStep('Выберите серию', items, function(a){
            cb({season: season, episode: a.episode});
        }, up);
    }

    function askSeason(card, viewFn, up, cb){
        var list = seriesStateCached(card).seasons;
        var items = [];

        for(var i = 0; i < list.length; i++){
            items.push({
                title: list[i].season + ' сезон',
                subtitle: list[i].watched ? 'просмотрено' : (list[i].current ? 'смотрите сейчас' : ''),
                season: list[i].season,
                focus: list[i].current
            });
        }

        selectStep('Выберите сезон', items, function(a){
            askEpisode(card, a.season, viewFn, function(){ askSeason(card, viewFn, up, cb); }, cb);
        }, up);
    }

    // series: «Что включить?» -> cb(target)
    function askWhat(card, cb){
        var viewFn = viewFnFor(card);
        var state = seriesStateCached(card);
        var next = state.next;
        var items = [{
            title: next.watched ? 'Продолжить: ' + next.season + ' сезон, ' + next.episode + ' серия' : 'Смотреть с 1 серии',
            kind: 'go'
        }];

        if(state.seasons.length) items.push({title: 'Выбрать сезон и серию', kind: 'pick'});

        selectStep('Что включить?', items, function(a){
            if(a.kind == 'go') cb({season: next.season, episode: next.episode});
            else askSeason(card, viewFn, function(){ askWhat(card, cb); }, cb);
        }, backToContent);
    }

    function startPicked(card){
        seriesCacheDel(card);

        askWhat(card, function(target){
            start(card, target, function(){ startPicked(card); });
        });
    }

    function start(card, pickedTarget, upFn){
        if(flow) return;

        if(isSerialCard(card) && !pickedTarget) seriesCacheDel(card);

        var F = {
            card: card,
            upFn: upFn || null,
            target: null,
            base: ((L().Torserver && typeof L().Torserver.url == 'function' && L().Torserver.url()) || 'http://127.0.0.1:8090').replace(/\/+$/, ''),
            cancelled: false,
            timers: [],
            nets: [],
            hash: null,
            errorShown: false,
            eta: null,
            tick: null,
            tries: 0
        };

        flow = F;

        overlayShow('Ищу лучший вариант, подождите…');
        setEta(F, etaStart(card));

        F.tick = setInterval(function(){
            if(F.cancelled || F.eta === null) return;
            F.eta = etaSeconds({raw: F.eta - 1, prev: F.eta, fresh: false});
            renderEta(F);
        }, 1000);

        request(F, F.base + '/settings', {action: 'get'}, function(){
            if(pickedTarget) F.target = pickedTarget;
            else if(isSerialCard(card)){
                var next = seriesStateCached(card).next;
                F.target = {season: next.season, episode: next.episode};
            }

            var mem = memGet(card);

            if(mem && L().Storage.field('onebtn_auto') && (!F.target || coversEpisode(mem, F.target))){
                var cand = {
                    item: {MagnetUri: mem.link, Link: mem.link, Title: mem.title},
                    title: mem.title, voice: mem.voice, quality: mem.quality, sizeGb: mem.sizeGb,
                    btih: mem.btih, seasons: mem.seasons, epFrom: mem.epFrom, epTo: mem.epTo, seeders: 0
                };

                tryCandidate(F, cand, function(ok){
                    if(ok || F.cancelled) return;
                    memDel(card);
                    overlayShow('Ищу лучший вариант, подождите…');
                    search(F, mem);
                });
            }
            else search(F, mem);
        }, function(){
            showError('Не получилось включить. Проверьте, что приставка подключена к интернету, и попробуйте позже.');
        }, 5000);
    }

    /* ---------- external launch (URL & TV agent) ---------- */

    var LAUNCH = null;
    var AGENT_TIMER = null;
    var AGENT_XHR = null;
    var AGENT_STARTED = false;
    var AGENT_BACKOFF = 3000;

    function launchParam(name){
        var m = (location.search || '').match(new RegExp('[?&]' + name + '=([^&#]*)'));
        if(!m) return '';

        try{ return decodeURIComponent(m[1].replace(/\+/g, ' ')); }
        catch(e){ return m[1]; }
    }

    function launchCardYear(card){
        var d = (card && (card.release_date || card.first_air_date)) || '';
        var y = parseInt((d + '').slice(0, 4), 10);

        return y > 0 ? y : 0;
    }

    function launchScore(card, query, year){
        var q = normTitle(query);
        var names = [card && card.title, card && card.name, card && card.original_title, card && card.original_name];
        var score = 0;
        var i;

        for(i = 0; i < names.length; i++){
            var n = names[i] ? normTitle(names[i]) : '';

            if(!n) continue;

            if(n == q) score = Math.max(score, 40);
            else if(q && (n.indexOf(q) >= 0 || q.indexOf(n) >= 0)) score = Math.max(score, 20);
            else if(q && n.indexOf(q.split(' ')[0]) == 0) score = Math.max(score, 10);
        }

        var cy = launchCardYear(card);

        if(year && cy){
            if(Math.abs(cy - year) <= 1) score += 15;
            else score -= 10;
        }
        else if(cy) score += 2;

        score += Math.min((parseFloat(card && card.popularity) || 0) / 100, 2);

        return score;
    }

    // ?onebtn=auto&query=...            - найти фильм/сериал и запустить
    // ?onebtn=auto&card=ID&media=tv     - открыть карточку по ID и запустить
    // &year=, &season=, &episode=       - уточнение
    function launchParse(){
        if(LAUNCH) return LAUNCH;

        if(!/^(auto|play|1)$/i.test(launchParam('onebtn'))) return null;

        var query = (launchParam('query') || launchParam('q') || '').replace(/^\s+|\s+$/g, '').slice(0, 120);
        var cardId = (launchParam('card') || launchParam('id') || '').replace(/[^\w-]/g, '');
        if(!query && !cardId) return null;

        var media = launchParam('media').toLowerCase();
        if(media != 'movie' && media != 'tv') media = '';

        if(!media && /(^|\s)(сериал|сериала|сериалы|шоу)(\s|$)/i.test(query)) media = 'tv';
        if(!media && /(^|\s)(фильм|фильма|фильмы)(\s|$)/i.test(query)) media = 'movie';

        query = query.replace(/^(фильм|сериал|шоу)\s+/i, '').replace(/^\s+|\s+$/g, '');
        if(!query && !cardId) return null;

        var year = parseInt(launchParam('year'), 10) || 0;
        var ym = query.match(/(?:^|\s)((?:19|20)\d{2})\s*$/);

        if(ym){
            var title = query.slice(0, ym.index).replace(/^\s+|\s+$/g, '');

            if(title.length >= 2){
                if(!year) year = parseInt(ym[1], 10);
                query = title;
            }
        }

        LAUNCH = {
            query: query,
            cardId: cardId,
            media: media,
            year: year,
            season: parseInt(launchParam('season'), 10) || 0,
            episode: parseInt(launchParam('episode'), 10) || 0,
            expected: cardId,
            played: false,
            done: false,
            timer: null,
            guard: null,
            startedAt: now(),
            fromUrl: true
        };

        return LAUNCH;
    }

    function launchClean(){
        if(!LAUNCH || !LAUNCH.fromUrl) return;

        try{
            var search = (location.search || '').replace(/^\?/, '');
            if(!search) return;

            var keep = [];
            var parts = search.split('&');
            var drop = {onebtn: 1, query: 1, q: 1, year: 1, season: 1, episode: 1};

            for(var i = 0; i < parts.length; i++){
                var key = parts[i].split('=')[0];
                if(key && !drop[key]) keep.push(parts[i]);
            }

            var url = location.pathname + (keep.length ? '?' + keep.join('&') : '') + (location.hash || '');
            if(window.history && window.history.replaceState) window.history.replaceState(null, '', url);
        }catch(e){}
    }

    function launchNotify(text){
        try{
            var msg = 'One Button: ' + String(text).replace(/[&<>"']/g, function(c){
                return '&#' + c.charCodeAt(0) + ';';
            });

            if(L().Noty && L().Noty.show) L().Noty.show(msg);
            else console.log(msg);
        }catch(e){}
    }

    function launchFail(text){
        var A = LAUNCH;

        if(A){
            A.done = true;
            A.played = true;
            if(A.timer){ clearTimeout(A.timer); A.timer = null; }
            if(A.guard){ clearTimeout(A.guard); A.guard = null; }
        }

        launchNotify(text);
        launchClean();
    }

    function launchStart(card){
        var A = LAUNCH;
        if(!A || A.played || !card) return;

        if(A.expected && String(card.id) != A.expected) return;

        var tv = isSerialCard(card);
        if(A.media && ((A.media == 'tv') != tv)) return;

        if(flow){
            // Новая команда важнее предыдущего запуска: отменяем старый
            // поток (его оверлей, загрузки и торрент) и продолжаем.
            try{ cancel(); }catch(e){}
        }

        A.played = true;
        A.done = true;
        if(A.timer){ clearTimeout(A.timer); A.timer = null; }
        if(A.guard){ clearTimeout(A.guard); A.guard = null; }

        var target = null;
        if(tv && A.season > 0) target = {season: A.season, episode: A.episode > 0 ? A.episode : 1};

        launchNotify('запускаю ' + (card.title || card.name || ''));
        launchClean();
        start(card, target);
    }

    function launchCard(card){
        var A = launchParse();
        if(!A || A.played || !card) return;

        if(A.expected && String(card.id) != A.expected) return;
        if(A.media && ((A.media == 'tv') != isSerialCard(card))) return;

        setTimeout(function(){ launchStart(card); }, 50);
    }

    function launchSearch(cb){
        var A = LAUNCH;
        var Api = L().Api;

        if(!Api || typeof Api.search != 'function') return cb(null, '');

        try{
            Api.search({query: A.query}, function(res){
                var list = [];
                var i;

                if(res && res.movie && res.movie.results){
                    for(i = 0; i < res.movie.results.length; i++) list.push({card: res.movie.results[i], type: 'movie'});
                }
                if(res && res.tv && res.tv.results){
                    for(i = 0; i < res.tv.results.length; i++) list.push({card: res.tv.results[i], type: 'tv'});
                }

                if(A.media){
                    var filtered = [];
                    for(i = 0; i < list.length; i++) if(list[i].type == A.media) filtered.push(list[i]);
                    list = filtered;
                }

                var best = null;
                var bestScore = -1;

                for(i = 0; i < list.length; i++){
                    var score = launchScore(list[i].card, A.query, A.year);
                    if(score > bestScore){ best = list[i]; bestScore = score; }
                }

                cb(best ? best.card : null, best ? best.type : '');
            });
        }catch(e){ cb(null, ''); }
    }

    function launchFetchCard(id, method, cb){
        var Api = L().Api;
        if(!Api || typeof Api.full != 'function') return cb(null);

        try{
            Api.full({id: id, method: method, source: 'tmdb'}, function(data){
                var card = data && data.movie;

                if(card){
                    card.source = card.source || 'tmdb';
                    cb(card);
                }
                else cb(null);
            }, function(){ cb(null); });
        }catch(e){ cb(null); }
    }

    function launchFetchAny(id, media, cb){
        if(media){
            launchFetchCard(id, media, function(card){
                if(card) return cb(card);
                launchFetchCard(id, media == 'tv' ? 'movie' : 'tv', cb);
            });
            return;
        }

        launchFetchCard(id, 'movie', function(card){
            if(card) return cb(card);
            launchFetchCard(id, 'tv', cb);
        });
    }

    function launchOpen(card){
        var A = LAUNCH;
        if(!A || A.played || !card) return;

        card.source = card.source || 'tmdb';

        try{
            var l = L();

            if(l.Router && typeof l.Router.call == 'function'){
                l.Router.call('full', card);
            }
            else if(l.Activity && typeof l.Activity.push == 'function'){
                l.Activity.push({
                    url: '',
                    component: 'full',
                    id: card.id,
                    method: isSerialCard(card) ? 'tv' : 'movie',
                    card: card,
                    source: card.source,
                    page: 1
                });
            }
            else{
                launchStart(card);
                return;
            }
        }catch(e){
            launchStart(card);
            return;
        }

        if(A.timer){ clearTimeout(A.timer); A.timer = null; }

        A.timer = setTimeout(function(){
            if(!A.played){
                launchNotify('карточка не открылась, запускаю сразу');
                launchStart(card);
            }
        }, 3500);
    }

    // Запуск по уже собранному описанию (из URL или от агента ТВ).
    function runLaunch(A){
        if(!A || A.played || A.done) return;

        var S = L().Storage;
        if(!S.field('onebtn_enabled') || !S.field('parser_use')){
            launchFail('плагин выключен или не включён парсер');
            return;
        }

        if(A.cardId){
            if(A.timer){ clearTimeout(A.timer); A.timer = null; }
            if(A.guard){ clearTimeout(A.guard); A.guard = null; }

            // Если карточка так и не пришла (холодный старт / сеть / API),
            // освобождаем LAUNCH, чтобы следующие команды не блокировались.
            A.guard = setTimeout(function(){
                if(A.played || LAUNCH !== A) return;
                launchFail('не дождался карточки ' + A.cardId);
            }, 40000);

            function minimalCard(){
                var tv = A.media === 'tv';
                var title = A.title || A.query || '';
                var original = A.originalTitle || title;
                var card = {
                    id: A.cardId,
                    source: 'tmdb',
                    popularity: 0
                };
                if(tv){
                    card.name = title;
                    card.original_name = original;
                    card.title = title;
                    card.original_title = original;
                    card.first_air_date = A.year ? (A.year + '-01-01') : '';
                } else {
                    card.title = title;
                    card.original_title = original;
                    card.release_date = A.year ? (A.year + '-01-01') : '';
                }
                return card;
            }

            function tryFetchCard(attempt){
                if(A.played || LAUNCH !== A) return;

                var settled = false;
                // Даже если Api.full вообще не вызовет callback (запрос
                // подвис до инициализации Android-моста Лампы), попытка
                // завершается по таймауту и повторяется.
                var attemptTimer = setTimeout(function(){
                    if(settled) return;
                    settled = true;
                    if(A.played || LAUNCH !== A) return;
                    nextAttempt();
                }, 9000);

                function nextAttempt(){
                    if(A.played || LAUNCH !== A) return;
                    if(attempt < 1){
                        A.timer = setTimeout(function(){ tryFetchCard(attempt + 1); }, 1500);
                    } else if(A.title || A.query){
                        // Полная карточка не пришла (например, Лампа ещё
                        // догружает API после холодного старта) — запускаем
                        // по минимальной карточке из команды агента.
                        A.expected = String(A.cardId);
                        launchStart(minimalCard());
                    } else {
                        launchFail('не нашёл карточку ' + A.cardId);
                    }
                }

                launchFetchAny(A.cardId, A.media, function(card){
                    if(settled) return;
                    settled = true;
                    clearTimeout(attemptTimer);
                    if(A.played || LAUNCH !== A) return;

                    if(!card){ nextAttempt(); return; }

                    A.expected = String(card.id);
                    A.media = isSerialCard(card) ? 'tv' : 'movie';
                    launchStart(card);
                });
            }

            // Для URL ждём инициализацию страницы Лампы; команда от агента
            // приходит после app ready — на холодном старте Android-мост
            // Лампы дописывает TMDB-адреса через несколько секунд, поэтому
            // запрос карточки повторяется до готовности Лампы.
            A.timer = setTimeout(function(){ tryFetchCard(0); }, A.fromUrl ? 2500 : 2000);

            return;
        }

        if(!L().Api || typeof L().Api.search != 'function'){
            launchFail('в этой версии Лампы нет поиска');
            return;
        }

        if(A.timer){ clearTimeout(A.timer); A.timer = null; }

        A.timer = setTimeout(function(){
            if(!A.played) launchFail('поиск не ответил');
        }, 15000);

        setTimeout(function(){
            if(A.played || A.done) return;

            launchSearch(function(card, type){
                if(A.played || A.done) return;

                if(A.timer){ clearTimeout(A.timer); A.timer = null; }

                if(!card){ launchFail('не нашёл «' + A.query + '»'); return; }

                A.expected = String(card.id);
                A.media = type || A.media;
                launchOpen(card);
            });
        }, 0);
    }

    function launchInit(){
        var A = launchParse();
        if(!A || A.played || A.done) return;
        runLaunch(A);
    }

    function stopLampaTorrents(){
        try{
            var base = ((L().Torserver && typeof L().Torserver.url == 'function' && L().Torserver.url()) || 'http://127.0.0.1:8090').replace(/\/+$/, '');
            var n = new (L().Reguest)();
            n.timeout(3000);
            n.silent(base + '/torrents', function(list){
                try{
                    var arr = list && list.torrents ? list.torrents : list;
                    if(!arr || typeof arr.length != 'number') return;
                    for(var i = 0; i < arr.length; i++){
                        var item = arr[i] || {};
                        var title = String(item.title || '');
                        var hash = item.hash || '';
                        if(hash && title.indexOf('[LAMPA]') === 0){
                            var rm = new (L().Reguest)();
                            rm.timeout(2000);
                            rm.silent(base + '/torrents', function(){}, function(){}, JSON.stringify({action: 'rem', hash: hash}));
                        }
                    }
                }catch(e){}
            }, function(){}, JSON.stringify({action: 'list'}));
        }catch(e){}
    }

    function resetLaunch(){
        try{
            if(LAUNCH){
                LAUNCH.done = true;
                LAUNCH.played = true;
                if(LAUNCH.timer){ clearTimeout(LAUNCH.timer); LAUNCH.timer = null; }
                if(LAUNCH.guard){ clearTimeout(LAUNCH.guard); LAUNCH.guard = null; }
            }
        }catch(e){}
        LAUNCH = null;
    }

    function playerOpened(){
        try{
            return !!(L().Player && typeof L().Player.opened == 'function' && L().Player.opened());
        }catch(e){
            return false;
        }
    }

    function closePlayer(){
        try{ if(L().Player && typeof L().Player.close == 'function') L().Player.close(); }catch(e){}
    }

    function stopPlaybackCommand(){
        try{ if(flow) cancel(); }catch(e){}
        resetLaunch();
        closePlayer();
        stopLampaTorrents();
        setTimeout(function(){
            try{
                if(window.AndroidJS && typeof window.AndroidJS.exit == 'function') window.AndroidJS.exit();
            }catch(e){}
        }, 500);
    }

    // Команда от TV Agent (облако Алисы → очередь → агент → локальный HTTP):
    // {card?, query?, media?, year?, season?, episode?, title?} или {action:'stop'}
    function launchCommand(cmd){
        if(!cmd || typeof cmd != 'object') return;

        if(cmd.action === 'stop'){
            stopPlaybackCommand();
            return;
        }

        // Новая команда всегда заменяет предыдущую: если фильм уже играет
        // или прошлый запуск завис, закрываем плеер, отменяем поток и
        // убираем старые торренты Лампы, затем ищем заново.
        var prevActive = !!(flow || (LAUNCH && LAUNCH.played) || playerOpened());
        resetLaunch();
        try{ if(flow) cancel(); }catch(e){}
        if(prevActive){
            closePlayer();
            stopLampaTorrents();
        }

        var query = (cmd.query || cmd.q || '').replace(/^\s+|\s+$/g, '').slice(0, 120);
        var cardId = (cmd.card === undefined || cmd.card === null ? '' : cmd.card + '').replace(/[^\w-]/g, '');
        if(!query && !cardId){ launchNotify('пустая команда'); return; }

        var media = (cmd.media || '').toLowerCase();
        if(media != 'movie' && media != 'tv') media = '';

        var A = {
            query: query,
            cardId: cardId,
            media: media,
            title: (cmd.title || query || '').replace(/^\s+|\s+$/g, '').slice(0, 160),
            originalTitle: (cmd.original || cmd.original_title || cmd.title || query || '').replace(/^\s+|\s+$/g, '').slice(0, 160),
            year: parseInt(cmd.year, 10) || 0,
            season: parseInt(cmd.season, 10) || 0,
            episode: parseInt(cmd.episode, 10) || 0,
            expected: cardId,
            played: false,
            done: false,
            timer: null,
            guard: null,
            startedAt: now(),
            fromUrl: false
        };

        LAUNCH = A;
        launchNotify('команда: ' + (cardId ? (cmd.title || cardId) : query));
        runLaunch(A);
    }

    /* ---------- TV Agent polling ---------- */

    function agentBaseUrl(){
        var url = L().Storage.field('onebtn_agent_url') || 'http://127.0.0.1:17572';
        return (url + '').replace(/^\s+|\s+$/g, '').replace(/\/+$/, '') || 'http://127.0.0.1:17572';
    }

    function agentEnabled(){
        var v = L().Storage.get('onebtn_agent', true);
        return v !== false && v !== 'false';
    }

    function agentSchedule(delay){
        if(AGENT_TIMER) clearTimeout(AGENT_TIMER);
        AGENT_TIMER = setTimeout(agentPoll, delay);
    }

    function agentPoll(){
        AGENT_TIMER = null;

        // Опрашиваем агента всегда, когда включён приём команд: на холодном
        // старте настройки Лампы могут быть ещё не готовы, а проверка
        // onebtn_enabled/parser_use всё равно выполняется в runLaunch.
        if(!agentEnabled()){
            agentSchedule(5000);
            return;
        }

        if(typeof XMLHttpRequest == 'undefined'){
            agentSchedule(10000);
            return;
        }

        var xhr = new XMLHttpRequest();
        var finished = false;
        AGENT_XHR = xhr;

        function finish(delay){
            if(finished) return;
            finished = true;
            if(AGENT_XHR === xhr) AGENT_XHR = null;
            agentSchedule(delay);
        }

        try{
            xhr.open('GET', agentBaseUrl() + '/next?wait=20', true);
            xhr.timeout = 25000;

            xhr.onreadystatechange = function(){
                if(xhr.readyState !== 4 || finished) return;

                if(xhr.status === 200 && xhr.responseText){
                    var cmd = null;
                    try{ cmd = JSON.parse(xhr.responseText); }catch(e){}

                    if(cmd){
                        AGENT_BACKOFF = 3000;
                        try{ launchCommand(cmd); }catch(err){}
                        finish(200);
                    }
                    else{
                        finish(1000);
                    }
                }
                else if(xhr.status === 204){
                    // long poll истёк без команды — сразу слушаем дальше
                    AGENT_BACKOFF = 3000;
                    finish(50);
                }
                else{
                    var wait = AGENT_BACKOFF;
                    AGENT_BACKOFF = Math.min(AGENT_BACKOFF * 2, 30000);
                    finish(wait);
                }
            };

            xhr.onerror = function(){
                var wait = AGENT_BACKOFF;
                AGENT_BACKOFF = Math.min(AGENT_BACKOFF * 2, 30000);
                finish(wait);
            };

            xhr.ontimeout = function(){
                finish(500);
            };

            xhr.send();
        }
        catch(err){
            finish(AGENT_BACKOFF);
        }
    }

    function agentStart(){
        if(AGENT_STARTED) return;
        AGENT_STARTED = true;
        agentSchedule(300);
    }

    /* ---------- button ---------- */

    function buttonLabel(card){
        try{
            if(isSerialCard(card)){
                var next = seriesStateCached(card).next;

                if(next.watched) return 'Смотреть: ' + next.season + ' сезон, ' + next.episode + ' серия';
                return 'Смотреть';
            }

            var p = L().Timeline.watched(card, true).percent || 0;
            if(p >= 3 && p <= 90) return 'Продолжить';
        }catch(e){}

        return 'Смотреть';
    }

    function addButton(e){
        var S = L().Storage;

        if(!S.field('onebtn_enabled') || !S.field('parser_use')) return;

        var card = e.data && e.data.movie;
        if(!card || !card.id) return;

        var render = e.object.activity.render();
        var container = render.find('.full-start-new__buttons');
        if(!container.length) return;

        container.find('.onebtn-watch').remove();

        var btn = $('<div class="full-start__button selector onebtn-watch">' +
            '<svg><use xlink:href="#sprite-play"></use></svg><span></span></div>');

        btn.find('span').text(buttonLabel(card));

        btn.on('hover:enter', function(){
            if(isSerialCard(card) && !L().Storage.field('onebtn_auto')){
                startPicked(card);
            }
            else start(card);
        });

        btn.on('hover:long', function(){
            if(!isSerialCard(card)) return;
            startPicked(card);
        });

        container.prepend(btn);

        try{ launchCard(card); }catch(err){}

        setTimeout(function(){
            try{
                var name = L().Controller.enabled().name;
                if(name == 'full_start' || name == 'content') L().Controller.collectionFocus(btn[0], container);
            }catch(err){}
        }, 100);
    }

    /* ---------- css & settings ---------- */

    function addCss(){
        if($('#onebtn-style').length) return;

        $('head').append('<style id="onebtn-style">' +
            '.onebtn-watch{background:#e8b923!important;color:#000!important;font-size:1.5em!important;font-weight:bold;padding:0.5em 1.4em!important;}' +
            '.onebtn-watch svg{width:1.4em;height:1.4em;}' +
            '.onebtn-watch.focus{background:#fff!important;color:#000!important;box-shadow:0 0 0 0.2em #e8b923;}' +
            '.onebtn-overlay{position:fixed;left:0;top:0;right:0;bottom:0;z-index:100000;background:rgba(0,0,0,0.92);display:flex;align-items:center;justify-content:center;text-align:center;}' +
            '.onebtn-overlay__body{padding:2em;max-width:80%;}' +
            '.onebtn-overlay__text{font-size:3em;color:#fff;margin-top:0.6em;line-height:1.3;}' +
            '.onebtn-choice{position:fixed;left:0;top:0;right:0;bottom:0;z-index:100001;background:rgba(0,0,0,0.96);display:flex;flex-direction:column;align-items:center;padding:1.5em 0 1em;}' +
            '.onebtn-choice__head{font-size:2.4em;color:#fff;}' +
            '.onebtn-choice__hint{font-size:1.2em;color:#999;margin:0.4em 0 0.8em;}' +
            '.onebtn-choice__list{position:relative;overflow:hidden;width:70%;flex:1;}' +
            '.onebtn-choice__row{display:flex;align-items:center;height:3.2em;margin:0.5em 0;border-radius:0.4em;background:#1c1c1c;color:#fff;padding:0 1em;box-sizing:border-box;}' +
            '.onebtn-choice__row.focus{background:#fff;color:#000;transform:scale(1.03);}' +
            '.onebtn-choice__num{font-size:1.8em;font-weight:bold;color:#e8b923;width:1.6em;}' +
            '.onebtn-choice__label{font-size:1.8em;flex:1;}' +
            '.onebtn-choice__badge{font-size:0.45em;background:#e8b923;color:#000;border-radius:0.3em;padding:0.15em 0.6em;margin-left:1em;vertical-align:middle;}' +
            '.onebtn-choice__right{text-align:right;}' +
            '.onebtn-choice__section{font-size:1.4em;color:#e8b923;margin:0.8em 0 0.2em;}' +
            '.onebtn-choice__sub{font-size:0.95em;color:#999;}' +
            '.onebtn-choice__row.focus .onebtn-choice__sub{color:#555;}' +
            '.onebtn-overlay__eta{font-size:2em;color:#fff;margin-top:0.6em;}' +
            '.onebtn-overlay__eta b{font-size:1.6em;color:#e8b923;}' +
            '.onebtn-overlay__hint{font-size:1.4em;color:#999;margin-top:1.2em;}' +
            '.onebtn-overlay__sel{width:1px;height:1px;opacity:0;margin:0 auto;}' +
            '.onebtn-overlay__spin{width:4em;height:4em;margin:0 auto;border:0.4em solid rgba(255,255,255,0.2);border-top-color:#e8b923;border-radius:50%;animation:onebtn-spin 1s linear infinite;}' +
            '.onebtn-overlay--error .onebtn-overlay__spin{display:none;}' +
            '@keyframes onebtn-spin{to{transform:rotate(360deg);}}' +
            '</style>');
    }

    function addSettings(){
        var A = L().SettingsApi;

        A.addComponent({
            component: 'onebtn',
            name: 'Одна кнопка',
            icon: '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>'
        });

        A.addParam({
            component: 'onebtn',
            param: {name: 'onebtn_enabled', type: 'trigger', default: false},
            field: {name: 'Кнопка «Смотреть»'}
        });

        A.addParam({
            component: 'onebtn',
            param: {name: 'onebtn_auto', type: 'trigger', default: true},
            field: {name: 'Автовыбор озвучки и качества', description: 'Если выключить — сначала выбор качества, затем короткий список озвучек'}
        });

        A.addParam({
            component: 'onebtn',
            param: {name: 'onebtn_voices', type: 'input', values: '', default: DEFAULT_VOICES},
            field: {name: 'Озвучки по порядку'}
        });

        A.addParam({
            component: 'onebtn',
            param: {name: 'onebtn_maxsize', type: 'select', values: {'15': '15', '25': '25', '40': '40', '60': '60'}, default: '25'},
            field: {name: 'Макс. размер фильма в Full HD, ГБ', description: 'При выборе 4K допускается примерно в 2,5 раза больше'}
        });

        A.addParam({
            component: 'onebtn',
            param: {
                name: 'onebtn_quality',
                type: 'select',
                values: {'2160': '4K', '1080': '1080p', '720': '720p', '480': '480p'},
                default: '1080'
            },
            field: {
                name: 'Предпочитаемое качество',
                description: 'Если выбранного качества нет, берётся ближайшее доступное'
            }
        });

        A.addParam({
            component: 'onebtn',
            param: {name: 'onebtn_agent', type: 'trigger', default: true},
            field: {name: 'Команды от агента ТВ', description: 'Принимать команды запуска фильма/сериала от TV Agent на 127.0.0.1:17572'}
        });

        A.addParam({
            component: 'onebtn',
            param: {name: 'onebtn_agent_url', type: 'input', values: '', default: 'http://127.0.0.1:17572'},
            field: {name: 'Адрес агента ТВ', description: 'Локальный HTTP-адрес агента для приёма команд'}
        });
    }

    var INITED = false;

    function init(){
        if(INITED) return;
        INITED = true;

        addCss();
        addSettings();

        // migrate the old 4K toggle before the settings screen is opened
        try{ preferredQuality(L().Storage); }catch(e){}

        L().Listener.follow('full', function(e){
            if(e.type == 'complite'){
                try{ addButton(e); }catch(err){}
            }
        });

        try{
            L().Listener.follow('state:changed', function(e){
                if(e && e.target === 'timeline') seriesCacheClear();
            });
        }catch(err){}

        try{ launchInit(); }catch(err){}
        try{ agentStart(); }catch(err){}
    }

    var BOOT_TRIES = 0;
    var BOOT_APP_FOLLOW = false;

    function boot(){
        if(INITED) return;

        if(!window.Lampa || !window.Lampa.Listener){
            // Плагин мог загрузиться раньше, чем Лампа создала Listener
            // (холодный старт): ждём готовности, а не выходим навсегда.
            if(BOOT_TRIES++ < 120) setTimeout(boot, 500);
            return;
        }

        if(window.appready){
            init();
            return;
        }

        if(!BOOT_APP_FOLLOW){
            BOOT_APP_FOLLOW = true;
            try{
                L().Listener.follow('app', function(e){
                    if(e.type == 'ready') init();
                });
            }
            catch(e){
                BOOT_APP_FOLLOW = false;
            }
        }

        // Страховка: событие app ready могло прийти до подписки.
        if(BOOT_TRIES++ < 120) setTimeout(boot, 500);
    }

    boot();
})();
