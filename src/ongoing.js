/* ========================================================================
 * Онгоинг — даты последней и следующей серии в карточке (ongoing)
 * регистрирует: раздел настроек ongoing_settings (по умолчанию выключен);
 *   при включении — строку под деталями карточки онгоинг-сериала:
 *   «Последняя: дата · S2E10» и «Следующая: дата / дата не объявлена»
 * примечание: данные берутся из уже загруженной карточки TMDB
 *   (last_episode_to_air, next_episode_to_air, last_air_date, status);
 *   дополнительные сетевые запросы не выполняются; показываются только
 *   сериалы в статусе Returning Series / In Production / Planned;
 *   штатная строка Лампы «Следующая / Осталось дней» из деталей карточки
 *   убирается, чтобы не дублировать даты
 * ======================================================================== */

try {
(function () {
    'use strict';

    if (!window.Lampa || window.ongoing_plugin_ready) return;
    window.ongoing_plugin_ready = true;

    var PLUGIN_NAME = 'Онгоинг';
    var COMPONENT = 'ongoing_settings';

    var STORAGE_ENABLED = 'ongoing_enabled';
    var STORAGE_NUMBERS = 'ongoing_numbers';
    var STORAGE_DAYS = 'ongoing_days';

    var ICON = '<svg width="37" height="37" viewBox="0 0 37 37" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="4" y="7" width="29" height="26" rx="4" stroke="currentColor" stroke-width="3"/>' +
        '<path d="M4 14H33" stroke="currentColor" stroke-width="3"/>' +
        '<path d="M12 3.5V9M25 3.5V9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M18.5 19V24L22 26" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';

    var CSS = `
.full-start-new__right.ongoing-right{position:relative}
.full-start-new__right.ongoing-right .full-start-new__title{padding-right:41%}
.ongoing-dates{position:absolute;top:1.5em;right:0;z-index:2;display:flex;flex-direction:column;align-items:flex-start;gap:.35em;width:auto;max-width:44%;box-sizing:border-box;margin:0;padding:.5em .85em;border-radius:.4em;background:rgba(0,0,0,.3);font-size:.95em;line-height:1.35;text-align:left}
.ongoing-dates__item{display:inline-flex;flex-wrap:wrap;align-items:baseline;gap:.35em;max-width:100%}
.ongoing-dates__label{opacity:.6;white-space:nowrap}
.ongoing-dates__value{font-weight:600;opacity:.95}
.ongoing-dates__item--next .ongoing-dates__value{color:#e8b923}
body.light--version .ongoing-dates{background:rgba(0,0,0,.08)}
body.light--version .ongoing-dates__item--next .ongoing-dates__value{color:#9a6b00}
@media screen and (max-width:767px){
.full-start-new__right.ongoing-right .full-start-new__title{padding-right:0}
.ongoing-dates{position:static;width:auto;max-width:100%;margin:.5em 0 .6em;gap:.25em;font-size:.9em;padding:.45em .65em}
}
`;

    /* ---------- настройки ---------- */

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

    function showNumbers() {
        return fieldBool(STORAGE_NUMBERS, true);
    }

    function showDays() {
        return fieldBool(STORAGE_DAYS, true);
    }

    /* ---------- даты ---------- */

    function pad2(value) {
        return (value < 10 ? '0' : '') + value;
    }

    function parseAirDate(value) {
        if (typeof value !== 'string') return null;

        var match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.replace(/^\s+|\s+$/g, ''));

        if (!match) return null;

        var year = parseInt(match[1], 10);
        var month = parseInt(match[2], 10);
        var day = parseInt(match[3], 10);
        var date = new Date(year, month - 1, day);

        if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;

        return date;
    }

    function formatAirDate(value) {
        var date = parseAirDate(value);

        if (!date) return '';

        return pad2(date.getDate()) + '.' + pad2(date.getMonth() + 1) + '.' + date.getFullYear();
    }

    function daysUntil(value) {
        var target = parseAirDate(value);

        if (!target) return null;

        var now = new Date();
        var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
    }

    function plural(number, one, few, many) {
        var n10 = number % 10;
        var n100 = number % 100;

        if (n10 === 1 && n100 !== 11) return one;
        if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;

        return many;
    }

    function daysLabel(days) {
        if (days === null) return '';

        if (days === 0) return 'сегодня';
        if (days === 1) return 'завтра';
        if (days > 1) return days + ' ' + plural(days, 'день', 'дня', 'дней');

        return '';
    }

    function episodeLabel(episode) {
        if (!episode) return '';

        var season = episode.season_number;
        var number = episode.episode_number;
        var hasSeason = season !== undefined && season !== null;
        var hasNumber = number !== undefined && number !== null;

        if (hasSeason && hasNumber) return 'S' + season + 'E' + number;
        if (hasNumber) return 'E' + number;
        if (hasSeason) return 'S' + season;

        return '';
    }

    /* ---------- карточка ---------- */

    var ONGOING_STATUS = {
        'returning series': true,
        'in production': true,
        'planned': true
    };

    function isSeries(movie, object) {
        if (!movie) return false;

        if (object && object.method === 'tv') return true;
        if (object && object.method === 'movie') return false;

        return movie.number_of_seasons !== undefined ||
            movie.first_air_date !== undefined ||
            Boolean(movie.name && !movie.title);
    }

    function isOngoing(movie) {
        if (!movie) return false;
        if (movie.in_production === true || movie.in_production === 'true') return true;

        var status = String(movie.status || '').replace(/^\s+|\s+$/g, '').toLowerCase();

        return Boolean(ONGOING_STATUS[status]);
    }

    function buildItem(label, value, isNext) {
        var item = $('<span class="ongoing-dates__item"></span>');

        if (isNext) item.addClass('ongoing-dates__item--next');

        item.append($('<span class="ongoing-dates__label"></span>').text(label));
        item.append($('<span class="ongoing-dates__value"></span>').text(value));

        return item;
    }

    function buildDates(movie) {
        var last = movie.last_episode_to_air || null;
        var next = movie.next_episode_to_air || null;
        var lastDateValue = (last && last.air_date) || movie.last_air_date || '';
        var nextDateValue = (next && next.air_date) || '';
        var lastDate = formatAirDate(lastDateValue);
        var nextDate = formatAirDate(nextDateValue);
        var numbers = showNumbers();
        var box = $('<div class="ongoing-dates"></div>');

        // Последняя вышедшая серия
        if (lastDate || last) {
            var lastParts = [];

            if (lastDate) lastParts.push(lastDate);
            if (numbers) {
                var lastEp = episodeLabel(last);
                if (lastEp) lastParts.push(lastEp);
            }

            box.append(buildItem('Последняя:', lastParts.length ? lastParts.join(' · ') : 'дата не объявлена', false));
        } else {
            box.append(buildItem('Последняя:', 'ещё не выходила', false));
        }

        // Следующая серия
        if (nextDate) {
            var nextParts = [nextDate];

            if (numbers) {
                var nextEp = episodeLabel(next);
                if (nextEp) nextParts.push(nextEp);
            }

            if (showDays()) {
                var days = daysUntil(nextDateValue);

                if (days !== null) {
                    if (days >= 0) nextParts.push(daysLabel(days));
                    else nextParts.push('ожидается');
                }
            }

            box.append(buildItem('Следующая:', nextParts.join(' · '), true));
        } else {
            box.append(buildItem('Следующая:', 'дата не объявлена', true));
        }

        return box;
    }

    function translatedLabel(key) {
        try {
            if (Lampa.Lang && typeof Lampa.Lang.translate === 'function') {
                var value = Lampa.Lang.translate(key);

                if (value && value !== key) return String(value);
            }
        } catch (e) {}

        return '';
    }

    function isNativeNextText(text) {
        var raw = String(text || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');

        if (!raw) return false;

        var nextLabel = translatedLabel('full_next_episode');
        var daysLabel = translatedLabel('full_episode_days_left');

        if (nextLabel && raw.indexOf(nextLabel) === 0) return true;
        if (daysLabel && raw.indexOf(daysLabel) >= 0) return true;

        // Запасной вариант, если перевод недоступен.
        return /^(следующая|наступна|следващ|next|suivant|siguiente|następny|další|următorul|kita)\s*:/i.test(raw) && raw.indexOf('/') >= 0;
    }

    function removeNativeNext(details) {
        if (!details || !details.length) return;

        var targets = [];

        details.children('span').each(function () {
            var span = $(this);

            if (span.hasClass('full-start-new__split')) return;
            if (isNativeNextText(span.text())) targets.push(span);
        });

        for (var i = 0; i < targets.length; i++) {
            var target = targets[i];
            var nextSplit = target.next('.full-start-new__split');
            var prevSplit = target.prev('.full-start-new__split');

            target.remove();

            if (nextSplit.length) nextSplit.remove();
            else if (prevSplit.length) prevSplit.remove();
        }
    }

    function addOngoingInfo(event) {
        if (!event || event.type !== 'complite') return;
        if (!isEnabled()) return;

        var movie = event.data && event.data.movie;

        if (!movie) return;

        var object = event.object || {};

        if (!isSeries(movie, object) || !isOngoing(movie)) return;

        var body = event.body;

        if (!body || !body.length) {
            try {
                body = object.activity && object.activity.render ? object.activity.render() : null;
            } catch (e) {
                body = null;
            }
        }

        if (!body || !body.length) return;

        if (body.find('.ongoing-dates').length) return;

        var details = body.find('.full-start-new__details').first();
        var anchor = details.length ? details : body.find('.full-start-new__rate-line').first();

        if (!anchor.length) return;

        var right = anchor.closest('.full-start-new__right');

        if (right.length) right.addClass('ongoing-right');

        var dates = buildDates(movie);

        anchor.after(dates);

        removeNativeNext(details);
    }

    /* ---------- настройки (регистрация) ---------- */

    function buildSettingsParams() {
        if (typeof Lampa.SettingsApi.removeParams === 'function') {
            Lampa.SettingsApi.removeParams(COMPONENT);
        }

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
                description: 'Показывать даты последней и следующей серии в карточках онгоинг-сериалов'
            },
            onChange: function () {
                setTimeout(function () {
                    buildSettingsParams();

                    try {
                        if (Lampa.Settings && typeof Lampa.Settings.update === 'function' &&
                            Lampa.Controller && Lampa.Controller.enabled().name === 'settings_component') {
                            Lampa.Settings.update();
                        }
                    } catch (e) {}
                }, 50);
            }
        });

        if (!isEnabled()) return;

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: STORAGE_NUMBERS,
                type: 'trigger',
                values: '',
                default: true
            },
            field: {
                name: 'Номера сезона и серии',
                description: 'Показывать обозначение вроде S2E10 рядом с датой'
            }
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: STORAGE_DAYS,
                type: 'trigger',
                values: '',
                default: true
            },
            field: {
                name: 'Дни до следующей серии',
                description: 'Добавлять к дате следующей серии «через 5 дней» и т.п.'
            }
        });
    }

    function addSettings() {
        if (window.ongoing_settings_ready) return;
        window.ongoing_settings_ready = true;

        Lampa.SettingsApi.addComponent({
            component: COMPONENT,
            icon: ICON,
            name: PLUGIN_NAME
        });

        buildSettingsParams();
    }

    function addCss() {
        if (document.getElementById('ongoing-style')) return;

        var style = document.createElement('style');

        style.id = 'ongoing-style';
        style.type = 'text/css';
        style.appendChild(document.createTextNode(CSS));
        document.head.appendChild(style);
    }

    /* ---------- запуск ---------- */

    var inited = false;

    function init() {
        if (inited) return;
        inited = true;
        window.ongoing_inited = true;

        addCss();
        addSettings();

        try {
            if (Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
                Lampa.Listener.follow('full', addOngoingInfo);
            }
        } catch (e) {
            console.error('[lampa-plagin]', PLUGIN_NAME, 'не удалось подписаться на карточку:', e);
        }

        console.log('[lampa-plagin] Онгоинг подключён');
    }

    var bootTries = 0;

    (function boot() {
        if (window.ongoing_inited || window.ongoing_plugin_booted) return;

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
    console.error('[lampa-plagin] Онгоинг не загрузился:', e);
}
