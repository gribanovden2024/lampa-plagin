const worker = require('./worker-core.js');

/**
 * HTTP-адаптер Yandex Cloud Functions для того же прокси, что и
 * ../cloudflare-worker/worker.js.
 *
 * worker-core.js — копия worker.js с заменой `export default {` на
 * `module.exports = {`. См. README.md в этой папке.
 */
exports.handler = async function (event) {
    const method = (event.httpMethod || 'GET').toUpperCase();
    const headers = event.headers || {};
    let body;

    if (event.body != null) {
        body = event.isBase64Encoded
            ? Buffer.from(event.body, 'base64').toString('utf8')
            : event.body;
    }

    const path = event.path || event.url || '/';
    const req = new Request('https://functions.yandexcloud.net' + path, {
        method: method,
        headers: headers,
        body: (method === 'GET' || method === 'HEAD') ? undefined : body
    });

    const res = await worker.fetch(
        req,
        { PROXY_KEY: process.env.PROXY_KEY },
        { waitUntil: function () {} }
    );

    const out = {
        statusCode: res.status,
        headers: {},
        body: await res.text(),
        isBase64Encoded: false
    };

    res.headers.forEach(function (value, key) {
        out.headers[key] = value;
    });

    return out;
};
