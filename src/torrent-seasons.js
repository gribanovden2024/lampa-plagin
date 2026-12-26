/* ========================================================================
 * Сезоны в торрентах (seasonfix)
 * регистрирует: раздел настроек seasonfix_settings (по умолчанию включён);
 *   обёртку Lampa.Parser.get, которая приводит номера сезонов в выдаче
 *   парсера к нумерации раздач
 * примечание: «Клиника (2 (11) сезон: …)» и «Сезон: 2» попадают в 11-й сезон,
 *   а не в 1-й/2-й; также согласует info.seasons для One Button
 * ======================================================================== */

try {
(function () {
    'use strict';

    if (!window.Lampa || !Lampa.Parser) return;

    var STORAGE_ENABLED = 'seasonfix_enabled';
    var COMPONENT = 'seasonfix_settings';
    var NAME = 'Сезоны в торрентах';

    var RE_DUAL = /(\d{1,2})\s*\(\s*(\d{1,2})\s*\)\s*(сезон|season)/i;
    var RE_YEAR = /\b((?:19|20)\d{2})\b/;
    var RE_RANGE = [
        /\[s(\d{1,2})[-–](\d{1,2})\]/i,
        /(?:сезон|season)\s*(\d{1,2})[-–](\d{1,2})/i,
        /(\d{1,2})[-–](\d{1,2})\s*(?:сезон|season)/i
    ];

    // Слова, которые встречаются в названиях раздач и не являются названием.
    var STOP = {
        web: 1, webrip: 1, webdl: 1, uhd: 1, hdr: 1, hdtv: 1, bdrip: 1, dvd: 1,
        avc: 1, hevc: 1, h264: 1, h265: 1, x264: 1, x265: 1, rip: 1, tv: 1,
        sd: 1, hd: 1, fhd: 1, youtube: 1, itunes: 1, netflix: 1
    };

    function isEnabled() {
        try {
            var value = Lampa.Storage.field(STORAGE_ENABLED);

            if (value === false || value === 'false' || value === 0 || value === '0') return false;
        } catch (e) {}

        return true;
    }

    function pad2(number) {
        return (number < 10 ? '0' : '') + number;
    }

    // Название шоу для сопоставления раздач между собой: сначала латинское
    // оригинальное название (Scrubs), иначе первый сегмент заголовка.
    function showName(title) {
        var source = String(title || '');
        var re = /[A-Za-z][A-Za-z0-9]{2,}/g;
        var match;

        while ((match = re.exec(source))) {
            var word = match[0].toLowerCase();

            if (!STOP[word]) return word;
        }

        var head = source.split(/[\/\[(]/)[0];

        head = head
            .replace(/\d+/g, '')
            .replace(/(сезон|серии|season|episodes)/gi, '')
            .replace(/[—–:\-|]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();

        return head;
    }

    function splitKey(title) {
        var year = String(title || '').match(RE_YEAR);

        return showName(title) + '|' + (year ? year[1] : '');
    }

    function hasRange(title) {
        for (var i = 0; i < RE_RANGE.length; i++) {
            if (RE_RANGE[i].test(title)) return true;
        }

        return false;
    }

    // Учимся на заголовках вида «Клиника (2 (11) сезон)»: для этого шоу и года
    // сезон 2 из TMDB соответствует 11-му сезону в раздачах.
    function buildAliases(results) {
        var maps = {};

        for (var i = 0; i < results.length; i++) {
            var title = results[i] && results[i].Title;
            if (typeof title !== 'string') continue;

            var match = title.match(RE_DUAL);
            if (!match) continue;

            var from = parseInt(match[1], 10);
            var to = parseInt(match[2], 10);

            if (!(to > from)) continue;

            var key = splitKey(title);
            var map = maps[key] = maps[key] || {};

            if (map[from] === undefined || map[from] === to) map[from] = to;
        }

        return maps;
    }

    function normalizeOne(result, maps) {
        if (!result || typeof result.Title !== 'string') return;

        var title = result.Title;
        var map = maps[splitKey(title)] || {};
        var seasons = null;
        var match;

        var dual = title.match(RE_DUAL);

        if (dual) {
            var to = parseInt(dual[2], 10);

            if (to > 0) {
                title = title.replace(dual[0], to + ' ' + dual[3]);
                seasons = [to];
            }
        }
        else if (!hasRange(title)) {
            var from = null;
            var kind = null;

            if ((match = title.match(/(\d+)(\s*)(сезон|season)/i))) {
                from = parseInt(match[1], 10);
                kind = 'nseason';
            }
            else if ((match = title.match(/((?:сезон|season)\s*:?\s*)(\d{1,2})/i))) {
                from = parseInt(match[2], 10);
                kind = 'seasonn';
            }
            else if ((match = title.match(/\b(\d{1,2})([xх])(\d{1,2})/i))) {
                from = parseInt(match[1], 10);
                kind = 'nx';
            }
            else if ((match = title.match(/\bs(\d{1,2})e/i))) {
                from = parseInt(match[1], 10);
                kind = 'se';
            }
            else if ((match = title.match(/\bs(\d{1,2})\b/i))) {
                from = parseInt(match[1], 10);
                kind = 's';
            }

            if (from !== null) {
                var mapped = (map[from] !== undefined && map[from] > from) ? map[from] : from;

                if (kind === 'nseason') {
                    seasons = [mapped];
                    if (mapped !== from) title = title.replace(match[0], mapped + match[2] + match[3]);
                }
                else if (kind === 'seasonn') {
                    seasons = [mapped];
                    if (mapped !== from) title = title.replace(match[0], match[1] + mapped);
                }
                else if (kind === 'nx') {
                    seasons = [mapped];
                    // Лампа понимает только латинскую x — заодно чиним «11х01».
                    title = title.replace(match[0], pad2(mapped) + 'x' + match[3]);
                }
                else if (kind === 'se') {
                    seasons = [mapped];
                    if (mapped !== from) title = title.replace(match[0], 'S' + pad2(mapped) + 'E');
                }
                else if (kind === 's') {
                    seasons = [mapped];
                    if (mapped !== from) title = title.replace(match[0], 'S' + pad2(mapped));
                }
            }
        }

        if (title !== result.Title) result.Title = title;
        if (seasons && result.info) result.info.seasons = seasons.slice();
    }

    function normalize(results) {
        if (!results || !results.length) return;

        var maps = buildAliases(results);

        for (var i = 0; i < results.length; i++) {
            try {
                normalizeOne(results[i], maps);
            } catch (e) {}
        }
    }

    function installParser() {
        if (Lampa.Parser.__seasonfixInstalled || typeof Lampa.Parser.get !== 'function') return;

        var originalGet = Lampa.Parser.get;

        Lampa.Parser.get = function (params, oncomplete, onerror) {
            return originalGet.call(this, params, function (json) {
                try {
                    if (isEnabled() && json && json.Results) normalize(json.Results);
                } catch (e) {}

                if (typeof oncomplete === 'function') oncomplete(json);
            }, onerror);
        };

        try {
            Object.defineProperty(Lampa.Parser, '__seasonfixInstalled', {
                value: true,
                configurable: true,
                enumerable: false
            });
        } catch (e) {
            Lampa.Parser.__seasonfixInstalled = true;
        }
    }

    function registerSettings() {
        if (!Lampa.SettingsApi || window.seasonfix_settings_ready) return;

        window.seasonfix_settings_ready = true;

        Lampa.SettingsApi.addComponent({
            component: COMPONENT,
            icon: '<svg width="37" height="37" viewBox="0 0 37 37" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                '<rect x="4" y="6" width="29" height="25" rx="5" stroke="currentColor" stroke-width="3"/>' +
                '<path d="M4 14H33" stroke="currentColor" stroke-width="3"/>' +
                '<path d="M11 21H16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>' +
                '<path d="M21 21H26" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>' +
            '</svg>',
            name: NAME
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: STORAGE_ENABLED,
                type: 'trigger',
                values: '',
                default: true
            },
            field: {
                name: 'Исправлять номера сезонов',
                description: 'Склеивает нумерацию TMDB (1, 2) и раздач (10, 11): «Клиника (2 (11) сезон)» попадёт в 11-й сезон. Работает в списке «Торренты» и в One Button'
            }
        });
    }

    installParser();
    registerSettings();

    console.log('[lampa-plagin] Сезоны в торрентах подключён');
})();
} catch (e) {
    console.error('[lampa-plagin] Сезоны в торрентах не загрузился:', e);
}
