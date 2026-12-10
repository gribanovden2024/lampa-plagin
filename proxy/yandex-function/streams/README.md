# Сервис токенов MediaVitrina (Yandex Cloud Functions)

Функция возвращает свежие HLS-ссылки для каналов «ТВ онлайн». Нужна потому,
что балансировщик MediaVitrina принимает запросы только:

- с `Origin`/`Referer: https://player.mediavitrina.ru` — браузер Лампы так не может;
- с российского IP — GitHub Actions и Cloudflare Worker не подходят.

Функция крутится в Yandex Cloud (российский egress), вызывается из
`update-epg.yml` раз в сутки. GitHub Actions по-прежнему коммитит результат.

## Экономия ресурсов

- 128 МБ памяти, таймаут 60 с, concurrency 1;
- один вызов в сутки;
- без provisioned instances, API Gateway, базы и Object Storage;
- код одним файлом `index.js`, без зависимостей.

## Развёртывание

Через MCP/консоль Yandex Cloud:

1. Создать функцию, например `lampa-streams`, в каталоге `default`.
2. Загрузить `index.js`, runtime `nodejs22`, entrypoint `index.handler`.
3. Память `128 МБ`, таймаут `60 с`, concurrency `1`.
4. Переменная окружения `STREAMS_KEY` — длинный случайный ключ.
5. Выдать роль `functions.functionInvoker` субъекту `allUsers`
   (публичный HTTPS-вызов `https://functions.yandexcloud.net/<id>`).

Проверка:

```bash
curl -H "X-Proxy-Key: <ключ>" https://functions.yandexcloud.net/<id>
```

Ответ: `{ ok, version, resolvedAt, streams: { "<id>": { url, quality, expiry } }, errors }`.

## Подключение к GitHub Actions

URL функции закреплён в `update-epg.yml`. В настройках репозитория →
Secrets and variables → Actions нужно добавить один секрет:

- `STREAMS_SERVICE_KEY` — значение `STREAMS_KEY` функции.

`update-epg.yml` передаёт URL и ключ в `scripts/update-epg.mjs`. Если ключ
не задан или сервис недоступен, скрипт пробует разрешить потоки напрямую
(работает только с российского IP).
