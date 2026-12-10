/**
 * Токены MediaVitrina для «ТВ онлайн».
 *
 * Запускается в Yandex Cloud Functions (российский egress) и по запросу
 * возвращает свежие HLS-ссылки для каналов из src/tvonline.js.
 *
 * Балансировщик MediaVitrina принимает запросы только с Origin/Referer
 * player.mediavitrina.ru и только с российского IP — поэтому это делает
 * функция, а не браузер Лампы и не GitHub Actions.
 *
 * Экономия: 128 МБ, один вызов в сутки из workflow, без прогрева,
 * без БД и без API Gateway. Защита — заголовок X-Proxy-Key.
 *
 * Переменные окружения:
 *   STREAMS_KEY — общий ключ; если задан, запрос без него получает 403.
 *
 * Ответ:
 *   { ok, version, resolvedAt, streams: { '<id>': { url, quality, expiry } }, errors }
 */
'use strict';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const PLAYER_ORIGIN = 'https://player.mediavitrina.ru';
const STREAMS_PLAYER = 'https://player.mediavitrina.ru/ctc/ctcmedia_web/player.html?muted=1';
const STREAMS_API_CTC = 'https://media.mediavitrina.ru/balancer/v3/ctc/ctc/streams.json?application_id=&player_referer_hostname=ctc.ru&config_checksum_sha256=undefined&egress_version_id=18449373&';
const VERSION = 2;
const CONCURRENCY = 4;
const REQUEST_TIMEOUT = 15000;

const STREAMS = [
    { id: '5Kanal.ru', channel: 'tv5', slug: '5tv' },
    { id: 'Karusel.ru', channel: 'karusel', slug: 'karusel' },
    { id: 'OTR.ru', channel: 'otr', slug: 'otr' },
    { id: 'TVCentr.ru', channel: 'tvc', slug: 'tvc' },
    { id: 'RENTV.ru', channel: 'nmg', slug: 'rentv' },
    { id: 'Spas.ru', channel: 'spas', slug: 'spas' },
    { id: 'STS.ru', channel: 'ctc', slug: 'ctc' },
    { id: 'Domashniy.ru', channel: 'ctc', slug: 'domashniy' },
    { id: 'MuzTV.ru', channel: 'muztv', slug: 'muztv' },
    {
        id: 'ChannelOne.ru',
        player: 'https://player.mediavitrina.ru/1tvch/1tvch/vitrinatv_web/659fab1a9893b/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/1tv\/1tvch\/streams\.json/
    },
    {
        id: 'TelekanalZvezda.ru',
        player: 'https://player.mediavitrina.ru/zvezda/tvzvezda/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/default_2026\/zvezda\/streams\.json/
    },
    {
        id: 'Russia1.ru',
        player: 'https://player.mediavitrina.ru/russia1/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/russia1\/russia1\/streams\.json/
    },
    {
        id: 'Russia24.ru',
        player: 'https://player.mediavitrina.ru/russia24/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/russia24\/russia24\/streams\.json/
    },
    {
        id: 'RussiaK.ru',
        player: 'https://player.mediavitrina.ru/kultura/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/kultura\/russiak\/streams\.json/
    },
    {
        id: 'NTV.ru',
        player: 'https://player.mediavitrina.ru/ntv_v2/ntv/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/ntv\/ntv_msk\/streams\.json/
    },
    {
        id: 'MatchTV.ru',
        player: 'https://player.mediavitrina.ru/gpm_matchtv_v2/matchtv/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/matchtv\/gpm_matchtv\/streams\.json/
    },
    {
        id: 'TV3.ru',
        player: 'https://player.mediavitrina.ru/tv3_v2/tv3/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/tv3\/gpm_tv3\/streams\.json/
    },
    {
        id: 'Pyatnitsa.ru',
        player: 'https://player.mediavitrina.ru/gpm_friday_v2/friday/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/gpm_friday\/gpm_friday\/streams\.json/
    },
    {
        id: 'TNT.ru',
        player: 'https://player.mediavitrina.ru/gpm_tnt_v2/tnt/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/tnt\/gpm_tnt\/streams\.json/
    },
    {
        id: 'Che.ru',
        player: 'https://player.mediavitrina.ru/che_ext/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/che\/che\/streams\.json/
    },
    {
        id: 'STSLove.ru',
        player: 'https://player.mediavitrina.ru/ctc_love_ext/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/ctclove\/ctclove\/streams\.json/
    },
    {
        id: '78.ru',
        player: 'https://player.mediavitrina.ru/tk78/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/tk78\/tk78\/streams\.json/
    },
    {
        id: 'Izvestia.ru',
        player: 'https://player.mediavitrina.ru/iz/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/iz\/iz\/streams\.json/
    },
    {
        id: 'Solnce.ru',
        player: 'https://player.mediavitrina.ru/thesun_v2/solnce/vitrinatv_web/63987dcb40ced/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/solntse\/solntse\/streams\.json/
    },
    {
        id: 'Yu.ru',
        player: 'https://player.mediavitrina.ru/u_ott_v2/u/vitrinatv_web/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/utv\/u_ott\/streams\.json/
    },
    {
        id: 'Subbota.ru',
        player: 'https://player.mediavitrina.ru/subbota/subbota/vitrinatv_web/67a5c79b91801/player.html',
        referer: 'vitrina.tv',
        apiMatch: /\/balancer\/v3\/subbota\/subbota\/streams\.json/
    }
];

function requestHeaders() {
    return {
        'user-agent': UA,
        origin: PLAYER_ORIGIN,
        referer: PLAYER_ORIGIN + '/',
        accept: '*/*'
    };
}

