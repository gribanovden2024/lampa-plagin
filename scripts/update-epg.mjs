/**
 * Обновляет examples/federal20.xml — компактную программу передач
 * для 20 федеральных каналов из examples/federal20.m3u.
 *
 * Заодно обновляет ссылки MediaVitrina в src/tvonline.js и examples/federal20.m3u:
 * Первый, Россия 1, Россия 24, Россия К, НТВ, Пятый, Карусель, ОТР, ТВ Центр,
 * РЕН ТВ, Спас, СТС, Домашний, Муз-ТВ, Матч ТВ, ТВ-3, Пятница, ТНТ, Звезда,
 * а также Че, СТС Love, 78, Известия, Солнце, Ю, Суббота. В этих ссылках
 * токен живёт около 7 дней, поэтому скрипт пересобирает плагины.
 * Если API недоступен (например, запуск с IP вне РФ), программа обновляется,
 * а ссылки остаются прежними.
 *
 * Источник EPG: https://epg.iptvx.one/epg.xml.gz
 * Запуск: node scripts/update-epg.mjs
 * Только потоки: node scripts/update-epg.mjs --streams-only
 * Из локального архива: node scripts/update-epg.mjs --epg-file=path/to/epg.xml.gz
 *
 * Токены можно получать через сервис в РФ (proxy/yandex-function/streams):
 * переменные STREAMS_SERVICE_URL и STREAMS_SERVICE_KEY. Если сервис не задан
 * или недоступен, скрипт пробует разрешить потоки напрямую.
 *
 * XML пишется во временный файл и заменяет examples/federal20.xml только
 * после успешного разбора, чтобы обрыв загрузки не оставлял недописанный файл.
 *
 * Скрипт читает gzip-поток построчно и оставляет только нужные каналы
 * и передачи в окне «12 часов назад … 7 дней вперёд».
 */
import { createReadStream, createWriteStream, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import readline from 'node:readline';
import zlib from 'node:zlib';

const SOURCE = 'https://epg.iptvx.one/epg.xml.gz';
const OUTPUT = 'examples/federal20.xml';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const STREAMS_PLAYER = 'https://player.mediavitrina.ru/ctc/ctcmedia_web/player.html?muted=1';
const STREAMS_API_CTC = 'https://media.mediavitrina.ru/balancer/v3/ctc/ctc/streams.json?application_id=&player_referer_hostname=ctc.ru&config_checksum_sha256=undefined&egress_version_id=18449373&';
const STREAMS_FILE = 'src/tvonline.js';
const PLAYLIST_FILE = 'examples/federal20.m3u';
const STREAMS_SERVICE_URL = process.env.STREAMS_SERVICE_URL || '';
const STREAMS_SERVICE_KEY = process.env.STREAMS_SERVICE_KEY || '';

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

const channels = [
    { epg: 'pervy', name: 'Первый канал', id: 'ChannelOne.ru' },
    { epg: 'rossia1', name: 'Россия 1', id: 'Russia1.ru' },
    { epg: 'match-tv', name: 'Матч ТВ', id: 'MatchTV.ru' },
    { epg: 'ntv', name: 'НТВ', id: 'NTV.ru' },
    { epg: '5kanal-ru', name: 'Пятый канал', id: '5Kanal.ru' },
    { epg: 'kultura', name: 'Россия К', id: 'RussiaK.ru' },
    { epg: 'rossia-24', name: 'Россия 24', id: 'Russia24.ru' },
    { epg: 'karusel', name: 'Карусель', id: 'Karusel.ru' },
    { epg: 'otr', name: 'ОТР', id: 'OTR.ru' },
    { epg: 'tvcentr', name: 'ТВ Центр', id: 'TVCentr.ru' },
    { epg: 'rentv', name: 'РЕН ТВ', id: 'RENTV.ru' },
    { epg: 'sts', name: 'СТС', id: 'STS.ru' },
    { epg: 'domashny', name: 'Домашний', id: 'Domashniy.ru' },
    { epg: 'tv3-ru', name: 'ТВ-3', id: 'TV3.ru' },
    { epg: 'piatnica', name: 'Пятница!', id: 'Pyatnitsa.ru' },
    { epg: 'zvezda-pl2', name: 'Звезда', id: 'TelekanalZvezda.ru', offset: 2 },
    { epg: 'mir', name: 'Мир', id: 'Mir.ru' },
    { epg: 'tnt', name: 'ТНТ', id: 'TNT.ru' },
    { epg: 'muztv', name: 'Муз-ТВ', id: 'MuzTV.ru' },
    { epg: 'spas', name: 'Спас', id: 'Spas.ru' },
    { epg: 'che', name: 'Че', id: 'Che.ru' },
    { epg: 'sts-love', name: 'СТС Love', id: 'STSLove.ru' },
    { epg: '78kanal', name: '78', id: '78.ru' },
    { epg: 'izvestia', name: 'Известия', id: 'Izvestia.ru' },
    { epg: 'solnce', name: 'Солнце', id: 'Solnce.ru' },
    { epg: 'yu', name: 'Ю', id: 'Yu.ru' },
    { epg: 'super', name: 'Суббота', id: 'Subbota.ru' }
];

const byEpg = new Map(channels.map((c) => [c.epg, c]));
const byId = new Map(channels.map((c) => [c.id, c]));

const now = Date.now();
const from = now - 12 * 60 * 60 * 1000;
const to = now + 7 * 24 * 60 * 60 * 1000;

function parseTime(value) {
    const match = String(value).match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4})?/);
    if (!match) return 0;

    const [, y, mo, d, h, mi, s = '0', offset] = match;
    const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);

    if (offset) {
        const sign = offset[0] === '-' ? -1 : 1;
        return utc - sign * (+offset.slice(1, 3) * 60 + +offset.slice(3, 5)) * 60000;
    }

    return new Date(+y, +mo - 1, +d, +h, +mi, +s).getTime();
}

