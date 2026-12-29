/**
 * Сборка установщика lampa-plagin.js и минифицированных плагинов.
 *
 * Исходники хранятся в src/*.js. Эта сборка:
 *   - минифицирует src/*.js в dist/*.js;
 *   - проставляет метку версии (сброс кеша браузера);
 *   - встраивает src/my-plugins.js (раздел «Мои плагины»);
 *   - генерирует установщик lampa-plagin.js со списком плагинов.
 *
 * Запуск: npm install && node build.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

let esbuild;

try {
    esbuild = await import('esbuild');
} catch (e) {
    console.error('Не найден esbuild. Выполните: npm install');
    process.exit(1);
}

const version = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);

const plugins = [
    {
        num: 1,
        name: 'Unlocked — разблокировка LGBT-контента',
        file: 'src/unlocker.js',
        settings: {
            order: 50,
            component: 'unlocker_settings',
            name: 'Unlocked'
        }
    },
    {
        num: 2,
        name: 'Кинопоиск — «Буду смотреть» и «Просмотрено»',
        file: 'src/kinopoisk.js',
        settings: {
            order: 10,
            component: 'kinopoisk_settings',
            name: 'Кинопоиск'
        }
    },
    {
        num: 3,
        name: 'Strawberry / sisi (si.skaz.tv)',
        file: 'src/sisi.js',
        settings: {
            order: 40,
            component: 'sisi_settings',
            name: 'Strawberry 18+'
        }
    },
    {
        num: 4,
        name: 'ТВ онлайн — федеральные и дополнительные каналы',
        file: 'src/tvonline.js',
        settings: {
            order: 30,
            component: 'tvonline_settings',
            name: 'ТВ онлайн'
        }
    },
    {
        num: 5,
        name: 'One Button — фильм с одного нажатия (TorrServer)',
        file: 'src/one-button.js',
        // Лицензионный заголовок MIT должен попасть в dist/*.js.
        legalComments: 'inline',
        settings: {
            order: 20,
            component: 'onebtn',
            name: 'Одна кнопка'
        }
    },
    {
        num: 6,
        name: 'Сезоны в торрентах — нормализация сезонов в выдаче парсера',
        file: 'src/torrent-seasons.js',
        settings: {
            order: 25,
            component: 'seasonfix_settings',
            name: 'Сезоны в торрентах'
        }
    },
    {
        num: 7,
        name: 'RuTube и VK Видео — поиск фильмов и сериалов',
        file: 'src/rutube-vk.js',
        settings: {
            order: 35,
            component: 'rutubevk_settings',
            name: 'RuTube и VK Видео'
        }
    },
    {
        num: 8,
        name: 'Кадры из фильма — строка кадров в карточке и галерея',
        file: 'src/frames.js',
        settings: {
            order: 45,
            component: 'lpframes_settings',
            name: 'Кадры из фильма'
        }
    },
    {
        num: 9,
        name: 'Онгоинг — даты последней и следующей серии в карточке',
        file: 'src/ongoing.js',
        settings: {
            order: 46,
            component: 'ongoing_settings',
            name: 'Онгоинг'
        }
    }
];

const outputFor = (file) => 'dist/' + file.split('/').pop();

mkdirSync('dist', { recursive: true });

plugins.forEach((plugin) => {
    const output = outputFor(plugin.file);
    const source = readFileSync(plugin.file, 'utf8');

    const result = esbuild.transformSync(source, {
        minify: true,
        target: 'es2015',
        charset: 'utf8',
        legalComments: plugin.legalComments || 'none'
    });

    writeFileSync(output, result.code, 'utf8');

    console.log(`${plugin.file} -> ${output} (${source.length} -> ${result.code.length} байт)`);
});

// Компоненты настроек, которые попадут в раздел «Мои плагины».
// Порядок пунктов задаётся полем settings.order.
const pluginSettings = plugins
    .filter((plugin) => plugin.settings)
    .sort((a, b) => a.settings.order - b.settings.order);

// Исходник раздела «Мои плагины» встраивается в установщик.
const myPluginsSource = readFileSync('src/my-plugins.js', 'utf8')
    .replace(/^﻿/, '')
    .trim()
    .replace(/\n/g, '\n    ');

const installer = `/*
 * lampa-plagin — установщик.
 *
 * В Лампу добавляется только этот файл: Настройки -> Расширения -> Добавить плагин.
 * Сначала загружается Unlocked, затем остальные плагины параллельно из dist/.
 *
 * Список того, что будет загружено:
${plugins.map((p) => ` *   ${p.num}) ${p.name}  ->  ${outputFor(p.file)}`).join('\n')}
 *
 * Собрано: ${version}
 */