function bestVariant(master, base) {
    const lines = master.split(/\r?\n/);
    let best = null;

    for (let i = 0; i < lines.length; i++) {
        if (!lines[i].startsWith('#EXT-X-STREAM-INF')) continue;

        const resolution = /RESOLUTION=(\d+)x(\d+)/.exec(lines[i]);
        let next = i + 1;

        while (next < lines.length && (!lines[next].trim() || lines[next].startsWith('#'))) next++;
        if (!resolution || !lines[next]) continue;

        const height = +resolution[2];

        if (!best || height > best.height) {
            best = {
                height,
                quality: height + 'p',
                url: new URL(lines[next].trim(), base).href
            };
        }
    }

    return best;
}

function tokenExpiry(url) {
    const token = /[?&]token=([^&]+)/.exec(url);

    if (token) {
        const parts = decodeURIComponent(token[1]).split('.');
        const value = Number(parts[3]);

        if (value > 1000000000) return value;
    }

    const timestamp = /[?&]timestamp=(\d+)/.exec(url);

    return timestamp ? Number(timestamp[1]) : 0;
}

async function playerApiUrl(playerUrl, refererHost, apiMatch) {
    try {
        const response = await fetch(playerUrl, {
            headers: requestHeaders(),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT)
        });
        if (!response.ok) return '';

        const html = await response.text();
        const matches = [...html.matchAll(/(?:streams_api_v2_url|streams_api_vod_url)\s*[:=]\s*['"]([^'"]+)['"]/g)];
        const candidates = matches
            .map((match) => match[1].replace(/\\\//g, '/'))
            .filter((url) => /\/balancer\/v3\//.test(url));
        const raw = apiMatch ? candidates.find((url) => apiMatch.test(url)) : candidates[0];

        if (!raw) return '';

        return raw
            .replace(/\{\{APPLICATION_ID\}\}/g, '')
            .replace(/\{\{PLAYER_REFERER_HOSTNAME\}\}/g, refererHost)
            .replace(/\{\{CONFIG_CHECKSUM_SHA256\}\}/g, 'undefined')
            .replace(/&amp;/g, '&');
    } catch (error) {
        return '';
    }
}

async function resolveStream(api) {
    const streamsResponse = await fetch(api, {
        headers: requestHeaders(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    });
    if (!streamsResponse.ok) throw new Error('streams: HTTP ' + streamsResponse.status);

    const streams = await streamsResponse.json();

    if (streams.country && streams.country !== 'RU') {
        throw new Error('API вернул страну ' + streams.country + ', нужен российский IP');
    }

    const masterUrl = (streams.hls || [])[0];
    if (!masterUrl) throw new Error('в ответе нет HLS');
    if (/georestrictions/i.test(masterUrl)) throw new Error('гео-заглушка вместо канала');

    const masterResponse = await fetch(masterUrl, {
        headers: { 'user-agent': UA },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    });
    if (!masterResponse.ok) throw new Error('master: HTTP ' + masterResponse.status);

    const variant = bestVariant(await masterResponse.text(), masterUrl);
    if (!variant) throw new Error('в master-плейлисте нет вариантов');

    const check = await fetch(variant.url, {
        headers: { 'user-agent': UA },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    });
    if (!check.ok) throw new Error('вариант: HTTP ' + check.status);
    if (check.body) await check.body.cancel();

    return {
        url: variant.url,
        quality: variant.quality,
        expiry: tokenExpiry(variant.url)
    };
}

async function resolveAll() {
    const ctcApi = (await playerApiUrl(
        STREAMS_PLAYER,
        'ctc.ru',
        /\/balancer\/v3\/ctc\/ctc\/streams\.json/
    )) || STREAMS_API_CTC;

    const queue = STREAMS.slice();
    const streams = {};
    const errors = {};

    async function worker() {
        while (queue.length) {
            const source = queue.shift();

            for (let attempt = 1; attempt <= 2; attempt++) {
                try {
                    const api = source.player
                        ? await playerApiUrl(source.player, source.referer || 'vitrina.tv', source.apiMatch)
                        : ctcApi.replace('/ctc/ctc/', '/' + source.channel + '/' + source.slug + '/');

                    if (!api) throw new Error('не найден streams.json');

                    streams[source.id] = await resolveStream(api);
                    break;
                } catch (error) {
                    if (attempt === 2) {
                        errors[source.id] = error.message;
                    } else {
                        await new Promise((resolve) => setTimeout(resolve, 300));
                    }
                }
            }
        }
    }

    const workers = [];
    for (let i = 0; i < CONCURRENCY; i++) workers.push(worker());
    await Promise.all(workers);

    return { streams, errors };
}

function response(statusCode, payload) {
    return {
        statusCode,
        headers: {
            'content-type': 'application/json; charset=utf-8',
            'access-control-allow-origin': '*',
            'cache-control': 'no-store'
        },
        body: JSON.stringify(payload)
    };
}

exports.handler = async function (event) {
    const headers = event.headers || {};
    const query = event.queryStringParameters || {};
    const expected = process.env.STREAMS_KEY || '';
    const given = headers['x-proxy-key'] || headers['X-Proxy-Key'] || query.key || '';

    if (expected && given !== expected) {
        return response(403, { ok: false, error: 'forbidden' });
    }

    if (query.health) {
        return response(200, { ok: true, version: VERSION, channels: STREAMS.length });
    }

    try {
        const { streams, errors } = await resolveAll();

        return response(200, {
            ok: true,
            version: VERSION,
            resolvedAt: new Date().toISOString(),
            streams,
            errors
        });
    } catch (error) {
        return response(502, { ok: false, error: error.message });
    }
};
