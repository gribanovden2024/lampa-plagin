/**
 * Обновляет examples/federal20.xml — компактную программу передач
 * для 20 федеральных каналов из examples/federal20.m3u.
 *
 * Заодно обновляет ссылку СТС (MediaVitrina, ctc.ru/online) в src/tvonline.js
 * и пересобирает плагины: токен в ссылке живёт около 7 дней. Если API
 * недоступен (например, запуск с IP вне РФ), программа обновляется,
 * а ссылка остаётся прежней.
 *
 * Источник EPG: https://epg.iptvx.one/epg.xml.gz
 * Запуск: node scripts/update-epg.mjs
 * Только ссылка СТС: node scripts/update-epg.mjs --sts-only
 *
 * Скрипт читает gzip-поток построчно и оставляет только нужные каналы
 * и передачи в окне «12 часов назад … 7 дней вперёд».
 */
import { createWriteStream, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import readline from 'node:readline';
import zlib from 'node:zlib';

const SOURCE = 'https://epg.iptvx.one/epg.xml.gz';
const OUTPUT = 'examples/federal20.xml';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const STS_PLAYER = 'https://player.mediavitrina.ru/ctc/ctcmedia_web/player.html?muted=1';
const STS_API = 'https://media.mediavitrina.ru/balancer/v3/ctc/ctc/streams.json?application_id=&player_referer_hostname=ctc.ru&config_checksum_sha256=undefined&egress_version_id=18449373&';
const STS_FILE = 'src/tvonline.js';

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
    { epg: 'zvezda', name: 'Звезда', id: 'TelekanalZvezda.ru' },
    { epg: 'mir', name: 'Мир', id: 'Mir.ru' },
    { epg: 'tnt', name: 'ТНТ', id: 'TNT.ru' },
    { epg: 'muztv', name: 'Муз-ТВ', id: 'MuzTV.ru' },
    { epg: 'yu', name: 'Ю', id: 'U.ru' }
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

function escapeXml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// --- СТС: обновление ссылки MediaVitrina -----------------------------------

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

function patchSts(text, url, quality) {
    const channel = /(id: 'STS\.ru', name: 'СТС', quality: ')[^']*('[\s\S]*?url: ')[^']*(')/;

    if (!channel.test(text)) throw new Error('в ' + STS_FILE + ' не найден блок STS.ru');

    let patched = text.replace(channel, `$1${quality}$2${url}$3`);
    const fallback = /('STS\.ru': \[')[^']*(',\s*')[^']*(')/;

    if (!fallback.test(patched)) throw new Error('в ' + STS_FILE + ' не найдена резервная ссылка STS.ru');

    return patched.replace(fallback, `$1${url}$2${quality}$3`);
}

async function playerApiUrl() {
    try {
        const response = await fetch(STS_PLAYER, { headers: { 'user-agent': UA } });
        if (!response.ok) return '';

        const html = await response.text();
        const matches = [...html.matchAll(/"streams_api_v2_url"\s*:\s*"([^"]+)"/g)];

        const raw = matches
            .map((match) => match[1].replace(/\\\//g, '/'))
            .find((url) => /\/balancer\/v3\/ctc\/ctc\/streams\.json/.test(url));

        if (!raw) return '';

        return raw
            .replace(/\{\{APPLICATION_ID\}\}/g, '')
            .replace(/\{\{PLAYER_REFERER_HOSTNAME\}\}/g, 'ctc.ru')
            .replace(/\{\{CONFIG_CHECKSUM_SHA256\}\}/g, 'undefined')
            .replace(/&amp;/g, '&');
    } catch (error) {
        return '';
    }
}

async function refreshSts() {
    const api = await playerApiUrl() || STS_API;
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

    const original = readFileSync(STS_FILE, 'utf8');
    const patched = patchSts(original, variant.url, variant.quality);

    if (patched === original) {
        console.log('СТС: ссылка уже актуальна');
        return;
    }

    writeFileSync(STS_FILE, patched, 'utf8');

    const build = spawnSync(process.execPath, ['build.mjs'], { stdio: 'inherit' });

    if (build.status !== 0) {
        writeFileSync(STS_FILE, original, 'utf8');
        throw new Error('сборка плагинов завершилась с кодом ' + build.status);
    }

    const expiry = tokenExpiry(variant.url);
    const until = expiry ? new Date(expiry * 1000).toISOString() : 'неизвестно';

    console.log(`СТС: ${variant.quality}, токен до ${until}, ${STS_FILE} обновлён`);
}

try {
    await refreshSts();
} catch (error) {
    console.log('СТС: ссылка не обновлена — ' + error.message);
}

if (process.argv.includes('--sts-only')) {
    console.log('Обновлена только ссылка СТС, программа передач не менялась');
    process.exit(0);
}

const response = await fetch(SOURCE);
if (!response.ok) throw new Error('EPG: HTTP ' + response.status);

const input = Readable.fromWeb(response.body).pipe(zlib.createGunzip());
const lines = readline.createInterface({ input, crlfDelay: Infinity });
const output = createWriteStream(OUTPUT, 'utf8');

output.write('<?xml version="1.0" encoding="UTF-8"?>\n<tv generator-info-name="federal20">\n');

for (const channel of channels) {
    output.write(`<channel id="${channel.id}"><display-name>${escapeXml(channel.name)}</display-name></channel>\n`);
}

let programs = 0;

for await (const line of lines) {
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

    output.write(
        `<programme start="${startMatch[1]}" stop="${stopMatch[1]}" channel="${channel.id}">` +
        `<title>${titleMatch[1].trim()}</title></programme>\n`
    );
    programs++;
}

output.write('</tv>\n');
output.end();

input.destroy();

await once(output, 'finish');
console.log(`EPG: ${programs} передач, каналов ${channels.length}, файл ${OUTPUT}`);
