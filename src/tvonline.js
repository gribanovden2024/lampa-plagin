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
            url: 'https://edge02r.mediavitrina.ru/hls-livef6/1tv/tracks-v5a1/mono.ts.m3u8?token=v2.uPPVeSm8jxsvbfJ7NgCNPd8YurcZKkI9spuSBRfQD60.wmJRHadEZyk1-1vGMunBla4vNbfksCYZmpmBAg-xF3k.1798797282.91b6bef37acf4d89b22d6293a1700860'
        },
        {
            id: 'Russia1.ru', name: 'Россия 1', quality: '1080p',
            logo: 'https://i.imgur.com/Osd2JHL.png',
            url: 'https://edge06r.mediavitrina.ru/hls-livef5/russia1/tracks-v5a1/mono.ts.m3u8?token=v2.2FZOLffu4JjgZg0b98WYm92jD3GQ3lyCz8Sda-mCw1Y.XOCjEmlsRnmvfvTzTOLYPL8VjL4MAsGyD9Ndjo8_1ms.1798797282.b22b410c2c811c7fc6d95e24dd83faab'
        },
        {
            id: 'Russia24.ru', name: 'Россия 24', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Rossiya-24_Logo.svg/960px-Rossiya-24_Logo.svg.png',
            url: 'https://edge02r.mediavitrina.ru/hls-livef6/russia24/tracks-v5a1/mono.ts.m3u8?token=v2.d7IAClVKQQwLdxEIkXzdzCWOx3Xfc7nT9WJE-dWb3IQ.cvAXdH60g6oryXLDfTX14oPMEdR5QVKz5fRqLAGRNRE.1798797282.63871ab68d306fb65ba966e4ba443c7f'
        },
        {
            id: 'RussiaK.ru', name: 'Россия К', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/Russia-Cultura.svg/960px-Russia-Cultura.svg.png',
            url: 'https://edge07d.mediavitrina.ru/hls-livef7/russiak/tracks-v5a1/mono.ts.m3u8?token=v2.pVnW1kinCzTRdFu0_1Cp0ufmrnMd0A6a45mJWepL2eU.uyNbZQdZnKpCYZAF4GPmqNEzJd9hHpeR9DYkJ4Ylgww.1798797282.531067c5cf8feadc953e186fbe793e35'
        },
        {
            id: '5Kanal.ru', name: 'Пятый канал', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c0/5-tv_logo_%282023%29.svg/250px-5-tv_logo_%282023%29.svg.png',
            url: 'https://edge05p.mediavitrina.ru/hls-livef7/5tv/tracks-v5a1/mono.ts.m3u8?token=v2._XaeuGsi13wwb_jJjHHVEqava4OSItLPezlDgkDw-HA.R9hlgHpmcpnaEEjC2SrPxMrGixwbCA9ZaqqWrrVrB7U.1798797282.9cc3755592abb67be7466c5d153c9cf0'
        },
        {
            id: 'NTV.ru', name: 'НТВ', quality: '1080p',
            logo: 'https://i.imgur.com/9r1BKzK.png',
            url: 'https://edge03p.mediavitrina.ru/hls-livef5/ntv_msk/tracks-v5a1/mono.ts.m3u8?token=v2.cPHQHyOdxmWNUqr46bBpKdHyygM-16axlk0AdRNboJ8.ty07wxw_2g4daTPoiG3II4w1giaA5XHCIMYTfwYg1NU.1798797282.48e0e96b9631f0a5ff5bb3eef8962a07'
        },
        {
            id: 'MatchTV.ru', name: 'Матч ТВ', quality: '1080p',
            logo: '',
            url: 'https://edge04p.mediavitrina.ru/hls-livef6/matchtv/tracks-v5a1/mono.ts.m3u8?token=v2.fLN0Xy1Db2SQd9iMeKhJmDpT9LifyDL8fiaCp2XIxsk.AHkgx1yUaPpgWoF6MeE6CUuGc-_33dSif7EzNj15WJA.1798797282.04ff7db425c17a8a88be609a1eae684b'
        },
        {
            id: 'Karusel.ru', name: 'Карусель', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b7/Logo_KARUSEL_2023.png/250px-Logo_KARUSEL_2023.png',
            url: 'https://edge07r.mediavitrina.ru/hls-livef7/karuselhd/tracks-v5a1/mono.ts.m3u8?token=v2.rudl8EFHS5GLbQ-tLcUnruQJOKxSu_qqC8oImcWLz10.ZjjKTMPk3NhX4NfW-_F14hsyos-aLrmwD6j2cEu8pK8.1798797282.0009bb74cc6bdc2bf1b653b3f0cd4b9c'
        },
        {
            id: 'OTR.ru', name: 'ОТР', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/9/9c/OTR_2025_logo.svg',
            url: 'https://edge03p.mediavitrina.ru/hls-livef6/otr_0/tracks-v5a1/mono.ts.m3u8?token=v2.cy3WWFDa8AvEgAwR5hY1t-8-C2z38oMG1Wik9UhAri0.ZCIqBrmeMPpgTVwRr9gF43N7BPSQkpCbkRW-X7SCeW8.1798797282.4fcdc28fb9138b90a051153fb42174f6'
        },
        {
            id: 'TVCentr.ru', name: 'ТВ Центр', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/7/72/TV_Tsentr_2013_Logo.svg',
            url: 'https://edge03p.mediavitrina.ru/hls-livef5/tvc/tracks-v5a1/mono.ts.m3u8?token=v2.cFtOy1afO37HtCldNVuqtchpNj1ZggEelb6_12-muv4.ucTqgO_d69TV4_MlgeSuKz90AIOtZIZqVlsgwxJUQ-o.1798797282.7ba32c74577b0df8380c98def4f8ef6f'
        },
        {
            id: 'RENTV.ru', name: 'РЕН ТВ', quality: '1080p',
            logo: 'https://i.imgur.com/0Tu5lte.png',
            url: 'https://edge02p.mediavitrina.ru/hls-livef6/ren-tv/tracks-v5a1/mono.ts.m3u8?token=v2.lGW1bjBYlJQHu0ulAoaj9Gfbr8qoQV9QvKMhnHVUDCg.Mvdl1Ba0J_BYfhJstyrNIlf0p286og7DBsxIU9Wr2kU.1798797282.fa191197e84bbe5a8139143eeb5481bf'
        },
        {
            id: 'Spas.ru', name: 'Спас', quality: '480p',
            logo: '',
            url: 'https://edge03p.mediavitrina.ru/hls-livef6/spas/tracks-v3a1/mono.ts.m3u8?token=v2.G0yYtMOIuUhiG9efddh70k23TOrzJJk-NduiJSkjcgE.SiRB6MM9FD5aeEpnupnmHs5dF44-uenYOwU-jBn0lEE.1798797282.5cc99e818c3a1a02d1a8543b05d93e47'
        },
        {
            id: 'STS.ru', name: 'СТС', quality: '1080p',
            logo: 'https://i.imgur.com/ilUzAeb.png',
            // MediaVitrina (ctc.ru/online): HLS 1080p, AES-128, без DRM.
            // Токен живёт ~7 дней; ссылку обновляет node scripts/update-epg.mjs.
            url: 'https://edge02d.mediavitrina.ru/hls-livef5/ctc/tracks-v5a1/mono.ts.m3u8?token=v2.3p7BO318erO5emr36nkoUKtAjModJIYSXVwMMiSZ1Jk.TPgc82-GMv32ltvaC8_1xlBLTcz5Ols-17tWTuDWDa0.1798797282.5e611bebf5511f0f63e223d7ff6f2608'
        },
        {
            id: 'Domashniy.ru', name: 'Домашний', quality: '1080p',
            logo: 'https://i.imgur.com/WaLwOyt.jpeg',
            url: 'https://edge07d.mediavitrina.ru/hls-livef6/ctc-dom/tracks-v5a1/mono.ts.m3u8?token=v2.ZTLAQn7E98plhfZiWP-TWEimfl1umH3raQuJTDLmvsw.KrROeCVVCplTUQkX4W1y5EoVwZRt3rwUKzUuKxWpkgY.1798797282.cd42f4f148305c41672c7e6304f2448e'
        },
        {
            id: 'TV3.ru', name: 'ТВ-3', quality: '1080p',
            logo: 'https://i.imgur.com/JLAvq8O.png',
            url: 'https://edge06r.mediavitrina.ru/hls-livef7/tv3/tracks-v5a1/mono.ts.m3u8?token=v2.K2r4JsL9H3UdZL_R82pltpGduYfj-QzOODxTvcOBsy4.Ye4cQ_jUJVQI3qL8HXta3c8ZLAyEo6FVQJyxtyMGZJc.1798797282.339b5084baff1bbcb1f8370f5afcee83'
        },
        {
            id: 'Pyatnitsa.ru', name: 'Пятница!', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/%D0%9F%D1%8F%D1%82%D0%BD%D0%B8%D1%86%D0%B0_%28%D1%81_2013%29.svg/250px-%D0%9F%D1%8F%D1%82%D0%BD%D0%B8%D1%86%D0%B0_%28%D1%81_2013%29.svg.png',
            url: 'https://edge01r.mediavitrina.ru/hls-livef8/friday/tracks-v5a1/mono.ts.m3u8?token=v2.TGk9bbzfTkcPEZauJOlU5fFeSYCgbxPAfvjBnhqD_Ck.MjCAO89pO340UYH_I_IQ5S2sWLGhGsKrRmzRLHsTMws.1798797282.0a544cfd42aad8cfedfa77be3b978f6e'
        },
        {
            id: 'TelekanalZvezda.ru', name: 'Звезда', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Zvezda_logo.svg/250px-Zvezda_logo.svg.png',
            url: 'https://edge03p.mediavitrina.ru/hls-livef7/zvezda0/tracks-v5a1/mono.ts.m3u8?token=v2.0mpq_RVKnVKIdrO-Jd8ItvtmwHZ8iMnYHS3VxcJMYwQ.OgL5GONVHATQBe6I6OZNPlhzvJ7BxFbUyYdm50oJeMQ.1798797282.fcedd932f474e5282a1ca7ab2377eb1b'
        },
        {
            id: 'Mir.ru', name: 'Мир', quality: '1080p',
            logo: 'https://i.imgur.com/AqWaJT8.png',
            url: 'http://hls.mirtv.cdnvideo.ru/mirtv-parampublish/mirtv_2500/playlist.m3u8'
        },
        {
            id: 'TNT.ru', name: 'ТНТ', quality: '1080p',
            logo: 'https://i.imgur.com/T4A6rEI.png',
            url: 'https://edge07d.mediavitrina.ru/hls-livef7/tnt/tracks-v5a1/mono.ts.m3u8?token=v2.EfJ1LMuUS6wP_hClRfZfSwXbe4mhBzTIggvfL8ncDNE.yJmD8z0Du5ZYX9bDiESah9lr_sDhHmETDD1tsJOO4mw.1798797282.a1eac92edf8a6ff3df80706e19234747'
        },
        {
            id: 'MuzTV.ru', name: 'Муз-ТВ', quality: '1080p',
            logo: 'https://i.imgur.com/BtqrHmz.png',
            url: 'https://edge06r.mediavitrina.ru/hls-livef2/muztv/tracks-v5a1/mono.ts.m3u8?token=v2.vQzNx_puchbuycmdfAtUInaHKvL3c1mROv3FzX8uaZo.J6ZXAkVeVXiwjp0b0aq7Y_HEr70jSYBuMOvjU2B1WWo.1798797282.4e6c2a0915dfafddb95b919b46315b3c'
        },
        {
            id: 'Che.ru', name: 'Че', quality: '480p',
            logo: 'https://i.imgur.com/ZOcDGpB.png',
            url: 'https://edge08r.mediavitrina.ru/hls-livef6/ctc-che/tracks-v3a1/mono.ts.m3u8?token=v2.i0FZPY9eNidSKGPNds_co6i_ClK7Fj45z4HnEqNG14g.qmbYIhoBHrrs4lvTbZUynvvRcaV9pnU2UnymNrkw7bg.1798797282.14ef40303d23cca48cf15f3120338625'
        },
        {
            id: 'STSLove.ru', name: 'СТС Love', quality: '480p',
            logo: 'https://i.imgur.com/YBVZoDd.png',
            url: 'https://edge03p.mediavitrina.ru/hls-livef6/ctc-love/tracks-v3a1/mono.ts.m3u8?token=v2.wYR1eyTIixW9tFBry5AYSJXZAsgI4rrzTMpRFZy7e48.nfQEX8c6evNd_sjZvwf_AucrRs2Z9h_VLNwmrnRNfa8.1798797282.4250ae50e645605a41fbbfef3db55742'
        },
        {
            id: '78.ru', name: '78', quality: '1080p',
            logo: 'https://i.imgur.com/TNpOr8v.png',
            url: 'https://edge02r.mediavitrina.ru/hls-livef5/channel78/tracks-v5a1/mono.ts.m3u8?token=v2.mgK-lTK8drVbClJAJ8EwisIMokup846PdUqNca0VwAo.gUPF2-TlvyxwSxk7KfDZs6kfivBl4LvhauripEw8I7s.1798797282.d05de1d9a2c58db43bfccafc78deceaf'
        },
        {
            id: 'Izvestia.ru', name: 'Известия', quality: '1080p',
            logo: 'https://i.imgur.com/r5HzA6J.png',
            url: 'https://edge01r.mediavitrina.ru/hls-livef8/izvestia/tracks-v5a1/mono.ts.m3u8?token=v2.Jpg2_e0U5F_bbGhuq7rbg5RnmqQ8U7_0VkFZPEIi1Qs.mg4pr2uyy3tOPIyrUYNYPUXw1mbSeVCcxSW8pU-i7_0.1798797282.60818e6d400409ae84e4c16feed4ea49'
        },
        {
            id: 'Solnce.ru', name: 'Солнце', quality: '480p',
            logo: 'https://i.imgur.com/HCefxaK.png',
            url: 'https://edge05p.mediavitrina.ru/hls-livef6/solntse/tracks-v3a1/mono.ts.m3u8?token=v2.wAF3iA0ybjdjSrW2BKJ0mFcbjtKxxeDRPe3waz2gD6M.zkMeBsX74kRztci5LpDydT0Xk6eKKu0uSOGSG8koxLw.1798797282.f6040cc701557bbff63e38d1e077d3e4'
        },
        {
            id: 'Yu.ru', name: 'Ю', quality: '480p',
            logo: 'https://vitrina.tv/assets/images/logos/yu/yu.svg',
            url: 'https://edge06d.mediavitrina.ru/hls-livef6/yu/tracks-v3a1/mono.ts.m3u8?token=v2.M_0NMBd4FsFUw8hHi5YirwANXQBjV7xESI5vtPIXjo4.eBrjw8CIzAgOVNGO0vRmSadipqRKiTjuVlKQjBK8Ibg.1798797282.b0c79e6bb44cb928ff2b529f04a774cc'
        },
        {
            id: 'Subbota.ru', name: 'Суббота', quality: '1080p',
            logo: 'https://vitrina.tv/assets/images/logos/subbota/subbota.svg',
            url: 'https://edge07r.mediavitrina.ru/hls-livef8/subbota/tracks-v5a1/mono.ts.m3u8?token=v2._nklZXcfcMO5GbDPDZNUT79Hv9xunT1DZtxO-8GTghQ.xD6fswaEZWZKmyNlJK2GHeZg5JAo1Cc-0_14BWp7rQQ.1798797282.59533c0a0629f629a4164564e75b672b'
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
