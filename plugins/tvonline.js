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
 * CDN вещателей и MediaVitrina. У MediaVitrina ссылка содержит токен
 * примерно на 7 дней — её обновляет scripts/update-epg.mjs.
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
            url: 'https://edge07d.mediavitrina.ru/hls-livef6/1tv/tracks-v5a1/mono.ts.m3u8?token=v2.QM4CEAbuyW7R_yFCWzSwhfLoVL5B8WSM4E7ylBFbpMY.oA535T0M_1P8Gd_SVBKU6_he7NSWGxnSL63PFsDovVc.1796680298.95e8c45d99cce0796d0fb6bdf84dfcff'
        },
        {
            id: 'Russia1.ru', name: 'Россия 1', quality: '1080p',
            logo: 'https://i.imgur.com/Osd2JHL.png',
            url: 'https://edge07r.mediavitrina.ru/hls-livef5/russia1/tracks-v5a1/mono.ts.m3u8?token=v2.28-aj6GTchcqzS2WrzS8Z1LR5wROz5SDWVxF7Jjw-U8.THQdICyB1K01kNj9WbrxaluYW4_-FOOV865HqtB7bQ4.1796680298.cef9d04c6646bcc6370394ccd3e49ed9'
        },
        {
            id: 'Russia24.ru', name: 'Россия 24', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Rossiya-24_Logo.svg/960px-Rossiya-24_Logo.svg.png',
            url: 'https://edge08d.mediavitrina.ru/hls-livef6/russia24/tracks-v5a1/mono.ts.m3u8?token=v2.AovdZGv_a0g7ioyryg_1pycjFl2oqItydgwfeaMM_UA.y_ddLZZAhpwzhscsNfdiQTXJ7do28kC5U7xyrekHIMk.1796680298.13112a0472d71cdd481be28557f42c6c'
        },
        {
            id: 'RussiaK.ru', name: 'Россия К', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/Russia-Cultura.svg/960px-Russia-Cultura.svg.png',
            url: 'https://edge07d.mediavitrina.ru/hls-livef7/russiak/tracks-v5a1/mono.ts.m3u8?token=v2.7tNqQ0yll4qSLZSunxIqX_IQrA_anW9HQYzAmHhhGRY.3Ro9AenwGzyGgB4pRCFssrwaiglR5JJzdAVA7rRvlKY.1796680298.e957d0b258169145bfd92facf2632d8a'
        },
        {
            id: '5Kanal.ru', name: 'Пятый канал', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c0/5-tv_logo_%282023%29.svg/250px-5-tv_logo_%282023%29.svg.png',
            url: 'https://edge08d.mediavitrina.ru/hls-livef7/5tv/tracks-v5a1/mono.ts.m3u8?token=v2.zCW2nS4GLXtsOQUszxH5mcA4YIfIiWfTUPSRFRUHHAU.vb37FZPssn7ZeIp1daEskSemL_mObDr2PB4bzdif4fY.1796680297.389cbdf270a0ad57bf5adb3b1a0d6476'
        },
        {
            id: 'NTV.ru', name: 'НТВ', quality: '1080p',
            logo: 'https://i.imgur.com/9r1BKzK.png',
            url: 'https://edge07r.mediavitrina.ru/hls-livef6/ntv_msk/tracks-v5a1/mono.ts.m3u8?token=v2.i9q_79XVmNTL33ynHNRBBhuC0Ofqd3x2eBf_8MbP54g.yw8rPqmvdwJ524q5OiFzlxmFXb_B6so-K4ecTfq9AaA.1796680298.2348b938464bca3621cebb544e86205d'
        },
        {
            id: 'MatchTV.ru', name: 'Матч ТВ', quality: '1080p',
            logo: '',
            url: 'https://edge07r.mediavitrina.ru/hls-livef5/matchtv/tracks-v5a1/mono.ts.m3u8?token=v2.FwI2S_jetGCdDneZD0do8XXjH0mHU2A_Df0_EHVGSl0.qqvN_AU5v_JxKYTJknhvNbpvJwRl8HDX-lonIkubEhQ.1796680298.9521440f15d2c375a0d7edef9289f7ae'
        },
        {
            id: 'Karusel.ru', name: 'Карусель', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b7/Logo_KARUSEL_2023.png/250px-Logo_KARUSEL_2023.png',
            url: 'https://edge07r.mediavitrina.ru/hls-livef8/karuselhd/tracks-v5a1/mono.ts.m3u8?token=v2.21bYmmlF_6hKOITrJYLov7VMge32dZ616Q1z_-VbinQ.eBGsxhdwCvSDI6iVpzju5MWndloIS-AlhAipEX7N6gY.1796680297.b393017be358757d019e844969b055d2'
        },
        {
            id: 'OTR.ru', name: 'ОТР', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/9/9c/OTR_2025_logo.svg',
            url: 'https://edge03p.mediavitrina.ru/hls-livef5/otr_0/tracks-v5a1/mono.ts.m3u8?token=v2.te33pmZRg039Ul6MNsZDmORl1l62oG-Di6GafLEXIIc.qFhg__eUSzub4G0ZqBZo_rpzIpHTcnoOJvFZNh9pZ5o.1796680297.ebc32e2f5c78c7cd1bad0106608233f7'
        },
        {
            id: 'TVCentr.ru', name: 'ТВ Центр', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/7/72/TV_Tsentr_2013_Logo.svg',
            url: 'https://edge03p.mediavitrina.ru/hls-livef5/tvc/tracks-v5a1/mono.ts.m3u8?token=v2.hxzKm4NYv8cPFP9ULCuznMfucgaumRLo7hjrBOYRRV4.qE6HVw3TCbb8DhkDT-bCGGCZYKRippNA18MWV3cj8U8.1796680297.23677062638f49c336178a200acf31fb'
        },
        {
            id: 'RENTV.ru', name: 'РЕН ТВ', quality: '1080p',
            logo: 'https://i.imgur.com/0Tu5lte.png',
            url: 'https://edge07d.mediavitrina.ru/hls-livef6/ren-tv/tracks-v5a1/mono.ts.m3u8?token=v2.eRIici3uA_Y2CJoupihGDbjVV1Pyel_eqcvzsBhau9Q.dnCzS7rDBE-APwJ4KXk--MA--VFZbKFLLSZhsXhw43g.1796680297.f3476671d5bb012efbea36516bf720e9'
        },
        {
            id: 'Spas.ru', name: 'Спас', quality: '480p',
            logo: '',
            url: 'https://edge03p.mediavitrina.ru/hls-livef5/spas/tracks-v3a1/mono.ts.m3u8?token=v2.K1evvyBr1lnpEwJMTgIKd2AcM6gfoWWDbZoe3aQQ8zk.mvKufDMoehstmbluK73CHJ7SmjKKTuxbUHNSatO6CMU.1796680297.a09d7ceb01ebfe58a1390f15ebc9e8e0'
        },
        {
            id: 'STS.ru', name: 'СТС', quality: '1080p',
            logo: 'https://i.imgur.com/ilUzAeb.png',
            // MediaVitrina (ctc.ru/online): HLS 1080p, AES-128, без DRM.
            // Токен живёт ~7 дней; ссылку обновляет node scripts/update-epg.mjs.
            url: 'https://edge02r.mediavitrina.ru/hls-livef5/ctc/tracks-v5a1/mono.ts.m3u8?token=v2.ShM_sAJGuCb1gN7JjudJixq_j8MgSGwMRTCk5Uy6qm4.EaoAMO6KxFXl9zdjZKrZtNT6bL8IQpFLYZCmtO1uhRY.1796680297.2af2d1259e7d202c6147aaca4c0b5569'
        },
        {
            id: 'Domashniy.ru', name: 'Домашний', quality: '1080p',
            logo: 'https://i.imgur.com/WaLwOyt.jpeg',
            url: 'https://edge03p.mediavitrina.ru/hls-livef5/ctc-dom/tracks-v5a1/mono.ts.m3u8?token=v2.9lGsX_xVNpuPWcX9Kazxfv3pDWR2yw3Dt6K23iE2mgE.8pOhHSE6ZgGORXqEr3RzXq6G0T5H_cQw5fW8GRS8N0s.1796680298.b3c48eabf3e3dbf4d1ab38d49d1d93ea'
        },
        {
            id: 'TV3.ru', name: 'ТВ-3', quality: '1080p',
            logo: 'https://i.imgur.com/JLAvq8O.png',
            url: 'https://edge08d.mediavitrina.ru/hls-livef7/tv3/tracks-v5a1/mono.ts.m3u8?token=v2.kXvnT7sLP5zLTqWxhjquyk1QLVVV2uuNPqZuLWMtO5w.ys17qoWgzxwOjgPs_wbTp7S23EQo-f_5EqFcXO2PyCw.1796680298.14f1f6b865359446f8017e7ef26676f7'
        },
        {
            id: 'Pyatnitsa.ru', name: 'Пятница!', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/%D0%9F%D1%8F%D1%82%D0%BD%D0%B8%D1%86%D0%B0_%28%D1%81_2013%29.svg/250px-%D0%9F%D1%8F%D1%82%D0%BD%D0%B8%D1%86%D0%B0_%28%D1%81_2013%29.svg.png',
            url: 'https://edge08d.mediavitrina.ru/hls-livef7/friday/tracks-v5a1/mono.ts.m3u8?token=v2.tMo9qV92Hp35zDHmmfAaLtQj32QNi33u9q_caPV3Pm4.4CUV_1S8o9nENPjpZoiIg0few14fO7AjhIB9KSFE6aQ.1796680298.1c87f5977dd83684523f66fdbeb1c363'
        },
        {
            id: 'TelekanalZvezda.ru', name: 'Звезда', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Zvezda_logo.svg/250px-Zvezda_logo.svg.png',
            url: 'https://edge04p.mediavitrina.ru/hls-livef8/zvezda0/tracks-v5a1/mono.ts.m3u8?token=v2.8JGiW2cd7oIGZ8zGUvEoReyjsoNRPi4zcoB16mo4mIY.UdzI8ZETynIwMfYLFixggXP3_3n0HO7e8eRamLrvAHk.1796680298.aa4e192f96f6192e04fbd479f46b2f8a'
        },
        {
            id: 'Mir.ru', name: 'Мир', quality: '1080p',
            logo: 'https://i.imgur.com/AqWaJT8.png',
            url: 'http://hls.mirtv.cdnvideo.ru/mirtv-parampublish/mirtv_2500/playlist.m3u8'
        },
        {
            id: 'TNT.ru', name: 'ТНТ', quality: '1080p',
            logo: 'https://i.imgur.com/T4A6rEI.png',
            url: 'https://edge06r.mediavitrina.ru/hls-livef8/tnt/tracks-v5a1/mono.ts.m3u8?token=v2.hRHxu_DNHMDGyDlFWcV0hMzOLI886tdE-A1h9-1416o.xQJQtwBpEelXGVZ14RBsXo3yCke40v-IT5wXyr6iP4s.1796680298.03984764716fac2199861edb3f21b60b'
        },
        {
            id: 'MuzTV.ru', name: 'Муз-ТВ', quality: '1080p',
            logo: 'https://i.imgur.com/BtqrHmz.png',
            url: 'https://edge05p.mediavitrina.ru/hls-livef1/muztv/tracks-v5a1/mono.ts.m3u8?token=v2.BAr8f6OQXKv2sC37f337tW89ODEGYXBPXZVu9wwzES4.bs9E7ZA6MO06j0qQMWhWujeG5N5kzZ6c-HAzHNwvurs.1796680298.c8985d4bf4a0e78abdb6e85926733cf8'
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
