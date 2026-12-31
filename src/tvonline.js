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
            url: 'https://edge08d.mediavitrina.ru/hls-livef6/1tv/tracks-v5a1/mono.ts.m3u8?token=v2.yKdZX_A-xqcmPP_7pGAOAvn4UZDGXOThv9Elxth6TkM.pIhU5OfzaNHAkzRspgWLhn2xMip-sp8EAoBiyef6utc.1799316732.8967af29a15692bb6ad277af7107868f'
        },
        {
            id: 'Russia1.ru', name: 'Россия 1', quality: '1080p',
            logo: 'https://i.imgur.com/Osd2JHL.png',
            url: 'https://edge08r.mediavitrina.ru/hls-livef5/russia1/tracks-v5a1/mono.ts.m3u8?token=v2.Jm34N1O5Nmg9R9KSn_1gPf7UPfwcdiBsBrxAXj1GLLs.PZamX50P_eItgrOdGdLgZfPR7HWbJB7-GkH8HFmWDrw.1799316732.1bae1d715321ce94c3f00491d8a927c8'
        },
        {
            id: 'Russia24.ru', name: 'Россия 24', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Rossiya-24_Logo.svg/960px-Rossiya-24_Logo.svg.png',
            url: 'https://edge08r.mediavitrina.ru/hls-livef6/russia24/tracks-v5a1/mono.ts.m3u8?token=v2.Q-ch_Pt5nkXNC8xbVOGZT8e2Zye0c_9Em38XnaRVJLw.LF1tTZwtfxlX3oMaRfbrcJcogxwQTvK7BqHV0om5nt0.1799316732.63fa1803576ac2a39dd3467c4b089e2d'
        },
        {
            id: 'RussiaK.ru', name: 'Россия К', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/Russia-Cultura.svg/960px-Russia-Cultura.svg.png',
            url: 'https://edge05p.mediavitrina.ru/hls-livef7/russiak/tracks-v5a1/mono.ts.m3u8?token=v2.u36byU78Sc96TMGKIdO7u7UjJuZtNIX1ChMcwxoXHjk.uTW6A6aye8UbAOT0jOprMg1oqzNBVbqB8Snq_-9Wufw.1799316732.64b8d1d14da67f43ea15862a92a1de13'
        },
        {
            id: '5Kanal.ru', name: 'Пятый канал', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c0/5-tv_logo_%282023%29.svg/250px-5-tv_logo_%282023%29.svg.png',
            url: 'https://edge01r.mediavitrina.ru/hls-livef8/5tv/tracks-v5a1/mono.ts.m3u8?token=v2.nxZoYmiiWqKQM4EP4SjilmqOKJ13ysPYeJzCrMR82K8.qV2If58QMke9LSi6vSAh0Vbsg1iPWJvSbeKZC0YMWSc.1799316742.7f35d00874f0a948c4549845ce3bb06a'
        },
        {
            id: 'NTV.ru', name: 'НТВ', quality: '1080p',
            logo: 'https://i.imgur.com/9r1BKzK.png',
            url: 'https://edge02p.mediavitrina.ru/hls-livef5/ntv_msk/tracks-v5a1/mono.ts.m3u8?token=v2.zgCSj4NjAMKmkA2BRkSY53szBtilIbezgqDd6wpGZKI.7JudUhIQvhvS9kLmg7hnn0BOnGpJliLACXixabXZ_k8.1799316732.a84bc5da30f419f3c333dccc228dc327'
        },
        {
            id: 'MatchTV.ru', name: 'Матч ТВ', quality: '1080p',
            logo: '',
            url: 'https://edge07d.mediavitrina.ru/hls-livef5/matchtv/tracks-v5a1/mono.ts.m3u8?token=v2.Oh0bOop4_UygIMmRZoDdWdZcoaCkVV3x9Su4_AabNPE.rTVKSHuCFTT-0eEFJAOTb7a8OBufHJdZFjin42Vv98c.1799316732.30f3032649dc0ceff3416299221541d9'
        },
        {
            id: 'Karusel.ru', name: 'Карусель', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b7/Logo_KARUSEL_2023.png/250px-Logo_KARUSEL_2023.png',
            url: 'https://edge01p.mediavitrina.ru/hls-livef8/karuselhd/tracks-v5a1/mono.ts.m3u8?token=v2.6FN2TbBJNM9vsdn0FtgZOpnoCS08Dje2g7eCHCeMSzo.vXpufxVHxf1uflcYtrTqui7Wgu8MGWJoGA-3dOIFD04.1799316731.eeb9360bc661897f88eff91d887b7c27'
        },
        {
            id: 'OTR.ru', name: 'ОТР', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/9/9c/OTR_2025_logo.svg',
            url: 'https://edge08r.mediavitrina.ru/hls-livef5/otr_0/tracks-v5a1/mono.ts.m3u8?token=v2.82Ot_bHJQ2o8Hnvuh1FM_vEgtyO1FGiEvMpN-MSxN5c.cVsecJLjzDMxeJdhv-4EjdUZVGgdlOHSFCX48VCmm4o.1799316731.a90a39fcbf101c7476473188a8228d09'
        },
        {
            id: 'TVCentr.ru', name: 'ТВ Центр', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/7/72/TV_Tsentr_2013_Logo.svg',
            url: 'https://edge03p.mediavitrina.ru/hls-livef6/tvc/tracks-v5a1/mono.ts.m3u8?token=v2.GukuH3HH5dvPgU54OkUuFLNaBMtTtirqR3W0be9iLmg.QoRpY5shA3hk3GWjH_h7WnbYPj5i_zXl9RGBTg6hjdg.1799316731.926bcb279b1941d1e8686e07ebbe40b8'
        },
        {
            id: 'RENTV.ru', name: 'РЕН ТВ', quality: '1080p',
            logo: 'https://i.imgur.com/0Tu5lte.png',
            url: 'https://edge08r.mediavitrina.ru/hls-livef6/ren-tv/tracks-v5a1/mono.ts.m3u8?token=v2.pqe2hcVRtiedDnV9aXT7W5ZnKr8F2RoTZGA6dtjtDLA.LaefPRl5gKxZGwgFXVD2JmeRcppluiTZmzpJBTjMo3M.1799316731.acf3db209f3adce44bd74b7e01d337e9'
        },
        {
            id: 'Spas.ru', name: 'Спас', quality: '480p',
            logo: '',
            url: 'https://edge01d.mediavitrina.ru/hls-livef5/spas/tracks-v3a1/mono.ts.m3u8?token=v2.tw1VdAluV6olVlxe_hOTICZtSVwzBV4qG8EfX960ufI.l0d1haUlndLmBziGwNCMGzz9T_lF5bpLmbXp9mif0Ec.1799316731.c77a502ae96f90eb3cb6522b84aadea9'
        },
        {
            id: 'STS.ru', name: 'СТС', quality: '1080p',
            logo: 'https://i.imgur.com/ilUzAeb.png',
            // MediaVitrina (ctc.ru/online): HLS 1080p, AES-128, без DRM.
            // Токен живёт ~7 дней; ссылку обновляет node scripts/update-epg.mjs.
            url: 'https://edge02r.mediavitrina.ru/hls-livef5/ctc/tracks-v5a1/mono.ts.m3u8?token=v2.hVPVDbte_-rlvpEadqGL_7uMKrPHcvuq8EmqCWGaGa4.mYzgVita_U1M3y6n5n0b0KJr3C4n512ON8MdeQTsvE8.1799316731.56f340856ca6899b688dc1430ddf2655'
        },
        {
            id: 'Domashniy.ru', name: 'Домашний', quality: '1080p',
            logo: 'https://i.imgur.com/WaLwOyt.jpeg',
            url: 'https://edge01r.mediavitrina.ru/hls-livef6/ctc-dom/tracks-v5a1/mono.ts.m3u8?token=v2.4utqEEHU1GxOXr3fWgpvrQLu6VYhlYi4BwIUV_UgYCY.Ej5l6EtmkQFnNYqAXuBM90ewHlrth95LDf-6p9z9nWg.1799316731.d35ebfdbd022cd24e7edef9d6feb2a3a'
        },
        {
            id: 'TV3.ru', name: 'ТВ-3', quality: '1080p',
            logo: 'https://i.imgur.com/JLAvq8O.png',
            url: 'https://edge02p.mediavitrina.ru/hls-livef8/tv3/tracks-v5a1/mono.ts.m3u8?token=v2.wqM2Fabb8orXqcxn_8ZsEAo02K0xBUPPirDADpnmLs0.G2J4zU7h4xnTZEs_TAo3BX-4A8xeOwFrXzW9Ch-BeVQ.1799316732.0962b1afe7ed1b4fcf9824e76c7d7fd3'
        },
        {
            id: 'Pyatnitsa.ru', name: 'Пятница!', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/%D0%9F%D1%8F%D1%82%D0%BD%D0%B8%D1%86%D0%B0_%28%D1%81_2013%29.svg/250px-%D0%9F%D1%8F%D1%82%D0%BD%D0%B8%D1%86%D0%B0_%28%D1%81_2013%29.svg.png',
            url: 'https://edge06r.mediavitrina.ru/hls-livef7/friday/tracks-v5a1/mono.ts.m3u8?token=v2.O0lk4QZysDi-uIGat8mSNvd5Yag0mVnO5LFtRH7rt7A.1fg6xe7BfITNdYaCTQ-7P8MEwABEgae5NEKJl1fGHuw.1799316732.3c38f80119fb608217fbec3cbd82b1c9'
        },
        {
            id: 'TelekanalZvezda.ru', name: 'Звезда', quality: '1080p',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Zvezda_logo.svg/250px-Zvezda_logo.svg.png',
            url: 'https://edge01p.mediavitrina.ru/hls-livef7/zvezda0/tracks-v5a1/mono.ts.m3u8?token=v2.nyQ9kaWIlhwsvp5qmb2G-3IQYyi-Ku4qORpDr22wGsM.NnsWyStr5Xb2QDyegXl_p3lmdGYURtUoFVQo_gP9yCA.1799316732.484ae05d5b013623c97884cf8c163c09'
        },
        {
            id: 'Mir.ru', name: 'Мир', quality: '1080p',
            logo: 'https://i.imgur.com/AqWaJT8.png',
            url: 'http://hls.mirtv.cdnvideo.ru/mirtv-parampublish/mirtv_2500/playlist.m3u8'
        },
        {
            id: 'TNT.ru', name: 'ТНТ', quality: '1080p',
            logo: 'https://i.imgur.com/T4A6rEI.png',
            url: 'https://edge08r.mediavitrina.ru/hls-livef7/tnt/tracks-v5a1/mono.ts.m3u8?token=v2.XB2btQFUfByDWvSDX8ITtbM4gvJUH1cE1ZMT2kMMz_k.9I1bYrLzTJs3IYaR_1265ZCfdXGk0Fcne0TaOplBMx8.1799316732.24c02a014bf7aa8389408af42116d0dd'
        },
        {
            id: 'MuzTV.ru', name: 'Муз-ТВ', quality: '1080p',
            logo: 'https://i.imgur.com/BtqrHmz.png',
            url: 'https://edge02r.mediavitrina.ru/hls-livef2/muztv/tracks-v5a1/mono.ts.m3u8?token=v2.x4j8fUfP6QqDF75-tsK-McP7oWO2sJBLSJIXNYX1T54.OlwXD8FjzUexCa7Gcv4OuTMN5iWWAN1ah3HLb9I1ufg.1799316731.48ba26812c1b39a730e234050129d64d'
        },
        {
            id: 'Che.ru', name: 'Че', quality: '480p',
            logo: 'https://i.imgur.com/ZOcDGpB.png',
            url: 'https://edge03p.mediavitrina.ru/hls-livef6/ctc-che/tracks-v3a1/mono.ts.m3u8?token=v2.rKPgKE2h2Q6Ond1iRQXn0szCQ-mzUnWfprAL4UhGjLE.rvOb7c4hMJtP-WRR8ARSVBA3yQQqE9lSwkaxjvnhbX8.1799316732.fc2e4bb74f5121f09fd6fbe6efc2de7d'
        },
        {
            id: 'STSLove.ru', name: 'СТС Love', quality: '480p',
            logo: 'https://i.imgur.com/YBVZoDd.png',
            url: 'https://edge01d.mediavitrina.ru/hls-livef5/ctc-love/tracks-v3a1/mono.ts.m3u8?token=v2.UsyXEJZwtuijVO48aLHqI90VBF2HegEN4Qqj3T00Q8w.bX5sp6VvryqpdpCk5-jLWRy8ecWy5V3l2dAWCBDX4ic.1799316732.1f81c6eb2cf32da5107e32585a95f7d5'
        },
        {
            id: '78.ru', name: '78', quality: '1080p',
            logo: 'https://i.imgur.com/TNpOr8v.png',
            url: 'https://edge02d.mediavitrina.ru/hls-livef6/channel78/tracks-v5a1/mono.ts.m3u8?token=v2.P_I252PEZ0ognLcqb18-YbEAgsA7iXaKEw7nkdJSoXg.TV8fnkJuSekaFscoNmT5SmDQPqXVFwYLfJp_IPTTTQY.1799316732.3112e5ce00ff92b1834bc0c7048a3bb7'
        },
        {
            id: 'Izvestia.ru', name: 'Известия', quality: '1080p',
            logo: 'https://i.imgur.com/r5HzA6J.png',
            url: 'https://edge08d.mediavitrina.ru/hls-livef8/izvestia/tracks-v5a1/mono.ts.m3u8?token=v2.Clu6qa-iQj2TLMzi520uTMsSwE4DRLD10FIU9BOQFwQ.HmQq6g8oCBSwFgkJTnCtDDJuUoxTm-k7qBcZ321SgIw.1799316732.5e475cd894bc030b780985c4b6d7e855'
        },
        {
            id: 'Solnce.ru', name: 'Солнце', quality: '480p',
            logo: 'https://i.imgur.com/HCefxaK.png',
            url: 'https://edge02p.mediavitrina.ru/hls-livef6/solntse/tracks-v3a1/mono.ts.m3u8?token=v2._YK3TvH-UyKylwhXOJb1uHaLbjTD4bX3PTt7K9n4-e4.GQrsvcyVqc7cOOL2YtYUlIbf8djpmN_xFTSsrVbIs-k.1799316732.9c1ae7c3e3d28b813c8e3f105ab42de0'
        },
        {
            id: 'Yu.ru', name: 'Ю', quality: '480p',
            logo: 'https://vitrina.tv/assets/images/logos/yu/yu.svg',
            url: 'https://edge01r.mediavitrina.ru/hls-livef5/yu/tracks-v3a1/mono.ts.m3u8?token=v2.SiV5QVLJ65EwDkpaa9mRm4lHo0GO9OCcqYzk6lN9L9Q.QLeAGB4Ii3PGcIhuAa0DQKOihP76jb_Xon3LrDWIn-U.1799316732.9cafaa9671d72ba204d94878da4762e2'
        },
        {
            id: 'Subbota.ru', name: 'Суббота', quality: '1080p',
            logo: 'https://vitrina.tv/assets/images/logos/subbota/subbota.svg',
            url: 'https://edge07r.mediavitrina.ru/hls-livef7/subbota/tracks-v5a1/mono.ts.m3u8?token=v2.-8N7jSZERBG1hMS3eMDEvcM-Y_XdxO0T6Aa1Hg8S0Z0.FYHdkUAI7BtCnHQD8kXna77QMGzrlv0GJKpJSi-vS0s.1799316732.7f0eaa9ff7bf84c7a68b18e169a49508'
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
