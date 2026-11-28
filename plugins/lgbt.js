/* ========================================================================
 * Unlocked — разблокировка LGBT-контента
 * файл-источник: src/lgbt.js
 * регистрирует: раздел настроек lgbt_settings с режимом Unlocked; флаг window.lampa_settings.disable_features.lgbt
 * примечание: по умолчанию встроенная блокировка не отключена; изменение применяется после перезапуска Лампы
 * ======================================================================== */

try {
(function () {
    'use strict';

    var STORAGE_KEY = 'lgbt_unblock';
    var COMPONENT = 'lgbt_settings';

    if (!window.Lampa || !Lampa.Storage) return;

    function isUnblocked() {
        return String(Lampa.Storage.get(STORAGE_KEY, false)) === 'true';
    }

    // Lampa инициализирует сервис LGBT раньше, чем загружаются плагины.
    // К этому моменту список блокировки уже может быть загружен, поэтому
    // при Unlocked удаляем его и запрещаем записывать заново.
    function guardLgbtList() {
        var settings = window.lampa_settings;

        try {
            delete settings.lgbt;

            Object.defineProperty(settings, 'lgbt', {
                configurable: true,
                enumerable: false,
                get: function () { return undefined; },
                set: function () {}
            });
        } catch (e) {
            settings.lgbt = undefined;
        }
    }

    function unguardLgbtList() {
        try {
            var descriptor = Object.getOwnPropertyDescriptor(window.lampa_settings, 'lgbt');

            if (descriptor && descriptor.get) delete window.lampa_settings.lgbt;
        } catch (e) {}
    }

    function applyUnblock() {
        if (!window.lampa_settings) window.lampa_settings = {};
        if (!window.lampa_settings.disable_features) window.lampa_settings.disable_features = {};

        var unblocked = isUnblocked();

        window.lampa_settings.disable_features.lgbt = unblocked;

        if (unblocked) guardLgbtList();
        else unguardLgbtList();
    }

    function askRestart() {
        Lampa.Select.show({
            title: isUnblocked() ? 'Блокировка будет отключена. Перезапустить Лампу?' : 'Блокировка вернётся. Перезапустить Лампу?',
            items: [
                { title: 'Да, перезапустить', confirm: true },
                { title: 'Позже' }
            ],
            onSelect: function (item) {
                if (item.confirm) {
                    window.location.reload();
                } else {
                    Lampa.Controller.toggle('settings_component');
                }
            },
            onBack: function () {
                Lampa.Controller.toggle('settings_component');
            }
        });
    }

    // Флаг нужно выставить до инициализации сервиса LGBT в Лампе.
    // По умолчанию блокировка не отключена.
    applyUnblock();

    if (!Lampa.SettingsApi) return;

    if (!window.lgbt_settings_ready) {
        window.lgbt_settings_ready = true;

        Lampa.SettingsApi.addComponent({
            component: COMPONENT,
            icon: '<svg width="37" height="37" viewBox="0 0 37 37" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                '<path d="M2 18.5C5.5 11 11.5 7 18.5 7C25.5 7 31.5 11 35 18.5C31.5 26 25.5 30 18.5 30C11.5 30 5.5 26 2 18.5Z" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>' +
                '<circle cx="18.5" cy="18.5" r="5" stroke="currentColor" stroke-width="3"/>' +
            '</svg>',
            name: 'Unlocked'
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: STORAGE_KEY,
                type: 'trigger',
                values: '',
                default: false
            },
            field: {
                name: 'Unlocked режим',
                description: 'Отключает встроенную блокировку карточек LGBT в Лампе. После изменения перезапустите приложение'
            },
            onChange: function () {
                applyUnblock();
                askRestart();
            }
        });
    }
})();
} catch (e) {
    console.error('[lampa-plagin] Unlocked — разблокировка LGBT-контента не загрузился:', e);
}
