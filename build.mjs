/**
 * Сборка установщика lampa-plagin.js.
 *
 * Плагины хранятся в единственном экземпляре — в src/*.js, и именно их
 * подгружает Лампа. Эта сборка только:
 *   - проставляет метку версии (сброс кеша браузера);
 *   - встраивает src/my-plugins.js (раздел «Мои плагины»);
 *   - генерирует установщик lampa-plagin.js со списком плагинов.
 *
 * Запуск: node build.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const version = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);

const plugins = [
    {
        num: 1,
        name: 'Unlocked — разблокировка LGBT-контента',
        file: 'src/lgbt.js',
        settings: {
            order: 50,
            component: 'lgbt_settings',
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
        name: 'Телевидение — IPTV (M3U + XMLTV)',
        file: 'src/tv.js',
        settings: {
            order: 20,
            component: 'tv_settings',
            name: 'Телевидение'
        }
    },
    {
        num: 5,
        name: 'ТВ онлайн — федеральные и другие каналы',
        file: 'src/tvonline.js',
        settings: {
            order: 30,
            component: 'tvonline_settings',
            name: 'ТВ онлайн'
        }
    }
];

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
 * Он последовательно подгружает отдельные плагины из папки src/.
 *
 * Список того, что будет загружено:
${plugins.map((p) => ` *   ${p.num}) ${p.name}  ->  ${p.file}`).join('\n')}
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
${plugins.map((p) => `        { name: '${p.name.replace(/'/g, "\\'")}', file: '${p.file}' }`).join(',\n')}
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

    function next() {
        var item = PLUGINS.shift();

        if (!item) {
            console.log('[lampa-plagin] все плагины подключены');
            return;
        }

        load(item, next);
    }

    next();
})();
`;

writeFileSync('lampa-plagin.js', installer, 'utf8');

console.log(`lampa-plagin.js: ${installer.length} bytes (установщик, плагинов: ${plugins.length})`);
