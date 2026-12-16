# CORS-прокси Кинопоиска на Yandex Cloud Functions

Плагину «Кинопоиск» нужно обращаться к API Кинопоиска (`graphql.kinopoisk.ru`),
а он не отдаёт CORS-заголовки — браузер Лампы такой запрос блокирует. Этот прокси
запускается как функция Yandex Cloud (Node.js 22) и принимает OAuth-токен только
у вас: в теле POST или заголовке `Authorization`, но не в URL.

## Что нужно

- аккаунт Yandex Cloud с привязанным платёжным аккаунтом;
- каталог и роль `functions.admin` (или `editor`);
- консоль Yandex Cloud или `yc` CLI.

## Состав функции

- `index.js` — HTTP-адаптер Yandex Cloud Functions;
- `proxy.js` — код прокси с `module.exports = {`, лежит рядом
  и загружается в функцию вместе с `index.js`.

Оба файла уже в репозитории. При деплое загружайте папку
`proxy/yandex-cloud` целиком (или ZIP с двумя файлами).

## Деплой через консоль

1. **Cloud Functions** → **Создать функцию** → имя `kp-proxy`.
2. **Создать версию**:
   - среда `nodejs22`, точка входа `index.handler`;
   - память **1024 МБ**, таймаут **60 с**, конкурентность **6**;
   - переменная окружения `PROXY_KEY` — длинная случайная строка;
   - загрузить `index.js` и `proxy.js` (или ZIP с ними).
3. **Права доступа** → добавить **allUsers** с ролью
   `functions.functionInvoker` (публичный вызов).
4. Скопировать ссылку вызова `https://functions.yandexcloud.net/<id>`.

## Деплой через yc CLI

```bash
yc serverless function create --name kp-proxy

yc serverless function version create \
  --function-name kp-proxy \
  --runtime nodejs22 \
  --entrypoint index.handler \
  --memory 1GB \
  --execution-timeout 60s \
  --concurrency 6 \
  --environment PROXY_KEY=<случайная-строка> \
  --source-path ./proxy/yandex-cloud

yc serverless function allow-unauthenticated-invoke kp-proxy
yc serverless function get kp-proxy --format json
```

## Подключение в плагине

Настройки → **Кинопоиск** → блок **Свой прокси**:

- **Адрес прокси** — `https://functions.yandexcloud.net/<id>` (без `/kp`);
- **Ключ прокси** — значение `PROXY_KEY`.

Путь после ID Яндекс не принимает (`invalid functionID`), поэтому адрес — ровно
URL функции.

## Проверка

```bash
curl https://functions.yandexcloud.net/<id> -X POST \
  -H 'content-type: application/json' \
  -d '{"key":"<PROXY_KEY>"}'
# {"errors":[{"message":"oauth token is missing"}]}
```

`OPTIONS` должен вернуть `204` с CORS-заголовками. Запрос без ключа —
`403 forbidden`.

## Как это работает

1. `UserCanCreateKid` — по OAuth-токену узнаём `kpId` пользователя.
2. `UserReactionMoviesPage` — список реакций. Поле `list` в теле POST выбирает
   тип: `watched` → `WATCHED` («Просмотрено»), `votes` → `VOTE` (личные оценки,
   действие `ratings`), иначе `PLANNED_TO_WATCH` («Буду смотреть»).
   Кинопоиск отдаёт максимум 20 за запрос, поэтому прокси добирает страницы
   пачками по 6 параллельно (до 700 позиций).
3. Ответ переупаковывается в структуру `data.userProfile.userData.plannedToWatch`
   для совместимости с плагином. Дополнительно в каждом фильме возвращаются
   `poster`, `rating`, `year`, `series`, а в `meta` — `version`, `list`,
   `complete`/`hasMore`.

### Отметить просмотренным

```json
{"oauth": "...", "action": "watched", "movieId": 435, "rate": 8}
```

Прокси по очереди вызывает мутации `MovieRemovePlannedToWatch` (ошибка
игнорируется — фильма могло уже не быть в списке), `MovieSetWatched` и, если
`rate` от 1 до 10, `MovieSetVote`. `rate: 0` означает «без оценки».

Ответ всегда `200` с полем `meta`:

```json
{"data": {"movieId": 435, "rate": 8},
 "meta": {"version": 8, "action": "watched", "ok": true, "partial": false,
          "watched": true, "vote": true, "planned_removed": true, "message": ""}}
```

`ok: false` — Кинопоиск отклонил действие; `partial: true` — фильм отмечен
просмотренным, но оценку поставить не удалось.

### Оценка в списке «Просмотрено»

```json
{"oauth": "...", "action": "rate", "movieId": 435, "rate": 8}
```

Меняет только оценку (`MovieSetVote`) фильма, уже отмеченного просмотренным:
списки и порядок «Просмотрено» не затрагиваются. `rate: 0` снимает оценку
мутацией `MovieRemoveVote`. После успешного изменения двигается ревизия, чтобы
кэш `ratings` перечитался.

```json
{"data": {"movieId": 435, "rate": 8},
 "meta": {"version": 9, "action": "rate", "ok": true, "vote": true, "rate": 8, "message": ""}}
```

### Добавить в «Буду смотреть»

```json
{"oauth": "...", "action": "planned", "movieId": 435}
```

Добавляет фильм в «Буду смотреть» мутацией `MovieSetPlannedToWatch`; после
успешного действия двигается ревизия кэша списков. Используется при добавлении
фильма в список «Позже» Лампы.

```json
{"data": {"movieId": 435},
 "meta": {"version": 9, "action": "planned", "ok": true, "planned": true, "message": ""}}
```

### Поиск kinopoisk_id по TMDB-id

```json
{"allohaTmdb": "68724"}
```

Прокси запрашивает alloha `?tmdb=68724` и возвращает её ответ (в `data.id_kp`
лежит kinopoisk_id) — для карточек Лампы без поля `kinopoisk_id`.

### Личные оценки

```json
{"oauth": "...", "action": "ratings"}
```

Прокси запрашивает реакции `VOTE` тем же `UserReactionMoviesPage`,
собирает `movie.id → value` и отвечает:

```json
{"data": {"ratings": {"435": 8, "301": 10}},
 "meta": {"version": 8, "action": "ratings", "ok": true, "count": 312, "complete": true}}
```

Карта используется для оранжевого бейджа личной оценки на карточке.

## Особенности Yandex Cloud

- Серверного кэша нет: в Node нет Cache API, поэтому функция каждый раз ходит
  в Кинопоиск. Плагин кэширует списки в `localStorage`; для одного пользователя
  этого достаточно.
- Free tier Yandex Cloud Functions: 1 млн вызовов, 10 ГБ×час выполнения,
  100 ГБ исходящего трафика в месяц. При 1 ГБ памяти и 2–3 с на синхронизацию
  запас большой.
- Потолок списка — 700 позиций.
- Функция публичная, поэтому `PROXY_KEY` обязателен: иначе прокси сможет
  использовать любой, кто узнает URL.
- Токен передаётся в теле POST или заголовке `Authorization`; в URL он
  не попадает и нигде не логируется.
