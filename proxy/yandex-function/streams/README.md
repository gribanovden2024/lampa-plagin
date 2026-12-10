# Сервис токенов MediaVitrina (Yandex Cloud Functions)

Функция возвращает свежие HLS-ссылки для каналов «ТВ онлайн». Нужна потому,
что балансировщик MediaVitrina принимает запросы только:

- с `Origin`/`Referer: https://player.mediavitrina.ru` — браузер Лампы так не может;
- с российского IP — GitHub Actions и Cloudflare Worker не подходят.

Функция крутится в Yandex Cloud (российский egress), вызывается из
`update-epg.yml` раз в сутки. GitHub Actions по-прежнему коммитит результат.

Текущий экземпляр: `lampa-streams`, функция
`d4etlr5q7sdien080otm`, версия 2 (одна повторная попытка на канал),
URL `https://functions.yandexcloud.net/d4etlr5q7sdien080otm`.

## Экономия ресурсов

- 128 МБ памяти, таймаут 60 с, concurrency 1;
- один вызов в сутки (тёплый — около 1 с, холодный — до 11 с);
- без provisioned instances, API Gateway, базы и Object Storage;
- код одним файлом `index.js`, без зависимостей;
- укладывается в бесплатный лимит Yandex Cloud Functions для такого объёма.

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
# без ключа — 403
curl https://functions.yandexcloud.net/d4etlr5q7sdien080otm?health=1

# с ключом — состояние
curl -H "X-Proxy-Key: <ключ>" \
  "https://functions.yandexcloud.net/d4etlr5q7sdien080otm?health=1"

# полное разрешение всех каналов
curl -H "X-Proxy-Key: <ключ>" \
  https://functions.yandexcloud.net/d4etlr5q7sdien080otm
```

Ответ: `{ ok, version, resolvedAt, streams: { "<id>": { url, quality, expiry } }, errors }`.
В `errors` попадают только каналы, которые не удалось разрешить после повтора;
остальные ссылки при этом возвращаются.

## Подключение к GitHub Actions

URL функции закреплён в `update-epg.yml`. В настройках репозитория →
Secrets and variables → Actions нужно добавить один секрет:

- `STREAMS_SERVICE_KEY` — значение `STREAMS_KEY` функции.

`update-epg.yml` передаёт URL и ключ в `scripts/update-epg.mjs`.

- Если ключ не задан, функция отвечает `403`; скрипт пишет
  «сервис токенов отклонил ключ» и не пытается перебирать каналы напрямую.
- Если сервис недоступен по другой причине, скрипт пробует разрешить потоки
  напрямую (работает только с российского IP).
- Без обновления токенов ночной workflow всё равно обновит EPG.

## Ротация ключа

1. Изменить `STREAMS_KEY` в настройках функции и выпустить новую версию.
2. Обновить секрет `STREAMS_SERVICE_KEY` в GitHub.

Ключ хранится только в переменной функции и в секрете GitHub; в репозиторий
он не попадает.
