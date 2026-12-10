# Прокси Кинопоиска на Yandex Cloud Functions

Тот же CORS-прокси, что и `../cloudflare-worker/worker.js`, но запущенный как
функция Yandex Cloud (Node.js 22). Нужен, когда `*.workers.dev` блокируется
провайдером, а своего домена или зоны Cloudflare нет.

## Что нужно

- аккаунт Yandex Cloud с привязанным платёжным аккаунтом;
- каталог и роль `functions.admin` (или `editor`);
- консоль Yandex Cloud или `yc` CLI.

## Состав функции

- `index.js` — HTTP-адаптер Yandex Cloud Functions (уже в репозитории);
- `worker-core.js` — копия `../cloudflare-worker/worker.js`, в которой
  `export default {` заменён на `module.exports = {`.

Сборка `worker-core.js` из корня репозитория:

```powershell
Copy-Item proxy\cloudflare-worker\worker.js proxy\yandex-cloud\worker-core.js
(Get-Content proxy\yandex-cloud\worker-core.js -Raw).Replace('export default {', 'module.exports = {') |
  Set-Content proxy\yandex-cloud\worker-core.js -NoNewline
```

## Деплой через консоль

1. **Cloud Functions** → **Создать функцию** → имя `kp-proxy`.
2. **Создать версию**:
   - среда `nodejs22`, точка входа `index.handler`;
   - память **1024 МБ**, таймаут **60 с**, конкурентность **6**;
   - переменная окружения `PROXY_KEY` — длинная случайная строка;
   - загрузить `index.js` и `worker-core.js` (или ZIP с ними).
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

Настройки → Кинопоиск → **Свой прокси**:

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

## Особенности

- Cloudflare Cache API в Node недоступен, поэтому серверного кэша нет: плагин
  кэширует списки в localStorage, а функция каждый раз ходит в Кинопоиск.
  Для одного пользователя это нормально.
- Free tier Yandex Cloud Functions: 1 млн вызовов, 10 ГБ×час выполнения,
  100 ГБ исходящего трафика в месяц. При 1 ГБ памяти и 2–3 с на синхронизацию
  запас большой.
- Функция публичная, поэтому `PROXY_KEY` обязателен: иначе прокси сможет
  использовать любой, кто узнает URL.