function formatMsk(timestamp) {
    const date = new Date(timestamp + 3 * 60 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, '0');

    return date.getUTCFullYear() +
        pad(date.getUTCMonth() + 1) + pad(date.getUTCDate()) +
        pad(date.getUTCHours()) + pad(date.getUTCMinutes()) + pad(date.getUTCSeconds()) +
        ' +0300';
}

function escapeXml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// --- MediaVitrina: обновление ссылок --------------------------------------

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

function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function patchChannel(text, id, url, quality) {
    const channel = new RegExp(
        "(id: '" + escapeRegExp(id) + "', name: '[^']*', quality: ')[^']*('[\\s\\S]*?url: ')[^']*(')"
    );

    if (!channel.test(text)) throw new Error('в ' + STREAMS_FILE + ' не найден блок ' + id);

    return text.replace(channel, `$1${quality}$2${url}$3`);
}

function patchPlaylist(text, id, url) {
    const channel = new RegExp('(tvg-id="' + escapeRegExp(id) + '"[^\\n]*\\n)([^\\n#][^\\n]*)(\\r?\\n|$)');

    if (!channel.test(text)) return null;

    return text.replace(channel, `$1${url}$3`);
}

async function playerApiUrl(playerUrl, refererHost, apiMatch) {
    try {
        const response = await fetch(playerUrl, {
            headers: {
                'user-agent': UA,
                'origin': 'https://player.mediavitrina.ru',
                'referer': 'https://player.mediavitrina.ru/',
                'accept': '*/*'
            }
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
    const headers = {
        'user-agent': UA,
        origin: 'https://player.mediavitrina.ru',
        referer: 'https://player.mediavitrina.ru/',
        accept: '*/*'
    };

    const streamsResponse = await fetch(api, { headers });
    if (!streamsResponse.ok) throw new Error('streams: HTTP ' + streamsResponse.status);

    const streams = await streamsResponse.json();

    if (streams.country && streams.country !== 'RU') {
        throw new Error('API вернул страну ' + streams.country + ', нужен российский IP');
    }

    const masterUrl = (streams.hls || [])[0];
    if (!masterUrl) throw new Error('в ответе нет HLS');
    if (/georestrictions/i.test(masterUrl)) throw new Error('гео-заглушка вместо канала');

    const masterResponse = await fetch(masterUrl, { headers: { 'user-agent': UA } });
    if (!masterResponse.ok) throw new Error('master: HTTP ' + masterResponse.status);

    const master = await masterResponse.text();
    const variant = bestVariant(master, masterUrl);

    if (!variant) throw new Error('в master-плейлисте нет вариантов');

    const check = await fetch(variant.url, { headers: { 'user-agent': UA } });
    if (!check.ok) throw new Error('вариант: HTTP ' + check.status);
    if (check.body) await check.body.cancel();

    return {
        url: variant.url,
        quality: variant.quality,
        expiry: tokenExpiry(variant.url)
    };
}

async function fetchServiceStreams() {
    const headers = STREAMS_SERVICE_KEY ? { 'x-proxy-key': STREAMS_SERVICE_KEY } : {};
    const response = await fetch(STREAMS_SERVICE_URL, { headers });

    if (!response.ok) throw new Error('HTTP ' + response.status);

    const data = await response.json();

    if (!data || !data.streams) throw new Error('в ответе нет streams');

    return data;
}

async function refreshStreams() {
    let service = null;

    if (STREAMS_SERVICE_URL) {
        try {
            service = await fetchServiceStreams();
            console.log(`Потоки: источник — сервис токенов (${Object.keys(service.streams).length} каналов)`);

            for (const [id, message] of Object.entries(service.errors || {})) {
                console.log(`${id}: сервис не обновил — ${message}`);
            }
        } catch (error) {
            if (/HTTP 403/.test(error.message)) {
                throw new Error('сервис токенов отклонил ключ (HTTP 403)');
            }

            console.log('Потоки: сервис токенов недоступен (' + error.message + '), пробую напрямую');
        }
    }

    const ctcApi = service ? '' : (await playerApiUrl(
        STREAMS_PLAYER,
        'ctc.ru',
        /\/balancer\/v3\/ctc\/ctc\/streams\.json/
    )) || STREAMS_API_CTC;
    const original = readFileSync(STREAMS_FILE, 'utf8');
    const playlistOriginal = readFileSync(PLAYLIST_FILE, 'utf8');
    let text = original;
    let playlist = playlistOriginal;
    let updated = 0;
    let playlistUpdated = 0;
    let failed = 0;

    for (const source of STREAMS) {
        try {
            let stream;

            if (service) {
                stream = service.streams[source.id];
                if (!stream) throw new Error('нет в ответе сервиса');
            } else {
                const api = source.player
                    ? await playerApiUrl(source.player, source.referer || 'vitrina.tv', source.apiMatch)
                    : ctcApi.replace('/ctc/ctc/', '/' + source.channel + '/' + source.slug + '/');

                if (!api) throw new Error('не найден streams.json');

                stream = await resolveStream(api);
            }

            const next = patchChannel(text, source.id, stream.url, stream.quality);
            const playlistNext = patchPlaylist(playlist, source.id, stream.url);

            if (next === text && (!playlistNext || playlistNext === playlist)) {
                console.log(source.id + ': ссылка уже актуальна');
                continue;
            }

            if (next !== text) {
                text = next;
                updated++;
            }

            if (playlistNext && playlistNext !== playlist) {
                playlist = playlistNext;
                playlistUpdated++;
            }

            const until = stream.expiry ? new Date(stream.expiry * 1000).toISOString() : 'неизвестно';
            console.log(`${source.id}: ${stream.quality}, токен до ${until}`);
        } catch (error) {
            failed++;
            console.log(`${source.id}: не обновлено — ${error.message}`);
        }
    }

    if (!updated && !playlistUpdated) {
        console.log('Потоки: обновлять нечего');
        return;
    }

    if (updated) writeFileSync(STREAMS_FILE, text, 'utf8');
    if (playlistUpdated) writeFileSync(PLAYLIST_FILE, playlist, 'utf8');

    const build = updated ? spawnSync(process.execPath, ['build.mjs'], { stdio: 'inherit' }) : null;

    if (build && build.status !== 0) {
        if (updated) writeFileSync(STREAMS_FILE, original, 'utf8');
        if (playlistUpdated) writeFileSync(PLAYLIST_FILE, playlistOriginal, 'utf8');
        throw new Error('сборка плагинов завершилась с кодом ' + build.status);
    }

    console.log(`Потоки: обновлено ${updated}, плейлист ${playlistUpdated}, ошибок ${failed}`);
}

try {
    await refreshStreams();
} catch (error) {
    console.log('Потоки: ' + error.message);
}

if (process.argv.includes('--streams-only') || process.argv.includes('--sts-only')) {
    console.log('Обновлены только потоки, программа передач не менялась');
    process.exit(0);
}

const epgFileArg = process.argv.find((arg) => arg.startsWith('--epg-file='));
const epgFile = epgFileArg ? epgFileArg.slice('--epg-file='.length) : process.env.EPG_FILE;
const tempOutput = OUTPUT + '.tmp';

let source;
let response;

if (epgFile) {
    source = createReadStream(epgFile);
} else {
    response = await fetch(SOURCE);
    if (!response.ok) throw new Error('EPG: HTTP ' + response.status);
    source = Readable.fromWeb(response.body);
}

const input = source.pipe(zlib.createGunzip());
const lines = readline.createInterface({ input, crlfDelay: Infinity });
const output = createWriteStream(tempOutput, 'utf8');

source.on('error', (error) => input.destroy(error));

let programs = 0;
let complete = false;

try {
    output.write('<?xml version="1.0" encoding="UTF-8"?>\n<tv generator-info-name="federal20">\n');

    for (const channel of channels) {
        output.write(`<channel id="${channel.id}"><display-name>${escapeXml(channel.name)}</display-name></channel>\n`);
    }

    for await (const line of lines) {
        if (line.includes('</tv>')) complete = true;
        if (!line.startsWith('<programme ')) continue;

        const channelMatch = line.match(/channel="([^"]+)"/);
        if (!channelMatch) continue;

        const channel = byEpg.get(channelMatch[1]);
        if (!channel) continue;

        const startMatch = line.match(/start="([^"]+)"/);
        const stopMatch = line.match(/stop="([^"]+)"/);
        if (!startMatch || !stopMatch) continue;

        const start = parseTime(startMatch[1]);
        const stop = parseTime(stopMatch[1]);

        if (!start || !stop || stop < from || start > to) continue;

        const titleMatch = line.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        if (!titleMatch) continue;

        const offsetMs = (channel.offset || 0) * 3600000;
        const startOut = offsetMs ? formatMsk(start + offsetMs) : startMatch[1];
        const stopOut = offsetMs ? formatMsk(stop + offsetMs) : stopMatch[1];

        output.write(
            `<programme start="${startOut}" stop="${stopOut}" channel="${channel.id}">` +
            `<title>${titleMatch[1].trim()}</title></programme>\n`
        );
        programs++;
    }

    if (!complete) throw new Error('источник оборван — нет </tv>');

    output.end();
    await once(output, 'finish');
} catch (error) {
    output.on('error', function () {});
    source.destroy();
    input.destroy();
    output.end();
    try {
        await once(output, 'finish');
    } catch (closeError) {
        // файл всё равно удаляем ниже
    }
    rmSync(tempOutput, { force: true });
    console.error('EPG: ' + error.message + '. Программа передач не изменена.');
    process.exit(1);
}

renameSync(tempOutput, OUTPUT);
input.destroy();

console.log(`EPG: ${programs} передач, каналов ${channels.length}, файл ${OUTPUT}`);
