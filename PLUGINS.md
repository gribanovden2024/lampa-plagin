# Внешние плагины для Lampa

Список из 15 плагинов и сервисов, упомянутых при обзоре. Ссылки и описания
проверены 13.12.2026 по README авторов, GitHub API и прямым запросам к файлам
плагинов. Это не рекомендация и не аудит безопасности: плагин — произвольный
JavaScript с доступом к `localStorage`, токенам и сети.

Установка в Лампе: **Настройки → Расширения → «Добавить плагин»** → вставить URL →
перезапустить Лампу.

## Краткий список

| Плагин | Назначение | Установка | Исходники |
|---|---|---|---|
| **Frames** | Кадры и скриншоты в карточках | [jsDelivr](https://cdn.jsdelivr.net/gh/vlad-sumkin/lampa-plugins@main/frames.js) | [vlad-sumkin/lampa-plugins](https://github.com/vlad-sumkin/lampa-plugins) |
| **Tricks** | Мелкие доработки интерфейса и настроек | [tricks.js](https://andreyurl54.github.io/diesel5/tricks.js) | [andreyurl54/diesel5](https://github.com/andreyurl54/diesel5) |
| **Smart Recs** | Персональные рекомендации | [smart-recs.js](https://smackftw.github.io/lampa-smart-recs/smart-recs.js) | [smackftw/lampa-smart-recs](https://github.com/smackftw/lampa-smart-recs) |
| **Showy** | Онлайн-просмотр (есть 4K) | [m.js](http://showy.online/m.js) | сайт `showy.online` |
| **RuTube** | RuTube как источник + HLS-сервис | `http://<адрес>:5220/plugin.js` | [myratmyradov1997/rutube-lampa-plugin](https://github.com/myratmyradov1997/rutube-lampa-plugin) |
| **VK Video** (ervnkv) | Каталог VK Видео | [vkvideo.js](https://lampa-vkvideo.vercel.app/vkvideo.js) | [ervnkv/lampa-vkvideo](https://github.com/ervnkv/lampa-vkvideo) |
| **VK Video** (Sophiedevops) | Каталог, поиск, эфиры VK | [vkvideo.js](https://raw.githack.com/Sophiedevops/lampa-vkvideo-plugin/main/vkvideo.js) | [Sophiedevops/lampa-vkvideo-plugin](https://github.com/Sophiedevops/lampa-vkvideo-plugin) |
| **Bilibili / Dailymotion / Glu.tv** | Набор ES5-плагинов для Smart TV | [репозиторий](https://github.com/Sophiedevops/lampa-ai-video-plugins) | [Sophiedevops/lampa-ai-video-plugins](https://github.com/Sophiedevops/lampa-ai-video-plugins) |
| **TorrStreamLite** | TorrServer-совместимый стриминг торрентов | [Releases](https://github.com/andeliseev/TorrStreamLite/releases/latest) | [andeliseev/TorrStreamLite](https://github.com/andeliseev/TorrStreamLite) |
| **One Button** | Фильм в один клик через TorrServer | [one-button.js](https://lampa-one-button.vercel.app/one-button.js) | [foreveryoungxxx/lampa-one-button](https://github.com/foreveryoungxxx/lampa-one-button) |
| **Track Remember** | Запоминает дорожку и субтитры | [track_remember.js](https://emoorpheus.github.io/lampa-track-remember/track_remember.js) | [emoorpheus/lampa-track-remember](https://github.com/emoorpheus/lampa-track-remember) |
| **TimeCode** (Lampac) | Сохранение позиции просмотра | модуль Lampac | [документация](https://docs.lampac.dev/modules/timecode) |
| **Sync** (Lampac) | Синхронизация закладок и истории | модуль Lampac | [документация](https://docs.lampac.dev/modules/sync) |
| **History Transfer** | Перенос истории по коду | [history-transfer.js](https://fikus-sup4ik.github.io/lampa-history-transfer/history-transfer.js) | [Fikus-sup4ik/lampa-history-transfer](https://github.com/Fikus-sup4ik/lampa-history-transfer) |
| **lampa-mcp-server** | MCP-сервер для AI-разработки под Lampa | не плагин | [pavelpikta/lampa-mcp-server](https://github.com/pavelpikta/lampa-mcp-server) |
| **skazhi** | Офлайн-голосовое управление Android TV | не плагин | [bobrynya/skazhi](https://github.com/bobrynya/skazhi) |

---

## 1. Frames — кадры из фильмов, сериалов и дорам

- **Что делает:** добавляет в карточки широкоформатную карусель кадров и полноэкранную
  галерею. Кадры берутся из фильмов, сериалов, аниме, мультфильмов и дорам.
- **Совместимость:** карточки TMDB, CUB, Кинопоиска и ADrama.
- **Установка:**
  `https://cdn.jsdelivr.net/gh/vlad-sumkin/lampa-plugins@main/frames.js`
  (резерв: `https://raw.githubusercontent.com/vlad-sumkin/lampa-plugins/main/frames.js`).
- **Исходники:** [vlad-sumkin/lampa-plugins](https://github.com/vlad-sumkin/lampa-plugins)
- **Особенности:** один файл без зависимостей, стили встроены; автор рекомендует
  jsDelivr как основной CDN.

## 2. Tricks — «приятные мелочи» в настройках

- **Что делает:** набор мелких доработок интерфейса. По коду плагина: подписи и SVG-иконки
  для кнопок «Смотреть», «Торренты», «Трейлеры», Bazon и Filmix; скрытие ленты
  трейлеров-новинок на главной; правки стилей и поведения кнопки «Назад».
- **Установка:** `https://andreyurl54.github.io/diesel5/tricks.js`
- **Исходники:** [andreyurl54/diesel5](https://github.com/andreyurl54/diesel5)
- **Особенности:** файл крупный (~80 КБ), отдельного README у автора нет; часть
  настроек появляется в разделе `Multi_Menu_Component`. Перед установкой стоит
  просмотреть код — плагин активно правит DOM главного экрана.

## 3. Smart Recs — персональные рекомендации

- **Что делает:** рекомендации, которые обучаются на оценках «Нравится / Не нравится»
  и текущем настроении. Добавляет пункт «Рекомендации», строку подборок на главной
  и свой раздел настроек.
- **Возможности:** фильтры по типам (фильмы, сериалы, аниме, мультфильмы), жанрам
  (хочу / исключить / неважно) и минимальному рейтингу (5+…8+); лента трейлеров
  с кнопками «Смотреть», «Нравится», «Дальше»; настроение действует 48 часов;
  незаконченная сессия сохраняется как черновик.
- **Установка:** `https://smackftw.github.io/lampa-smart-recs/smart-recs.js`
- **Исходники:** [smackftw/lampa-smart-recs](https://github.com/smackftw/lampa-smart-recs)

## 4. Showy — онлайн-просмотр

- **Что делает:** онлайн-просмотр фильмов; по описанию каталога — есть 4K.
  `m.js` — загрузчик: он подключает `online.js` с того же хоста.
- **Установка:** `http://showy.online/m.js`
- **Особенности:** сайт работает **только по HTTP** — HTTPS-соединение не
  устанавливается. В HTTPS-сборках Лампы и на части телевизоров потребуется
  разрешить смешанный контент или использовать внешний плеер. Это сторонний
  источник, качество и доступность зависят от `showy.online`.

## 5. RuTube — источник и HLS-сервис

- **Что делает:** добавляет RuTube в Лампу как источник: кнопка «RuTube» в меню
  «Смотреть» карточки, отдельный источник в штатном поиске, список загрузок одного
  названия с автором и длительностью, выбор фактического разрешения и кодека.
  HLS целиком идёт через ваш сервис: плейлисты переписаны, сегменты отдаются
  с поддержкой `Range`, поэтому работает перемотка.
- **Установка:** сначала запустить сервис `server.py` (Python 3.10+, порт 5220),
  затем в Лампе добавить `http://<адрес-сервиса>:5220/plugin.js`.
- **Исходники:** [myratmyradov1997/rutube-lampa-plugin](https://github.com/myratmyradov1997/rutube-lampa-plugin)
- **Особенности:** нужен свой хост, доступный телевизору по сети; на диске ничего
  не хранится, состояние живёт в памяти процесса. Это не «облачный» плагин —
  без сервиса он не работает.

## 6. VK Video — два независимых плагина

### 6.1. ervnkv/lampa-vkvideo

- **Что делает:** пункт «VK Видео» в меню, каталог полками (история, рекомендации,
  «Тренды», «Трансляции», «Детям», «Фильмы и сериалы», «Телеканалы», «Семья и дети»
  и 11 тематических разделов), карточки 16:9 с длительностью, каналом и просмотрами,
  своя страница просмотра с плеером VK, описанием, лайками и комментариями.
- **Установка:** `https://lampa-vkvideo.vercel.app/vkvideo.js`
- **18+ вариант:** `https://lampa-vkvideo.vercel.app/vkvideo18.js`
- **Исходники:** [ervnkv/lampa-vkvideo](https://github.com/ervnkv/lampa-vkvideo)
- **Особенности:** работает без входа в VK через анонимный токен; просмотренные
  ролики попадают в штатную историю Лампы. Для своего домена можно форкнуть проект
  и задеплоить на Vercel.

### 6.2. Sophiedevops/lampa-vkvideo-plugin

- **Что делает:** неофициальный плагин VK Видео: каталог, глобальный поиск Лампы,
  прямые трансляции, VOD, бесконечный скролл с дедупликацией, выбор качества
  144p–4K, HLS/NativeHLS.
- **Установка:** `https://raw.githack.com/Sophiedevops/lampa-vkvideo-plugin/main/vkvideo.js`
  (резерв: `https://cdn.statically.io/gh/Sophiedevops/lampa-vkvideo-plugin@main/vkvideo.js`).
- **Исходники:** [Sophiedevops/lampa-vkvideo-plugin](https://github.com/Sophiedevops/lampa-vkvideo-plugin)
- **Особенности:** на Android TV запросы идут через нативный HTTP-транспорт без
  JSONP-фолбэка; есть экранирование данных, валидация ссылок и белый список
  `iframe`/`postMessage` для `vkvideo.ru` и `vk.com`. Языки: ru, uk, en, be.

## 7. Bilibili / Dailymotion / Glu.tv — набор Sophiedevops

- **Что делает:** шесть ES5-плагинов по единой архитектуре для Android TV, Smart TV,
  Desktop Web и Vimu:

  | Файл | Источник | Особенности |
  |---|---|---|
  | `bilibili.js` | Bilibili | 720p MP4 без авторизации и преролл-рекламы; приоритет русской озвучки; 14 тематических полок |
  | `dailymotion.js` | Dailymotion | HLS fMP4 до 1080p; приоритет `languages=ru`; 18 полок |
  | `glutv.js` | Glu.tv | AI Cinema |
  | `aiscenix.js` | Aiscenix | AI-фильмы и сериалы |
  | `aifilmflix.js` | AIFilmFlix | ИИ-кино и сериалы |
  | `huangguo.js` | Huangguo Drama | **18+**, AI-короткометражки |

- **Установка (пример):**
  `https://raw.githack.com/Sophiedevops/lampa-ai-video-plugins/main/bilibili.js`
  Аналогично заменяется имя файла: `dailymotion.js`, `glutv.js`, `aiscenix.js`,
  `aifilmflix.js`, `huangguo.js`.
- **Исходники:** [Sophiedevops/lampa-ai-video-plugins](https://github.com/Sophiedevops/lampa-ai-video-plugins)
- **Особенности:** у каждого плагина три CDN-варианта (Githack, Statically, GitHub Raw);
  автор рекомендует Githack для обхода блокировок на ТВ.

## 8. TorrStreamLite — торрент-стриминг без записи на диск

- **Что делает:** стримит торренты на Mac или телевизор, не сохраняя видео на диск:
  96 МиБ RAM-кэша, докачка только просматриваемых частей, перемотка в любую точку.
  Отвечает клиентам **как TorrServer на том же порту**, поэтому подходит для Лампы
  и других приложений, рассчитанных на TorrServer.
- **Установка:** готовые сборки в [Releases](https://github.com/andeliseev/TorrStreamLite/releases/latest):
  macOS 12+ (Apple Silicon), экспериментальная сборка для роутеров Keenetic (ARM64 + Entware).
- **Исходники:** [andeliseev/TorrStreamLite](https://github.com/andeliseev/TorrStreamLite)
- **Сайт:** https://andeliseev.github.io/torrstream-lite/
- **Особенности:** это не плагин Лампы, а отдельный сервер; в Лампе указывается его
  адрес вместо TorrServer.

## 9. One Button — фильм с одного нажатия

- **Что делает:** добавляет в карточку фильма/сериала большую кнопку «▶ Смотреть».
  Плагин сам выбирает раздачу: предпочитаемое качество (4K/1080p/720p/480p;
  если выбранного нет — ближайшее доступное), русская озвучка, без CAM/TS,
  живыми сидами; официальный дубляж ставит выше любительского.
  Для сериалов включает следующую непросмотренную серию, сверяет название и год,
  при сбое пробует до трёх раздач, запоминает выбор и показывает таймер ожидания.
- **Установка:** в этом наборе плагин **перенесён в репозиторий** —
  `src/one-button.js`, ставится вместе с `lampa-plagin.js`; отдельно —
  `https://lampa-one-button.vercel.app/one-button.js`.
- **Исходники:** [foreveryoungxxx/lampa-one-button](https://github.com/foreveryoungxxx/lampa-one-button)
- **Лицензия:** MIT, Copyright © 2026 foreveryoungxxx
  ([текст](../LICENSES/one-button-MIT.txt)).
- **Требования:** рабочий **TorrServer** (TorrServe / MatriX), подключённый в настройках Лампы.
- **Для кого:** задуман для пожилых пользователей, которым не нужны трекеры, форматы
  и выбор озвучки.

## 10. Track Remember — дорожка и субтитры между сериями

- **Что делает:** запоминает выбранную аудиодорожку и субтитры (включая «Выкл.»)
  и восстанавливает их в следующих сериях и сезонах.
- **Поддержка:** LG webOS Luna IPC, TorrServer (MKV/MP4 + внешние ASS/SRT), HTML5,
  HLS/DASH и онлайн-балансеры с озвучками; интерфейс на русском и английском.
- **Установка:** `https://emoorpheus.github.io/lampa-track-remember/track_remember.js`
  (стабильная версия; для фиксации версии — jsDelivr `@v1.1.0`).
- **Исходники:** [emoorpheus/lampa-track-remember](https://github.com/emoorpheus/lampa-track-remember)
- **Особенности:** один автономный ES5-файл без серверной части. Автор **не рекомендует**
  ссылку `raw.githubusercontent.com`: GitHub отдаёт её как `text/plain` с `nosniff`,
  поэтому используйте GitHub Pages или jsDelivr.

## 11. TimeCode (Lampac) — сохранение позиции просмотра

- **Что делает:** серверный модуль Lampac, который хранит таймкоды и позволяет
  продолжать просмотр с того же места на разных устройствах.
- **Подключение:** модуль включается в конфигурации Lampac; отдельного `.js`-плагина
  ставить не нужно.
- **Документация:** https://docs.lampac.dev/modules/timecode
- **Исходники:** [lampac-nextgen/lampac](https://github.com/lampac-nextgen/lampac)
- **Смежное:** модуль `TimecodeUser` из [Igorek1986/lampa-plugins](https://github.com/Igorek1986/lampa-plugins)
  использует эндпоинты `/timecode/all_views` и `/timecode/batch_add` для экспорта
  и импорта таймкодов.

## 12. Sync (Lampac) — синхронизация закладок и истории

- **Что делает:** кросс-девайсная синхронизация закладок и истории просмотра;
  данные хранятся в SQLite на сервере Lampac.
- **Подключение:** модуль Lampac, включается в конфигурации сервера.
- **Документация:** https://docs.lampac.dev/modules/sync
- **Исходники:** [lampac-nextgen/lampac](https://github.com/lampac-nextgen/lampac)
- **Особенности:** альтернатива облачным синхронизаторам — всё живёт на вашем сервере;
  для работы нужен Lampac, а не только клиентская Лампа.

## 13. History Transfer — перенос истории по одноразовому коду

- **Что делает:** переносит историю просмотра, таймкоды и закладки на новое
  устройство по одноразовому коду из 6 символов; есть запасной вариант через файл.
- **Что переносится:** `favorite` (закладки, «нравится», «позже», история, метки
  «смотрю / просмотрено / запланировано / продолжение / брошено», карточки),
  `file_view`, `online_view`, `torrents_view`, `online_watched_last`.
  Настройки, токены, аккаунт и список плагинов **не переносятся**.
- **Установка:** `https://fikus-sup4ik.github.io/lampa-history-transfer/history-transfer.js`
  (резерв: `https://cdn.jsdelivr.net/gh/Fikus-sup4ik/lampa-history-transfer@main/history-transfer.js`).
- **Исходники:** [Fikus-sup4ik/lampa-history-transfer](https://github.com/Fikus-sup4ik/lampa-history-transfer)
- **Требования:** свой Cloudflare Worker + KV (бесплатный аккаунт Cloudflare,
  Node.js 18+ или развёртывание через дашборд). Шифрование: PBKDF2-SHA256
  (100 000 итераций) + AES-GCM; сервер видит только зашифрованные данные.

## 14. lampa-mcp-server — MCP-сервер для разработки под Lampa

- **Что делает:** даёт AI-агентам (Claude, Cursor и др.) структурированный
  **read-only** доступ к исходникам Лампы: 16 инструментов и набор ресурсов
  (`lampa://plugin-guide`, `lampa://pitfalls`, `lampa://events`, `lampa://landmarks`,
  `lampa://edit-rules`, `lampa://api-surface`).
- **Режимы:** локальный stdio-процесс для Cursor/Claude Desktop или удалённый
  Streamable HTTP MCP на Cloudflare Workers (`/mcp`) с авторизацией по GitHub PAT.
- **Установка:** не плагин Лампы; ставится как MCP-сервер по инструкции репозитория.
- **Исходники:** [pavelpikta/lampa-mcp-server](https://github.com/pavelpikta/lampa-mcp-server)
- **Зачем:** помогает агенту понять устройство Лампы до правок — полезно при
  разработке собственных плагинов, как в этом репозитории.

## 15. skazhi — офлайн-голосовое управление Android TV

- **Что делает:** возвращает голосовое управление на Android TV без Google
  (например, Xiaomi с китайской прошивкой). Удержание кнопки микрофона на пульте →
  запись → распознавание **офлайн** на Raspberry Pi в домашней сети → выполнение
  команды на телевизоре.
- **Команды:** «запусти ютуб», «включи музыку», «громче/тише/выключи звук»,
  «пауза/продолжи/дальше/предыдущий», «домой/назад», «найди <название>»
  (открывает поиск Лампы), «выключи телевизор».
- **Установка:** не плагин Лампы; сервер на Raspberry Pi + приложение на TV
  по инструкции репозитория.
- **Исходники:** [bobrynya/skazhi](https://github.com/bobrynya/skazhi)
- **Особенности:** без облака, API-ключей и root; звук не покидает локальную сеть.
  Словарь команд — `server/commands.json`.

---

## Важно

- **Безопасность.** Плагин выполняется в контексте Лампы и видит `localStorage`,
  токены и сеть. Ставьте только из доверенных источников и по возможности
  просматривайте код; для чувствительных плагинов (Кинопоиск, синхронизация)
  лучше свой прокси/сервер, как в этом репозитории.
- **18+.** `huangguo.js` и `vkvideo18.js` — контент для взрослых.
- **HTTP.** `showy.online` и сервис RuTube работают по HTTP; в HTTPS-сборках
  и на части ТВ возможны блокировки смешанного контента.
- **Зависимости.** One Button требует TorrServer; RuTube — свой Python-сервис;
  History Transfer — Cloudflare Worker; TimeCode/Sync — сервер Lampac;
  TorrStreamLite — отдельный сервер, совместимый с TorrServer.
- **Ссылки.** `raw.githubusercontent.com` не всегда подходит для подключения
  (отдаётся как `text/plain`); предпочтительны GitHub Pages и jsDelivr/Githack.
- **Актуальность.** Внешние плагины часто ломаются после обновлений Лампы или
  источника; список отражает состояние на 13.12.2026.