(function () {
    'use strict';

    // Встроенная проверка расширений Лампы ищет в файле подстроку "Lampa."
    // и без неё показывает ошибку 500 «не плагин».
    if (!window.Lampa) {
        console.error('[lampa-plagin] не найдено приложение Lampa. Плагин не загружен');
        return;
    }

    if (window.lampa_plagin_installer) {
        console.log('[lampa-plagin] установщик уже запущен');
        return;
    }

    window.lampa_plagin_installer = true;

    var VERSION = '${version}';

    // Папка, из которой загружен этот файл. Нужна, чтобы плагины подхватывались
    // с того же адреса (GitHub Pages, свой сервер, локальная папка).
    var BASE = (function () {
        try {
            var src = document.currentScript && document.currentScript.src;

            if (src) {
                return src.replace(/[^\\/]*$/, '');
            }
        } catch (e) {}

        return 'https://gribanovden2024.github.io/lampa-plagin/';
    })();

    var PLUGINS = [
${plugins.map((p) => `        { name: '${p.name.replace(/'/g, "\\'")}', file: '${outputFor(p.file)}' }`).join(',\n')}
    ];

    // Разделы настроек, которые собираются в «Мои плагины».
    var PLUGIN_SETTINGS = [
${pluginSettings.map((p) => `        { component: '${p.settings.component}', name: '${p.settings.name.replace(/'/g, "\\'")}' }`).join(',\n')}
    ];

    // «Мои плагины»: папка в настройках и переходы в настройки плагинов.
    ${myPluginsSource}

    try {
        setupMyPluginsSettings(PLUGIN_SETTINGS);
    } catch (e) {
        console.error('[lampa-plagin] не удалось зарегистрировать «Мои плагины»:', e);
    }

    console.log('[lampa-plagin] установщик ' + VERSION + ', плагинов: ' + PLUGINS.length + ', база: ' + BASE);

    function load(item, done) {
        var script = document.createElement('script');

        script.src = BASE + item.file + '?v=' + VERSION;
        script.async = true;

        script.onload = function () {
            console.log('[lampa-plagin] загружен: ' + item.name);

            if (done) done();
        };

        script.onerror = function () {
            console.error('[lampa-plagin] не удалось загрузить: ' + item.name + ' (' + script.src + ')');

            if (done) done();
        };

        document.head.appendChild(script);
    }

    function allLoaded() {
        console.log('[lampa-plagin] все плагины подключены');
    }

    // Unlocked загружается первым: он должен успеть выставить флаг
    // disable_features.lgbt. Остальные плагины независимы и грузятся параллельно.
    var first = PLUGINS.shift();

    if (!first) {
        allLoaded();
    } else {
        load(first, function () {
            var remaining = PLUGINS.splice(0);

            if (!remaining.length) {
                allLoaded();
                return;
            }

            var left = remaining.length;

            remaining.forEach(function (item) {
                load(item, function () {
                    left--;

                    if (left === 0) allLoaded();
                });
            });
        });
    }
})();
`;

const minified = esbuild.transformSync(installer, {
    minify: true,
    target: 'es2015',
    charset: 'utf8',
    legalComments: 'none'
}).code;

// Встроенная проверка Лампы ищет подстроку "Lampa." в самом файле установщика.
if (minified.indexOf('Lampa.') < 0) {
    throw new Error('в установщике пропала подстрока "Lampa." — Лампа не примет плагин');
}

writeFileSync('lampa-plagin.js', minified, 'utf8');

console.log(`lampa-plagin.js: ${installer.length} -> ${minified.length} байт (установщик, плагинов: ${plugins.length})`);
