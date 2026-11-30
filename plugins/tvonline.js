/* ========================================================================
 * ТВ онлайн — 20 федеральных каналов
 * файл-источник: src/tvonline.js
 * регистрирует: компонент tvonline, раздел настроек tvonline_settings, кнопка «ТВ онлайн»
 * примечание: по умолчанию выключен; все потоки в московском времени (МСК+0); без M3U и без настройки ссылки
 * ======================================================================== */

try {
/*
 * ТВ онлайн — 20 федеральных каналов по прямым ссылкам.
 *
 * Все потоки идут в московском времени (МСК+0). Источники: официальные
 * CDN вещателей, Smotrim и MediaVitrina. У MediaVitrina ссылка содержит
 * токен примерно на 7 дней — её обновляет scripts/update-epg.mjs.
 *
 * Этот плагин не связан с «Телевидением» и не читает M3U.
 */
(function () {
    'use strict';

    if (!window.Lampa) return;
    if (window.plugin_tvonline_ready) return;

    window.plugin_tvonline_ready = true;

    var PLUGIN_NAME = 'ТВ онлайн';
    var MENU_TITLE = 'ТВ онлайн';
    var SCREEN_TITLE = 'ТВ онлайн';
    var EPG_URL = 'https://gribanovden2024.github.io/lampa-plagin/examples/federal20.xml';
    var EPG_TTL = 15 * 60 * 1000;
    var STORAGE_ENABLED = 'tvonline_enabled';

    var ICONS = {
        tv: '<svg viewBox="0 0 38 36" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="2" y="8" width="34" height="21" rx="3" stroke="currentColor" stroke-width="2.6"/><path d="M9.5 34.5h19" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M13.1 2.4 16.4 6.9M25 2.4l-3.4 4.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
    };

    var CHANNELS = [
        {
            id: 'ChannelOne.ru', name: 'Первый канал', quality: '1080p',
            logo: 'https://i.imgur.com/RUSX0rX.png',
            url: 'https://edge06r.mediavitrina.ru/hls-livef6/1tv/tracks-v5a1/mono.ts.m3u8?token=v2.1OTzLhSUP7sipfRAnrabuPu12R78Ll1UVVlAQyuie2I.9qQFXT6nFx9KlvCj429i2h08fI4OpzRAI6PmXj9jDAw.1796679852.b9a2287597c399b92800568cad94caed'
        },
        {
            id: 'Russia1.ru', name: 'Россия 1', quality: '1080p',
            logo: 'https://i.imgur.com/Osd2JHL.png',
            url: 'https://live.smotrim.ru/vgtrk/0/russia1-hd/index.m3u8'
        },
        {
            id: 'Russia24.ru', name: 'Россия 24', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Rossiya-24_Logo.svg/960px-Rossiya-24_Logo.svg.png',
            url: 'https://live.smotrim.ru/vgtrk/0/russia24-hd/index.m3u8'
        },
        {
            id: 'RussiaK.ru', name: 'Россия К', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/Russia-Cultura.svg/960px-Russia-Cultura.svg.png',
            url: 'https://live.smotrim.ru/vgtrk/0/kultura-hd/index.m3u8'
        },
        {
            id: '5Kanal.ru', name: 'Пятый канал', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c0/5-tv_logo_%282023%29.svg/250px-5-tv_logo_%282023%29.svg.png',
            url: 'https://edge08r.mediavitrina.ru/hls-livef7/5tv/tracks-v5a1/mono.ts.m3u8?token=v2.hDfHxAl0dQf9YaCu8ZhOjsDcSl1NTHVA3coS673WWRE.iS2bac34jHrjBRQJC7UQVCsVdWHyp3ydHVNi3Jlul3A.1796679852.f7c91f6c46300288155bc527202bb7e4'
        },
        {
            id: 'NTV.ru', name: 'НТВ', quality: '1080p',
            logo: 'https://i.imgur.com/9r1BKzK.png',
            url: 'https://cdn.ntv.ru/ntv0_hd/playlist.m3u8'
        },
        {
            id: 'MatchTV.ru', name: 'Матч ТВ', quality: '1080p',
            logo: '',
            url: 'https://edge03p.mediavitrina.ru/hls-livef5/matchtv/tracks-v5a1/mono.ts.m3u8?token=v2.3CaumCqMJFUAYEls2xUT2wJNzVls2I5p58KJHrxVRaM.pJwQAWDcHgVP3emsRzrZWdJUSGo5_RA1Q8db5Yxi0OE.1796679852.cf5fb86129ac24396ebb0e860774647d'
        },
        {
            id: 'Karusel.ru', name: 'Карусель', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b7/Logo_KARUSEL_2023.png/250px-Logo_KARUSEL_2023.png',
            url: 'https://edge01r.mediavitrina.ru/hls-livef8/karuselhd/tracks-v5a1/mono.ts.m3u8?token=v2.MQETlJL6mLjdIHA8Gu-3uwar3gd5B01eYiAKMNWfuqg.gt6sk6-3zPien-pYioWWJ8A_ZPu0Zd-FZ1pyYTDNMco.1796679852.fab41b4017728f12beb7a917d8245712'
        },
        {
            id: 'OTR.ru', name: 'ОТР', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/9/9c/OTR_2025_logo.svg',
            url: 'https://edge03p.mediavitrina.ru/hls-livef5/otr_0/tracks-v5a1/mono.ts.m3u8?token=v2.KLf89vYzDcU2eljuynCEXPNaLupj-M71MmPJx-PHqH0.ZtZwMxRhkV4DDweYsituI_PHFbjxmsHb70Vjh8dSSS0.1796679852.1e9b3b26690dfa5f5a834be8c5884c2a'
        },
        {
            id: 'TVCentr.ru', name: 'ТВ Центр', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/7/72/TV_Tsentr_2013_Logo.svg',
            url: 'https://edge03p.mediavitrina.ru/hls-livef6/tvc/tracks-v5a1/mono.ts.m3u8?token=v2.lHBAOlXqcpjgJQpEKHxw_1iW_V3dR5Y2qWjpnxhsXTA.Kb6rF-8pft0ULBhROIGJm0IsfZQiM_8WjENOwYMg0rQ.1796679852.42922c82fc3d03177478b49bb4fcdf80'
        },
        {
            id: 'RENTV.ru', name: 'РЕН ТВ', quality: '1080p',
            logo: 'https://i.imgur.com/0Tu5lte.png',
            url: 'https://edge06d.mediavitrina.ru/hls-livef6/ren-tv/tracks-v5a1/mono.ts.m3u8?token=v2.UPg2rKnRveJIZlwk1eIMmL0f3FPNpcPmrp40f27ObUk.XbudARdrqg7qnyE2t9PDF62tv1NqXBRzXrqrbtV3Oc8.1796679852.6824b1dcdf2bb79ed7c9372c6811d2cf'
        },
        {
            id: 'Spas.ru', name: 'Спас', quality: '480p',
            logo: '',
            url: 'https://edge03p.mediavitrina.ru/hls-livef6/spas/tracks-v3a1/mono.ts.m3u8?token=v2.jijuZepYb3OgcxweU1vhI0rCs45CI0hoFMxXtnm9kqs.WB31mJq4ZikZEBYpHKWE_dCEvfYF1dsDjh2ASN7MhX8.1796679852.22772896ab529fbe76e50e0ba3737624'
        },
        {
            id: 'STS.ru', name: 'СТС', quality: '1080p',
            logo: 'https://i.imgur.com/ilUzAeb.png',
            // MediaVitrina (ctc.ru/online): HLS 1080p, AES-128, без DRM.
            // Токен живёт ~7 дней; ссылку обновляет node scripts/update-epg.mjs.
            url: 'https://edge02r.mediavitrina.ru/hls-livef6/ctc/tracks-v5a1/mono.ts.m3u8?token=v2.gOaE-RHTl3jKORjNvcAADR_xCXe_sN6xRGk0cMAUZc8.YmqXAbFQtymoSIwdQkc7B50nHKguYInUBnECJMYIjtQ.1796679852.0cb3f06ede745112b0ba0e63259ee9cc'
        },
        {
            id: 'Domashniy.ru', name: 'Домашний', quality: '1080p',
            logo: 'https://i.imgur.com/WaLwOyt.jpeg',
            url: 'https://edge01d.mediavitrina.ru/hls-livef6/ctc-dom/tracks-v5a1/mono.ts.m3u8?token=v2.AUPq-KnyR_UgMJ0a2R8FTOCiybM3S9vdmsWqDCG_omE.DrNjpoyjS1EhvEhWuqC68hkBvaGoESzINjc4qTMzgjs.1796679852.99842722fc462c3e70d0b8fc38357fe1'
        },
        {
            id: 'TV3.ru', name: 'ТВ-3', quality: '1080p',
            logo: 'https://i.imgur.com/JLAvq8O.png',
            url: 'https://edge07d.mediavitrina.ru/hls-livef8/tv3/tracks-v5a1/mono.ts.m3u8?token=v2.925N33Omno5LN3kxRYtuoMqIaZJLp_M233qUgaNyMtE.6kesDue_3MiPHPfrdhUZHVcILsDABrDY7VvsqARJ3zs.1796679853.040a2a22cdc500ecab9f6018edb1a461'
        },
        {
            id: 'Pyatnitsa.ru', name: 'Пятница!', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/%D0%9F%D1%8F%D1%82%D0%BD%D0%B8%D1%86%D0%B0_%28%D1%81_2013%29.svg/250px-%D0%9F%D1%8F%D1%82%D0%BD%D0%B8%D1%86%D0%B0_%28%D1%81_2013%29.svg.png',
            url: 'https://edge01d.mediavitrina.ru/hls-livef7/friday/tracks-v5a1/mono.ts.m3u8?token=v2.dqWx0TPJqdBQgPTAO6nouLVfDvj9hA8pmJog7y9WWVE.islnQIreIEqcvWktxp-QjEsyPmK2_2d-i_ys8tHe1nM.1796679853.b2c31b9ddafb790afaa6e66330555657'
        },
        {
            id: 'TelekanalZvezda.ru', name: 'Звезда', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Zvezda_logo.svg/250px-Zvezda_logo.svg.png',
            url: 'https://edge06d.mediavitrina.ru/hls-livef8/zvezda0/tracks-v5a1/mono.ts.m3u8?token=v2.VgEeFcFxr8tTBbY3J2aqjB0w1XJbCpGcjpFHuh2Hc7U.Y_IkhvE3LH3NdR6ZEjzhbqgkJTJVIJxlr7wXq-7GaRo.1796679852.654b73e90c6c0070e34dfd9d3cfb0833'
        },
        {
            id: 'Mir.ru', name: 'Мир', quality: '1080p',
            logo: 'https://i.imgur.com/AqWaJT8.png',
            url: 'http://hls.mirtv.cdnvideo.ru/mirtv-parampublish/mirtv_2500/playlist.m3u8'
        },
        {
            id: 'TNT.ru', name: 'ТНТ', quality: '1080p',
            logo: 'https://i.imgur.com/T4A6rEI.png',
            url: 'https://edge06r.mediavitrina.ru/hls-livef8/tnt/tracks-v5a1/mono.ts.m3u8?token=v2.8Ga1yuhpiRlZzJDneJpYRB9_zfgBJ1OeckSG1OnpTFE.EOlaUDkbfUk8edCRRU7F8Ym34EAI3vxSzwVi7Y3DlSw.1796679853.5316c8d1db9890a5e84466164f14ddab'
        },
        {
            id: 'MuzTV.ru', name: 'Муз-ТВ', quality: '1080p',
            logo: 'https://i.imgur.com/BtqrHmz.png',
            url: 'https://edge02p.mediavitrina.ru/hls-livef2/muztv/tracks-v5a1/mono.ts.m3u8?token=v2.DRkNfJanI8sa4khAhUIAMULEsMOqreY51fMH6z_sCtM.3Q5cslMvR8mi8ezPk27UKVe9b5Vw4gcR2FOJMJTe4qQ.1796679852.54ef808ec5eb01243cf57aae7eee7d95'
        }
    ];

    var memory = {
        epg: null,
        loaded: 0
    };

    var CSS = `
.tvo{position:relative;box-sizing:border-box;padding:1.6em 2.2em 1.2em 1.5em;overflow:hidden;line-height:1.3;display:flex;flex-direction:column}
.tvo *{box-sizing:border-box}
.tvo__head{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:1.1em;flex-shrink:0}
.tvo__title{font-size:2em;font-weight:300}
.tvo__count{font-size:1em;opacity:.5}
.tvo__body{position:relative;flex:1;min-height:0}
.tvo__scroll{height:100%}
.tvo__scroll .scroll__content{padding:.2em .45em 1.2em}
.tvo-row{position:relative;display:flex;align-items:center;gap:1.1em;padding:.65em .9em;margin-bottom:.55em;border-radius:.6em;background:rgba(255,255,255,.045);cursor:pointer}
.tvo-row__logo{width:5.5em;height:3.1em;flex-shrink:0;border-radius:.4em;background:#2c2c2c;display:flex;align-items:center;justify-content:center;padding:.35em;overflow:hidden}
.tvo-row__logo img{max-width:100%;max-height:100%;object-fit:contain}
.tvo-row__code{font-size:1.15em;font-weight:900;text-align:center;white-space:nowrap}
.tvo-row__body{flex:1;min-width:0}
.tvo-row__top{display:flex;align-items:baseline;gap:.6em}
.tvo-row__name{font-size:1.08em;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tvo-row__quality{font-size:.7em;letter-spacing:.05em;text-transform:uppercase;opacity:.55;flex-shrink:0}
.tvo-row__now,.tvo-row__next{display:flex;align-items:baseline;gap:.55em;min-width:0}
.tvo-row__now{margin-top:.2em;font-size:.98em}
.tvo-row__next{margin-top:.18em;font-size:.86em;opacity:.55}
.tvo-row__label{flex-shrink:0;width:3.9em;font-size:.7em;letter-spacing:.06em;text-transform:uppercase;opacity:.7}
.tvo-row__time{flex-shrink:0;opacity:.7;font-variant-numeric:tabular-nums}
.tvo-row__title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tvo-row__bar{height:2px;margin-top:.4em;background:rgba(255,255,255,.12);border-radius:1em;overflow:hidden}
.tvo-row__bar i{display:block;height:100%;width:0;background:#fff;border-radius:1em;transition:width .3s}
.tvo-row.focus{background:rgba(255,255,255,.16)}
.tvo-row.focus::after{content:'';position:absolute;left:-.22em;top:-.22em;right:-.22em;bottom:-.22em;border:.18em solid #fff;border-radius:.8em;pointer-events:none;z-index:3}
.tvo-empty{position:absolute;left:0;top:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:2em;opacity:.6}
.tvo-empty.hide{display:none}
@media screen and (max-width:767px){
.tvo{padding:1.2em 1em 1em}
.tvo-row{gap:.7em;padding:.5em .6em}
.tvo-row__logo{width:4.2em;height:2.4em}
.tvo-row__label{width:auto;font-size:.64em}
}
body.light--version .tvo-row{background:rgba(0,0,0,.05)}
body.light--version .tvo-row.focus{background:rgba(0,0,0,.1)}
body.light--version .tvo-row__logo{background:#dcdcdc}
body.light--version .tvo-row__bar{background:rgba(0,0,0,.14)}
body.light--version .tvo-row__bar i{background:#111}
`;

    function trim(value) {
        return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
    }

    function isEnabled() {
        return String(Lampa.Storage.get(STORAGE_ENABLED, false)) === 'true';
    }

    function pad(value) {
        return value < 10 ? '0' + value : String(value);
    }

    function timeHHMM(timestamp) {
        var date = new Date(timestamp);
        return pad(date.getHours()) + ':' + pad(date.getMinutes());
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function channelCode(name) {
        var clean = trim(name)
            .replace(/\((hd|fhd|uhd|4k|sd)\)/ig, '')
            .replace(/\b(hd|fhd|uhd|4k|sd)\b/ig, '')
            .replace(/\s+/g, ' ')
            .replace(/^\s+|\s+$/g, '');
        var words = clean.split(/\s+/).filter(Boolean);

        if (words.length > 1) {
            var code = '';
            for (var i = 0; i < words.length && code.length < 3; i++) code += words[i].charAt(0);
            return code.toUpperCase();
        }

        return clean.substr(0, 3).toUpperCase();
    }

    function decodeXml(value) {
        return String(value == null ? '' : value)
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
            .replace(/<[^>]+>/g, '')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;|&apos;/g, "'")
            .replace(/&amp;/g, '&')
            .replace(/\s+/g, ' ')
            .replace(/^\s+|\s+$/g, '');
    }

    function attr(block, name) {
        var match = new RegExp(name + '\\s*=\\s*"([^"]*)"', 'i').exec(block) ||
            new RegExp(name + "\\s*=\\s*'([^']*)'", 'i').exec(block);
        return match ? match[1] : '';
    }

    function parseTime(value) {
        var match = String(value || '').match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4})?/);
        if (!match) return 0;

        var utc = Date.UTC(+match[1], +match[2] - 1, +match[3], +match[4], +match[5], +(match[6] || 0));

        if (match[7]) {
            var sign = match[7].charAt(0) === '-' ? -1 : 1;
            return utc - sign * (parseInt(match[7].substr(1, 2), 10) * 60 + parseInt(match[7].substr(3, 2), 10)) * 60000;
        }

        return new Date(+match[1], +match[2] - 1, +match[3], +match[4], +match[5], +(match[6] || 0)).getTime();
    }

    function parseEpg(text) {
        var map = {};
        var re = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/gi;
        var match;

        while ((match = re.exec(text))) {
            var channel = attr(match[1], 'channel');
            var start = parseTime(attr(match[1], 'start'));
            var stop = parseTime(attr(match[1], 'stop'));
            var titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(match[2]);
            var title = titleMatch ? decodeXml(titleMatch[1]) : '';

            if (!channel || !start || !stop || stop <= start || !title) continue;

            (map[channel] = map[channel] || []).push({
                start: start,
                stop: stop,
                title: title
            });
        }

        Object.keys(map).forEach(function (id) {
            map[id].sort(function (a, b) { return a.start - b.start; });
        });

        return map;
    }

    function loadEpg(callback) {
        if (memory.epg && Date.now() - memory.loaded < EPG_TTL) {
            callback();
            return;
        }

        var network = new Lampa.Reguest();
        network.timeout(30000);
        network.native(EPG_URL, function (text) {
            network.clear();
            try {
                memory.epg = parseEpg(text);
                memory.loaded = Date.now();
            } catch (e) {
                memory.epg = {};
            }
            callback();
        }, function () {
            network.clear();
            memory.epg = {};
            callback();
        }, false, { dataType: 'text' });
    }

    function programsFor(channel) {
        return memory.epg ? memory.epg[channel.id] || null : null;
    }

    function programAt(channel, time) {
        var programs = programsFor(channel);
        if (!programs) return null;
        for (var i = 0; i < programs.length; i++) {
            if (time >= programs[i].start && time < programs[i].stop) return programs[i];
        }
        return null;
    }

    function nextAt(channel, current) {
        var programs = programsFor(channel);
        if (!programs || !programs.length) return null;
        if (current) {
            var index = programs.indexOf(current);
            if (index >= 0) return programs[index + 1] || null;
        }
        var now = Date.now();
        for (var i = 0; i < programs.length; i++) {
            if (programs[i].start > now) return programs[i];
        }
        return null;
    }

    function percent(program, time) {
        var total = program.stop - program.start;
        return total > 0 ? Math.max(0, Math.min(100, (time - program.start) / total * 100)) : 0;
    }

    function Component(object) {
        var self = this;
        var root = $('<div class="tvo layer--wheight"></div>');
        var body = null;
        var scroll = null;
        var rows = [];
        var lastFocus = null;
        var initialized = false;
        var destroyed = false;
        var timer = null;

        function build() {
            root.html(
                '<div class="tvo__head">' +
                    '<div class="tvo__title">ТВ онлайн</div>' +
                    '<div class="tvo__count">' + CHANNELS.length + ' каналов</div>' +
                '</div>' +
                '<div class="tvo__body">' +
                    '<div class="tvo-empty hide">Загрузка программы передач…</div>' +
                '</div>'
            );

            body = root.find('.tvo__body');

            scroll = new Lampa.Scroll({ over: true });
            scroll.render().addClass('tvo__scroll').appendTo(body);

            renderRows();
        }

        function renderRows() {
            scroll.clear();
            rows = [];

            CHANNELS.forEach(function (channel) {
                var row = $(
                    '<div class="tvo-row selector">' +
                        '<div class="tvo-row__logo"></div>' +
                        '<div class="tvo-row__body">' +
                            '<div class="tvo-row__top">' +
                                '<div class="tvo-row__name"></div>' +
                                '<div class="tvo-row__quality"></div>' +
                            '</div>' +
                            '<div class="tvo-row__now">' +
                                '<span class="tvo-row__label">Сейчас</span>' +
                                '<span class="tvo-row__time"></span>' +
                                '<span class="tvo-row__title"></span>' +
                            '</div>' +
                            '<div class="tvo-row__bar"><i></i></div>' +
                            '<div class="tvo-row__next">' +
                                '<span class="tvo-row__label">Далее</span>' +
                                '<span class="tvo-row__time"></span>' +
                                '<span class="tvo-row__title"></span>' +
                            '</div>' +
                        '</div>' +
                    '</div>'
                );

                row.find('.tvo-row__name').text(channel.name);
                row.find('.tvo-row__quality').text(channel.quality);

                fillLogo(row.find('.tvo-row__logo'), channel);

                var entry = {
                    element: row,
                    channel: channel,
                    nowTime: row.find('.tvo-row__now .tvo-row__time'),
                    nowTitle: row.find('.tvo-row__now .tvo-row__title'),
                    nextTime: row.find('.tvo-row__next .tvo-row__time'),
                    nextTitle: row.find('.tvo-row__next .tvo-row__title'),
                    bar: row.find('.tvo-row__bar i')
                };

                updateRow(entry);

                row.on('hover:focus', function () {
                    lastFocus = row[0];
                    scroll.update(row);
                });

                row.on('hover:enter', function () {
                    play(channel);
                });

                rows.push(entry);
                scroll.append(row);
            });
        }

        function fillLogo(box, channel) {
            function code() {
                box.html('<div class="tvo-row__code">' + escapeHtml(channelCode(channel.name)) + '</div>');
            }

            if (!channel.logo) {
                code();
                return;
            }

            var img = $('<img alt="">');
            img.on('error', function () {
                img.remove();
                code();
            });
            box.append(img);
            img.attr('src', channel.logo);
        }

        function updateRow(entry) {
            var now = Date.now();
            var current = programAt(entry.channel, now);
            var next = nextAt(entry.channel, current);

            if (current) {
                entry.nowTime.text(timeHHMM(current.start) + '–' + timeHHMM(current.stop));
                entry.nowTitle.text(current.title);
                entry.bar.css('width', percent(current, now) + '%');
            } else {
                entry.nowTime.text('');
                entry.nowTitle.text(entry.channel.name);
                entry.bar.css('width', '0%');
            }

            if (next) {
                entry.nextTime.text(timeHHMM(next.start));
                entry.nextTitle.text(next.title);
            } else {
                entry.nextTime.text('');
                entry.nextTitle.text(memory.epg ? 'Нет данных' : 'Загрузка программы…');
            }
        }

        function updateRows() {
            rows.forEach(updateRow);
        }

        function play(channel) {
            var index = CHANNELS.indexOf(channel);

            if (!Lampa.Player || typeof Lampa.Player.iptv !== 'function') {
                if (Lampa.Player && Lampa.Player.play) {
                    Lampa.Player.play({ title: channel.name, url: channel.url });
                }
                return;
            }

            function prepare(position) {
                var source = CHANNELS[position];
                if (!source) return null;

                var prepared = {
                    name: source.name,
                    group: 'ТВ онлайн',
                    logo: source.logo || '',
                    url: source.url,
                    tvgId: source.id,
                    icons: []
                };

                var programs = programsFor(source);
                var programIndex = 0;

                if (programs && programs.length) {
                    var now = Date.now();
                    for (var i = 0; i < programs.length; i++) {
                        if (now >= programs[i].start && now < programs[i].stop) {
                            programIndex = i;
                            break;
                        }
                    }
                }

                if (Lampa.Player.programReady) {
                    setTimeout(function () {
                        Lampa.Player.programReady({
                            channel: prepared,
                            position: programIndex,
                            total: programs ? programs.length : 0
                        });
                    }, 20);
                }

                return prepared;
            }

            Lampa.Player.iptv({
                position: index,
                total: CHANNELS.length,
                url: channel.url,
                title: channel.name,
                onGetChannel: prepare,
                onGetProgram: function (playerChannel, position, container) {
                    var box = $(container);
                    box.empty();

                    var programs = memory.epg ? memory.epg[playerChannel.tvgId || ''] || null : null;

                    if (!programs) {
                        box.append('<div class="player-panel-iptv-item__prog-load">Нет программы передач</div>');
                        return;
                    }

                    var now = Date.now();
                    programs.slice(position, position + 3).forEach(function (program) {
                        var active = now >= program.start && now < program.stop;
                        var item = $('<div class="player-panel-iptv-item__prog-item"><span></span></div>');

                        item.find('span').text(
                            timeHHMM(program.start) + (active ? ' - ' + timeHHMM(program.stop) : '') + '   ' + program.title
                        );

                        if (active) {
                            item.addClass('watch');
                            item.append(
                                '<div class="player-panel-iptv-item__prog-timeline">' +
                                    '<div style="width:' + percent(program, now) + '%"></div>' +
                                '</div>'
                            );
                        }

                        box.append(item);
                    });
                }
            });
        }

        this.create = function () {
            build();
            return root;
        };

        this.initialize = function () {
            if (initialized) return;

            initialized = true;

            if (this.activity) this.activity.loader(true);

            loadEpg(function () {
                if (destroyed) return;

                updateRows();

                if (self.activity) self.activity.loader(false);
            });

            timer = setInterval(function () {
                if (!destroyed) updateRows();
            }, 30000);
        };

        this.start = function () {
            if (destroyed) return;

            Lampa.Layer.update(root);

            this.initialize();

            Lampa.Controller.add('content', {
                invisible: true,
                toggle: function () {
                    Lampa.Controller.collectionSet(root[0]);
                    Lampa.Controller.collectionFocus(lastFocus || false, root[0]);
                },
                left: function () {
                    Lampa.Controller.toggle('menu');
                },
                up: function () {
                    if (Navigator.canmove('up')) Navigator.move('up');
                    else Lampa.Controller.toggle('head');
                },
                down: function () {
                    if (Navigator.canmove('down')) Navigator.move('down');
                },
                back: function () {
                    Lampa.Activity.backward();
                }
            });

            Lampa.Controller.toggle('content');

            if (!lastFocus && rows.length) {
                Lampa.Controller.focus(rows[0].element[0]);
            }
        };

        this.render = function () {
            return root;
        };

        this.destroy = function () {
            destroyed = true;
            clearInterval(timer);
            if (scroll) scroll.destroy();
            root.remove();
        };
    }

    function addMenuButton() {
        if (window.tvonline_menu_button) return;

        var button = $(
            '<li class="menu__item selector" data-action="tvonline">' +
                '<div class="menu__ico">' + ICONS.tv + '</div>' +
                '<div class="menu__text">' + MENU_TITLE + '</div>' +
            '</li>'
        );

        button.on('hover:enter', function () {
            Lampa.Activity.push({
                url: '',
                title: SCREEN_TITLE,
                component: 'tvonline',
                page: 1
            });
        });

        $('.menu .menu__list').eq(0).append(button);
        window.tvonline_menu_button = button;
    }

    function removeMenuButton() {
        if (!window.tvonline_menu_button) return;
        window.tvonline_menu_button.remove();
        window.tvonline_menu_button = null;
    }

    function syncMenu() {
        if (isEnabled()) addMenuButton();
        else removeMenuButton();
    }

    function addSettings() {
        if (window.tvonline_settings_ready) return;
        window.tvonline_settings_ready = true;

        Lampa.SettingsApi.addComponent({
            component: 'tvonline_settings',
            icon: ICONS.tv,
            name: PLUGIN_NAME
        });

        Lampa.SettingsApi.addParam({
            component: 'tvonline_settings',
            param: {
                name: STORAGE_ENABLED,
                type: 'trigger',
                values: '',
                default: false
            },
            field: {
                name: 'Включить',
                description: 'Показывает раздел «ТВ онлайн» в левом меню'
            },
            onChange: function () {
                syncMenu();
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'tvonline_settings',
            param: { type: 'static' },
            field: {
                name: '20 федеральных каналов',
                description: 'Все потоки в московском времени (МСК+0)'
            }
        });
    }

    function injectStyle() {
        if (document.getElementById('tvonline-plugin-style')) return;
        var style = document.createElement('style');
        style.id = 'tvonline-plugin-style';
        style.type = 'text/css';
        style.appendChild(document.createTextNode(CSS));
        document.head.appendChild(style);
    }

    function init() {
        injectStyle();

        if (!Lampa.Component.get('tvonline')) {
            Lampa.Component.add('tvonline', Component);
        }

        addSettings();
        syncMenu();
    }

    if (window.appready) init();
    else {
        Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') init();
        });
    }
})();
} catch (e) {
    console.error('[lampa-plagin] ТВ онлайн — 20 федеральных каналов не загрузился:', e);
}
