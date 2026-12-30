/* ========================================================================
 * ТВ онлайн — федеральные и дополнительные каналы
 * регистрирует: компонент tvonline, раздел настроек tvonline_settings, кнопка «ТВ онлайн»
 * примечание: по умолчанию выключен; 27 каналов (20 федеральных + 7 дополнительных); все потоки в МСК+0
 * ======================================================================== */

try {
/*
 * ТВ онлайн — 27 каналов: 20 федеральных и 7 дополнительных MediaVitrina.
 *
 * На странице показываются все каналы сразу: 20 федеральных, а также
 * Че, СТС Love, 78, Известия, Солнце, Ю, Суббота.
 *
 * Все потоки идут в московском времени (МСК+0). Источники: официальные
 * CDN вещателей и MediaVitrina. У MediaVitrina ссылка содержит токен
 * примерно на 7 дней — её обновляет scripts/update-epg.mjs.
 *
 * Плагин не читает M3U: каналы и потоки заданы в коде, программа — в epg.xml.
 */
(function () {
    'use strict';

    if (!window.Lampa) return;
    if (window.plugin_tvonline_ready) return;

    window.plugin_tvonline_ready = true;

    var PLUGIN_NAME = 'ТВ онлайн';
    var MENU_TITLE = 'ТВ онлайн';
    var SCREEN_TITLE = 'ТВ онлайн';
    var EPG_URL = 'https://gribanovden2024.github.io/lampa-plagin/data/epg.xml';
    var EPG_TTL = 15 * 60 * 1000;
    var STORAGE_ENABLED = 'tvonline_enabled';
    var NEXT_COUNT = 3;
    var ORDER_KEY = 'tvonline_order';

    var ICONS = {
        tv: '<svg viewBox="0 0 38 36" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="2" y="8" width="34" height="21" rx="3" stroke="currentColor" stroke-width="2.6"/><path d="M9.5 34.5h19" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M13.1 2.4 16.4 6.9M25 2.4l-3.4 4.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
    };

    var CHANNELS = [
        {
            id: 'ChannelOne.ru', name: 'Первый канал', quality: '1080p',
            logo: 'https://i.imgur.com/RUSX0rX.png',
            url: 'https://edge06d.mediavitrina.ru/hls-livef6/1tv/tracks-v5a1/mono.ts.m3u8?token=v2.VV_JKcF6NMI0esIHiz8Ut7aKznJt0ODazoWxU6YwVm8.eGf9mYVY2oHZxMD-bvcQCZ7YX2Y7p7jTpoQttS1VxMA.1799230793.8e59cf4051cf84aedd2c54148d486b7e'
        },
        {
            id: 'Russia1.ru', name: 'Россия 1', quality: '1080p',
            logo: 'https://i.imgur.com/Osd2JHL.png',
            url: 'https://edge08d.mediavitrina.ru/hls-livef6/russia1/tracks-v5a1/mono.ts.m3u8?token=v2.zr7dBTiIEHY83KBEgMLJB_9S0xoKGjMsMmUw_JKDAaQ.Ki4nR-DCKVoH6mku-gOeZQjL9my7_YucgDiGtb7Sgwk.1799230793.897bc1c84b7c1b7761b77930cb61cddf'
        },
        {
            id: 'Russia24.ru', name: 'Россия 24', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Rossiya-24_Logo.svg/960px-Rossiya-24_Logo.svg.png',
            url: 'https://edge04p.mediavitrina.ru/hls-livef5/russia24/tracks-v5a1/mono.ts.m3u8?token=v2.RpB-tFNTvEeki1RIT52smhVvvF3wZ3aC0Rohorqpp-s.a9mbQVXXCeOJBpN4oURZJsYWJShZymrq8BIEPbiP9k0.1799230793.b1cadfbaabe0b00f3b282a606a461a5a'
        },
        {
            id: 'RussiaK.ru', name: 'Россия К', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/Russia-Cultura.svg/960px-Russia-Cultura.svg.png',
            url: 'https://edge03p.mediavitrina.ru/hls-livef8/russiak/tracks-v5a1/mono.ts.m3u8?token=v2.FISV-uHn9WO2EP4rls5sz6Yi7rt8cVyzsOugzjMMDYQ.-d0je2-p5qcm43eIKmRknuLKjnHqux6BPl6BquezF6g.1799230793.17ec24810d9a903acb55ab29daa2ea1f'
        },
        {
            id: '5Kanal.ru', name: 'Пятый канал', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c0/5-tv_logo_%282023%29.svg/250px-5-tv_logo_%282023%29.svg.png',
            url: 'https://edge02r.mediavitrina.ru/hls-livef7/5tv/tracks-v5a1/mono.ts.m3u8?token=v2.FEDy3yyu11W8afgxu4rl2Lxr0f_vYhMLWdqunDlPZKQ.ni16VsALjid2-6mXsk2b57hlRSKyrc5y1ZnWRRo5U_Q.1799230793.f210121d3934c5a067f65918829a733d'
        },
        {
            id: 'NTV.ru', name: 'НТВ', quality: '1080p',
            logo: 'https://i.imgur.com/9r1BKzK.png',
            url: 'https://edge04p.mediavitrina.ru/hls-livef6/ntv_msk/tracks-v5a1/mono.ts.m3u8?token=v2.mLsIDId34BK6OghkzMg7Pv3oOroS2jEAk-UROX9Sb14.lSgs1UnteFt0K0L9duSFt5SydrOVbZh4vBlRE_U5BU8.1799230793.147f7fefe75197853c49e2b9f1fd46c5'
        },
        {
            id: 'MatchTV.ru', name: 'Матч ТВ', quality: '1080p',
            logo: '',
            url: 'https://edge06d.mediavitrina.ru/hls-livef6/matchtv/tracks-v5a1/mono.ts.m3u8?token=v2.chg-yh8UP8KaNLdkxG9pyyixlRIQ1yqxTtUPA73Jt1Y.JkFBqBU3kakfGs69QfhGE-VfuN7qfpJ-gFN-tuoIG4c.1799230793.f5bb34bd493976717bf7875fa09ab500'
        },
        {
            id: 'Karusel.ru', name: 'Карусель', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b7/Logo_KARUSEL_2023.png/250px-Logo_KARUSEL_2023.png',
            url: 'https://edge02r.mediavitrina.ru/hls-livef8/karuselhd/tracks-v5a1/mono.ts.m3u8?token=v2.pUNHOnKWxQtgFHDuP1inF5Rib1Qc6kGOaRrYVLsaJTQ.SDXtcTs52U1Ny_wEL8bO9_gCdWmkdA3OQIkRax_q6go.1799230793.217c2db6dc93acb11b038fd7ecc9e37a'
        },
        {
            id: 'OTR.ru', name: 'ОТР', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/9/9c/OTR_2025_logo.svg',
            url: 'https://edge06r.mediavitrina.ru/hls-livef5/otr_0/tracks-v5a1/mono.ts.m3u8?token=v2.yNcdiF3LVLhyEdw_rmBGMTD2jOSw8woSy_0qCWO85io.MpROxl8u4a59Xjv6e32CLtXIQg2ubPeUV3vbluyYfWc.1799230793.84ddca223242a9c39a07711960a7f69a'
        },
        {
            id: 'TVCentr.ru', name: 'ТВ Центр', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/7/72/TV_Tsentr_2013_Logo.svg',
            url: 'https://edge03p.mediavitrina.ru/hls-livef6/tvc/tracks-v5a1/mono.ts.m3u8?token=v2.mZ6nFfmuu2HZ5PGN9F3juaYHiHYUE60kS4G_UrAOLv4.UFl4RFXhB_PqeCVjUwu2qd991Bql3L4msRTd0EdL0FQ.1799230793.25339837a51c68589ed137c1bfc3adcf'
        },
        {
            id: 'RENTV.ru', name: 'РЕН ТВ', quality: '1080p',
            logo: 'https://i.imgur.com/0Tu5lte.png',
            url: 'https://edge03p.mediavitrina.ru/hls-livef5/ren-tv/tracks-v5a1/mono.ts.m3u8?token=v2.efmHnepStX77FVX29PYGNVNjV6pjs9eqA8et9ylnYI0.LVCwD1kIEzeIRM4P9nvBy6vd7ybbdpGw-rLb4n3vc-0.1799230793.2007e51a1df6546520f9e136d9ab488b'
        },
        {
            id: 'Spas.ru', name: 'Спас', quality: '480p',
            logo: '',
            url: 'https://edge03p.mediavitrina.ru/hls-livef6/spas/tracks-v3a1/mono.ts.m3u8?token=v2.WBuRbXeAwFhntcT4XPj2f10xjbZts3FUuoKGNbBsbkA._DsLyiKcz3SQgC3pvhwHS1BVtlbZchQlrISMueuGGWM.1799230793.84149a75bf47843b429f26aab8f6cb0c'
        },
        {
            id: 'STS.ru', name: 'СТС', quality: '1080p',
            logo: 'https://i.imgur.com/ilUzAeb.png',
            // MediaVitrina (ctc.ru/online): HLS 1080p, AES-128, без DRM.
            // Токен живёт ~7 дней; ссылку обновляет node scripts/update-epg.mjs.
            url: 'https://edge07d.mediavitrina.ru/hls-livef5/ctc/tracks-v5a1/mono.ts.m3u8?token=v2.WyfS0Wh0AZCHetRkvU_3j7eu3GkXeIyLNhd2dpvycnU.y5H4bfpQ03RXRMbOaXRDUOM4wfMiEGMMmbCyQ5O6VTU.1799230793.5728b760540816301c667fa1e5ee1fbb'
        },
        {
            id: 'Domashniy.ru', name: 'Домашний', quality: '1080p',
            logo: 'https://i.imgur.com/WaLwOyt.jpeg',
            url: 'https://edge07r.mediavitrina.ru/hls-livef6/ctc-dom/tracks-v5a1/mono.ts.m3u8?token=v2.k9fXFoN_8Jajy0j6eHT3w986zoBYOQANCg80ge_ZaYg.PSGYBdbT4sazJ-4BWuzZj6_cMLa0vXLobzyY7vkVxa4.1799230793.230e264430f3ca81255dcb7c4c66874c'
        },
        {
            id: 'TV3.ru', name: 'ТВ-3', quality: '1080p',
            logo: 'https://i.imgur.com/JLAvq8O.png',
            url: 'https://edge06r.mediavitrina.ru/hls-livef7/tv3/tracks-v5a1/mono.ts.m3u8?token=v2.aTjppzE6XbN8PPhQopIhJcWVC2c8UudCmC9S301mVPc.c2uZlUAumMkEDZOIf6T_YzVi14HVtR9-sSmJuIlrCis.1799230793.29ee6f41aabd06ca24288f425d178427'
        },
        {
            id: 'Pyatnitsa.ru', name: 'Пятница!', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/%D0%9F%D1%8F%D1%82%D0%BD%D0%B8%D1%86%D0%B0_%28%D1%81_2013%29.svg/250px-%D0%9F%D1%8F%D1%82%D0%BD%D0%B8%D1%86%D0%B0_%28%D1%81_2013%29.svg.png',
            url: 'https://edge06r.mediavitrina.ru/hls-livef7/friday/tracks-v5a1/mono.ts.m3u8?token=v2.vSSUL8v319SRu5wrMd8Ve1QniHHdT01z9xi6lRoNpZ8.ROW3j09PsAIgfTFn2TB-j98bq2Dkx-NtJmWnlNkvt64.1799230793.51c01954f4ea2aeff330197c3bc704cc'
        },
        {
            id: 'TelekanalZvezda.ru', name: 'Звезда', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Zvezda_logo.svg/250px-Zvezda_logo.svg.png',
            url: 'https://edge07d.mediavitrina.ru/hls-livef7/zvezda0/tracks-v5a1/mono.ts.m3u8?token=v2.0_gkSgjd-YxnZs-rWXwrloW5FF8l7EIjNSJRVp_eMZk.Chbh06T9IFIJqlJVlQO1Do811xs3ojOnVw2hLNHWy6U.1799230793.24d8d93fe8f4189012d70e9a8f3e54e2'
        },
        {
            id: 'Mir.ru', name: 'Мир', quality: '1080p',
            logo: 'https://i.imgur.com/AqWaJT8.png',
            url: 'http://hls.mirtv.cdnvideo.ru/mirtv-parampublish/mirtv_2500/playlist.m3u8'
        },
        {
            id: 'TNT.ru', name: 'ТНТ', quality: '1080p',
            logo: 'https://i.imgur.com/T4A6rEI.png',
            url: 'https://edge01r.mediavitrina.ru/hls-livef7/tnt/tracks-v5a1/mono.ts.m3u8?token=v2.LZSKEcutiZ_b-zQUsrXB4qfZY_Tes3v-MlnanNWuFYY.VsxWunphZW6YeOlICfzU6srLNOtCZu0uqcmBFj7FhPo.1799230793.2c73a6a8b106b4f085425256c78eee70'
        },
        {
            id: 'MuzTV.ru', name: 'Муз-ТВ', quality: '1080p',
            logo: 'https://i.imgur.com/BtqrHmz.png',
            url: 'https://edge05p.mediavitrina.ru/hls-livef1/muztv/tracks-v5a1/mono.ts.m3u8?token=v2.CJ9fIWTvx5yG6A9_ZZX36D-J6Jz8CgpH_RzM6ibu6O8.GgwucsuvJAWypaPOPJ604ytbyM3XpWI5yXG9STX-DxU.1799230793.a84cce4efa6a4ac77a9ac39fe36cdf27'
        },
        {
            id: 'Che.ru', name: 'Че', quality: '480p',
            logo: 'https://i.imgur.com/ZOcDGpB.png',
            url: 'https://edge01r.mediavitrina.ru/hls-livef6/ctc-che/tracks-v3a1/mono.ts.m3u8?token=v2.0byuUHUXvuwrVj2QcC4ITQ1vcyZZYx5kmsgGjdtr_2A.9gd3JT9j9sjqesUdzNDooAeLXWmKR611Y2dZJ6MEE-8.1799230794.50976ba319c9c4bf3ce56746947b01cb'
        },
        {
            id: 'STSLove.ru', name: 'СТС Love', quality: '480p',
            logo: 'https://i.imgur.com/YBVZoDd.png',
            url: 'https://edge02r.mediavitrina.ru/hls-livef6/ctc-love/tracks-v3a1/mono.ts.m3u8?token=v2.BTT7ZAVK5IqMo8Q5SI7uG35IYXy-Ba3VRtIgBXVP8mo.sA4MJWQ41ECCBqm_lW1f4Xk2_VewZi6dBE10zD4JnTc.1799230794.e5036d2774c613d1a0369c4b4dde69d5'
        },
        {
            id: '78.ru', name: '78', quality: '1080p',
            logo: 'https://i.imgur.com/TNpOr8v.png',
            url: 'https://edge07d.mediavitrina.ru/hls-livef5/channel78/tracks-v5a1/mono.ts.m3u8?token=v2.QxsNGtSom_MzxFp8WZZ07Mx9A0LpoExntFHVP-68B7I.ZHmQ0dWQnJYbpOxRgwA9eySpXEBZxBmEWwLkrJf61bw.1799230794.00cc41959eeee80b45eb69f45acf611f'
        },
        {
            id: 'Izvestia.ru', name: 'Известия', quality: '1080p',
            logo: 'https://i.imgur.com/r5HzA6J.png',
            url: 'https://edge04p.mediavitrina.ru/hls-livef8/izvestia/tracks-v5a1/mono.ts.m3u8?token=v2.0Imvpaz0AXqCy-wPMa4A68bJAfwFi8lTCWkxKVeICZ0.COLelYaamIOOW40rLjvkWzN_anUWLfSWaCJHe6RXGCk.1799230794.3119b623f1324546f736d4c8e358c2ef'
        },
        {
            id: 'Solnce.ru', name: 'Солнце', quality: '480p',
            logo: 'https://i.imgur.com/HCefxaK.png',
            url: 'https://edge01r.mediavitrina.ru/hls-livef5/solntse/tracks-v3a1/mono.ts.m3u8?token=v2.0a9RJa7QETTx5Q-Ryr6cL7mYKYGk21zp95lxxrHMi9U.M3ksCGy0h9VRSbR9ghvQ7Z4M8eMW9XEJoa5Vh3qAvuo.1799230794.e5bd67bf6ed6bf5cd22c1c4732378832'
        },
        {
            id: 'Yu.ru', name: 'Ю', quality: '480p',
            logo: 'https://vitrina.tv/assets/images/logos/yu/yu.svg',
            url: 'https://edge03p.mediavitrina.ru/hls-livef5/yu/tracks-v3a1/mono.ts.m3u8?token=v2.04nQ8lLBmCzr9JVkozo8tI2eiwqJTkgm4_bp1nVw4GU.UpvnagWAjWE_a26Qy-UzOFbR1Bayxw0XXnQIQbvkwmo.1799230794.d54c43183c50305f5d345b33ba31bf23'
        },
        {
            id: 'Subbota.ru', name: 'Суббота', quality: '1080p',
            logo: 'https://vitrina.tv/assets/images/logos/subbota/subbota.svg',
            url: 'https://edge01r.mediavitrina.ru/hls-livef8/subbota/tracks-v5a1/mono.ts.m3u8?token=v2.EWiebG2G4g8GYBIpSSDzgjxWXa10b5C6vhieOrGcSDc.nXv6kjOkXX3KvgLtVQg-xdy5r38Cot6SprOJTqXYs6k.1799230794.8b95eb203e093652641580f16579d6b9'
        }
    ];

    var memory = {
        epg: null,
        loaded: 0
    };

    var CSS = `
.tvo{position:relative;box-sizing:border-box;padding:1.6em 2.2em 1.2em 1.5em;overflow:hidden;line-height:1.3;display:flex;flex-direction:column}
.tvo *{box-sizing:border-box}
.tvo__body{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
.tvo__tablehead{flex-shrink:0;padding:.2em .45em 0}
.tvo__scrollbox{flex:1;min-height:0;position:relative}
.tvo__scroll{height:100%}
.tvo__scroll .scroll__content{padding:.5em .45em .5em}
.tvo-row{position:relative;display:grid;grid-template-columns:13em minmax(14em,1.15fr) minmax(12em,1fr) minmax(12em,1fr) minmax(12em,1fr);gap:1em;align-items:center;padding:.42em .7em;margin-bottom:.3em;border-radius:.6em;background:rgba(255,255,255,.045);cursor:pointer}
.tvo-row--head{background:none;cursor:default;margin-bottom:.15em;padding:.15em .7em .4em}
.tvo-row--head .tvo-cell{font-size:.72em;letter-spacing:.08em;text-transform:uppercase;opacity:.45}
.tvo-row--head .tvo-cell--next{grid-column:3 / 6}
.tvo-cell{min-width:0}
.tvo-cell--channel{display:flex;flex-direction:row;align-items:center;gap:.6em;min-width:0}
.tvo-row__logowrap{width:6em;height:2.6em;flex-shrink:0}
.tvo-row__logo{width:100%;height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden}
.tvo-row__logo img{max-width:100%;max-height:100%;object-fit:contain}
.tvo-row__code{font-size:1.2em;font-weight:900;text-align:center;white-space:nowrap}
.tvo-row__text{display:flex;flex-direction:column;justify-content:center;gap:.15em;flex:1;min-width:0}
.tvo-row__name{font-size:.95em;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tvo-row__quality{font-size:.7em;letter-spacing:.05em;text-transform:uppercase;opacity:.5}
.tvo-cell--now{display:flex;flex-direction:column;gap:.22em}
.tvo-row__now-title{font-size:1em;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tvo-row__time{font-size:.82em;opacity:.65;font-variant-numeric:tabular-nums;white-space:nowrap}
.tvo-row__bar{height:3px;background:rgba(255,255,255,.12);border-radius:1em;overflow:hidden}
.tvo-row__bar i{display:block;height:100%;width:0;background:#fff;border-radius:1em}
.tvo-cell--next{display:flex;flex-direction:column;gap:.2em}
.tvo-cell--next .tvo-row__time{font-size:.78em}
.tvo-row__next-title{font-size:.9em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tvo-row__next-empty{opacity:.55}
.tvo-row.focus{background:rgba(255,255,255,.16)}
.tvo-row.focus::after{content:'';position:absolute;left:-.22em;top:-.22em;right:-.22em;bottom:-.22em;border:.18em solid #fff;border-radius:.8em;pointer-events:none;z-index:3}
.tvo-empty{position:absolute;left:0;top:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:2em;opacity:.6}
.tvo-empty.hide{display:none}
.tvo-hint{position:absolute;left:50%;bottom:1.2em;transform:translateX(-50%);padding:.7em 1.2em;border-radius:.6em;background:rgba(0,0,0,.86);border:1px solid rgba(255,255,255,.14);font-size:1em;z-index:6;white-space:nowrap;box-shadow:0 4px 16px rgba(0,0,0,.4)}
.tvo-hint.hide{display:none}
@media screen and (max-width:767px){
.tvo{padding:1.2em 1em 1em}
.tvo-row{gap:.6em;padding:.5em .6em}
.tvo-row__logowrap{width:5em;height:2em}
}
body.light--version .tvo-row{background:rgba(0,0,0,.05)}
body.light--version .tvo-row--head{background:none}
body.light--version .tvo-row.focus{background:rgba(0,0,0,.1)}
body.light--version .tvo-row__bar{background:rgba(0,0,0,.14)}
body.light--version .tvo-row__bar i{background:#111}
`;

    function trim(value) {
        return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
    }

    function isEnabled() {
        return String(Lampa.Storage.get(STORAGE_ENABLED, false)) === 'true';
    }

    function savedOrder() {
        var list = Lampa.Storage.get(ORDER_KEY, []);

        return Array.isArray(list) ? list : [];
    }

    function channelList() {
        var order = savedOrder();

        if (!order.length) return CHANNELS.slice();

        var byId = {};
        CHANNELS.forEach(function (channel) { byId[channel.id] = channel; });

        var result = [];
        order.forEach(function (id) {
            if (byId[id]) result.push(byId[id]);
        });
        CHANNELS.forEach(function (channel) {
            if (result.indexOf(channel) < 0) result.push(channel);
        });

        return result;
    }

    function persistOrder(list) {
        Lampa.Storage.set(ORDER_KEY, list.map(function (channel) { return channel.id; }));
    }

    function moveChannel(list, index, delta) {
        var to = index + delta;

        if (to < 0 || to >= list.length) return false;

        var item = list.splice(index, 1)[0];

        list.splice(to, 0, item);

        return true;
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

    function nextList(channel, count) {
        var programs = programsFor(channel);
        if (!programs || !programs.length) return [];
        var now = Date.now();
        var result = [];
        for (var i = 0; i < programs.length && result.length < count; i++) {
            if (programs[i].start > now) result.push(programs[i]);
        }
        return result;
    }

    function percent(program, time) {
        var total = program.stop - program.start;
        return total > 0 ? Math.max(0, Math.min(100, (time - program.start) / total * 100)) : 0;
    }

    function Component(object) {
        var self = this;
        var root = $('<div class="tvo layer--wheight"></div>');
        var body = null;
        var tableHead = null;
        var scrollBox = null;
        var scroll = null;
        var rows = [];
        var lastFocus = null;
        var initialized = false;
        var destroyed = false;
        var timer = null;
        var channels = channelList();
        var hint = null;
        var moveMode = false;
        var moveChannelObj = null;

        function build() {
            root.html(
                '<div class="tvo__body">' +
                    '<div class="tvo__tablehead"></div>' +
                    '<div class="tvo__scrollbox"></div>' +
                    '<div class="tvo-empty hide">Загрузка программы передач…</div>' +
                '</div>' +
                '<div class="tvo-hint hide">Вверх / вниз — переместить · ОК — сохранить</div>'
            );

            body = root.find('.tvo__body');
            tableHead = root.find('.tvo__tablehead');
            scrollBox = root.find('.tvo__scrollbox');
            hint = root.find('.tvo-hint');

            scroll = new Lampa.Scroll({ over: true });
            scroll.render().addClass('tvo__scroll').appendTo(scrollBox);

            renderRows();
        }

        function renderRows() {
            scroll.clear();
            rows = [];

            tableHead.html(
                '<div class="tvo-row tvo-row--head">' +
                    '<div class="tvo-cell">Канал</div>' +
                    '<div class="tvo-cell">Сейчас</div>' +
                    '<div class="tvo-cell tvo-cell--next">Далее</div>' +
                '</div>'
            );

            channels.forEach(function (channel) {
                var row = $(
                    '<div class="tvo-row selector">' +
                        '<div class="tvo-cell tvo-cell--channel">' +
                            '<div class="tvo-row__logowrap">' +
                                '<div class="tvo-row__logo"></div>' +
                            '</div>' +
                            '<div class="tvo-row__text">' +
                                '<div class="tvo-row__name"></div>' +
                                '<div class="tvo-row__quality"></div>' +
                            '</div>' +
                        '</div>' +
                        '<div class="tvo-cell tvo-cell--now">' +
                            '<div class="tvo-row__now-title"></div>' +
                            '<div class="tvo-row__time"></div>' +
                            '<div class="tvo-row__bar"><i></i></div>' +
                        '</div>' +
                        '<div class="tvo-cell tvo-cell--next"></div>' +
                        '<div class="tvo-cell tvo-cell--next"></div>' +
                        '<div class="tvo-cell tvo-cell--next"></div>' +
                    '</div>'
                );

                row.find('.tvo-row__name').text(channel.name);
                row.find('.tvo-row__quality').text(channel.quality);

                fillLogo(row.find('.tvo-row__logo'), channel);

                var entry = {
                    element: row,
                    channel: channel,
                    nowTime: row.find('.tvo-cell--now .tvo-row__time'),
                    nowTitle: row.find('.tvo-row__now-title'),
                    nextCells: row.find('.tvo-cell--next'),
                    bar: row.find('.tvo-row__bar i')
                };

                updateRow(entry);

                row.on('hover:focus', function () {
                    lastFocus = row[0];
                    scrollRowIntoView(row);
                });

                row.on('hover:enter', function () {
                    if (moveMode) {
                        exitMoveMode();
                        return;
                    }
                    play(channel);
                });

                row.on('hover:long', function () {
                    if (moveMode) return;
                    showRowMenu(channel);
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
            var upcoming = nextList(entry.channel, NEXT_COUNT);

            if (current) {
                entry.nowTime.text(timeHHMM(current.start) + '–' + timeHHMM(current.stop));
                entry.nowTitle.text(current.title);
                entry.bar.css('width', percent(current, now) + '%');
            } else {
                entry.nowTime.text('');
                entry.nowTitle.text(entry.channel.name);
                entry.bar.css('width', '0%');
            }

            entry.nextCells.each(function (i) {
                var cell = $(this);
                var program = upcoming[i];

                if (program) {
                    cell.html(
                        '<div class="tvo-row__time">' + timeHHMM(program.start) + '</div>' +
                        '<div class="tvo-row__next-title">' + escapeHtml(program.title) + '</div>'
                    );
                } else if (i === 0 && !upcoming.length) {
                    cell.html('<div class="tvo-row__next-title tvo-row__next-empty">' +
                        (memory.epg ? 'Нет данных' : 'Загрузка программы…') +
                    '</div>');
                } else {
                    cell.empty();
                }
            });
        }

        function updateRows() {
            rows.forEach(updateRow);
        }

        function scrollRowIntoView(row) {
            var scroller = scroll.render(true);

            if (scroller && typeof scroll.shift === 'function') {
                var sRect = scroller.getBoundingClientRect();
                var rRect = row[0].getBoundingClientRect();
                var margin = 8;
                var delta = 0;

                if (rRect.top < sRect.top + margin) {
                    delta = rRect.top - sRect.top - margin;
                } else if (rRect.bottom > sRect.bottom - margin) {
                    delta = rRect.bottom - sRect.bottom + margin;
                }

                if (delta) scroll.shift(delta);
            } else {
                scroll.update(row);
            }
        }

        function focusChannel(channel) {
            for (var i = 0; i < rows.length; i++) {
                if (rows[i].channel === channel) {
                    lastFocus = rows[i].element[0];
                    scrollRowIntoView(rows[i].element);
                    Lampa.Controller.focus(rows[i].element[0]);
                    return;
                }
            }
        }

        function enterMoveMode(channel) {
            moveMode = true;
            moveChannelObj = channel;
            hint.removeClass('hide');

            setTimeout(function () {
                if (destroyed || !moveMode) return;
                focusChannel(channel);
            }, 30);
        }

        function exitMoveMode() {
            moveMode = false;
            moveChannelObj = null;
            hint.addClass('hide');
        }

        function moveFocused(delta) {
            if (!moveChannelObj) return;

            var index = channels.indexOf(moveChannelObj);

            if (moveChannel(channels, index, delta)) {
                persistOrder(channels);
                renderRows();
                Lampa.Controller.collectionSet(root[0]);
                focusChannel(moveChannelObj);
            }
        }

        function showRowMenu(channel) {
            Lampa.Select.show({
                title: channel.name,
                items: [{ title: 'Переместить', action: 'move' }],
                onSelect: function (item) {
                    Lampa.Controller.toggle('content');

                    if (item.action === 'move') {
                        enterMoveMode(channel);
                    }
                },
                onBack: function () {
                    Lampa.Controller.toggle('content');
                }
            });
        }

        function play(channel) {
            var list = channels;
            var index = list.indexOf(channel);

            if (!Lampa.Player || typeof Lampa.Player.iptv !== 'function') {
                if (Lampa.Player && Lampa.Player.play) {
                    Lampa.Player.play({ title: channel.name, url: channel.url });
                }
                return;
            }

            function prepare(position) {
                var source = list[position];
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
                total: list.length,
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
                    if (moveMode) {
                        moveFocused(-1);
                        return;
                    }
                    if (Navigator.canmove('up')) Navigator.move('up');
                    else Lampa.Controller.toggle('head');
                },
                down: function () {
                    if (moveMode) {
                        moveFocused(1);
                        return;
                    }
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
                name: '27 каналов',
                description: '20 федеральных + 7 дополнительных; все каналы показываются сразу, потоки в МСК+0'
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'tvonline_settings',
            param: {
                type: 'button',
                name: 'tvonline_reset_order'
            },
            field: {
                name: 'Сбросить порядок каналов',
                description: 'Вернуть исходный порядок списка'
            },
            onChange: function () {
                Lampa.Storage.set(ORDER_KEY, []);
                Lampa.Noty.show('Порядок каналов сброшен');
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
    console.error('[lampa-plagin] ТВ онлайн — федеральные и дополнительные каналы не загрузился:', e);
}
