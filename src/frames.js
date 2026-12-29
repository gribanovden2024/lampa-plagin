/* ========================================================================
 * Кадры из фильма — строка кадров в карточке и полноэкранная галерея (frames)
 * регистрирует: раздел настроек frames_settings (по умолчанию выключен);
 *   при включении — строку «Кадры» в карточке фильма/сериала и
 *   полноэкранную галерею по нажатию OK на кадре
 * примечание: кадры берутся из TMDB (/{movie|tv}/{id}/images, backdrops);
 *   запросы идут нативным HTTP Лампы; по умолчанию 24 кадра w780;
 *   настройки: фон при наведении, количество кадров, качество миниатюр
 * ======================================================================== */

try {
(function () {
    'use strict';

    if (!window.Lampa || window.lpframes_plugin_ready) return;
    window.lpframes_plugin_ready = true;

    var PLUGIN_NAME = 'Кадры из фильма';
    var COMPONENT = 'lpframes_settings';
    var VIEWER_CONTROLLER = 'lpframes_viewer';

    var STORAGE_ENABLED = 'lpframes_enabled';
    var STORAGE_AMBIENT = 'lpframes_ambient';
    var STORAGE_LIMIT = 'lpframes_limit';
    var STORAGE_QUALITY = 'lpframes_quality';

    var TMDB_API_KEY = '4ef0d7355d9ffb5151e987764708ce96';
    var TMDB_API_BASE = 'https://api.themoviedb.org/3/';
    var TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/';
    var REQUEST_TIMEOUT = 12000;
    var CACHE_MAX = 30;

    var ICON = '<svg width="37" height="37" viewBox="0 0 37 37" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="3" y="7" width="31" height="23" rx="4" stroke="currentColor" stroke-width="3"/>' +
        '<path d="M8.5 12H15V18H8.5V12ZM22 19H28.5V25H22V19Z" fill="currentColor"/>' +
        '<circle cx="23.5" cy="13.5" r="2" fill="currentColor"/>' +
    '</svg>';

    var CSS = `
.items-line.lpframes-line{position:relative;margin-bottom:1.2em}
.lpframes-count{font-size:.75em;font-weight:400;opacity:.5;margin-left:.4em}
.lpframes-cards{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:flex-start!important;padding:.8em 1.5em 1.2em 1.5em!important}
.lpframes-card{flex:0 0 auto!important;width:20em!important;margin-right:1.2em!important;cursor:pointer}
.lpframes-card__view{position:relative;padding-bottom:56.25%;border-radius:.8em;background:#141416}
.lpframes-card__img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;border-radius:.8em;opacity:0;transition:opacity .25s ease,transform .25s ease}
.lpframes-card__img.loaded{opacity:1}
.lpframes-card.focus .lpframes-card__img{transform:scale(1.02)}
.lpframes-card.focus .lpframes-card__view::after{content:'';position:absolute;top:-.4em;left:-.4em;right:-.4em;bottom:-.4em;border:.3em solid #fff;border-radius:1.2em;box-shadow:0 8px 24px rgba(0,0,0,.85);pointer-events:none;z-index:5}
.lpframes-card__num{position:absolute;bottom:.5em;right:.6em;padding:.15em .5em;background:rgba(0,0,0,.65);border-radius:.3em;font-size:.8em;font-weight:600;color:#fff;pointer-events:none;z-index:2}
body.light--version .lpframes-card.focus .lpframes-card__view::after{border-color:#111}
.lpframes-viewer{position:fixed;top:0;left:0;right:0;bottom:0;width:100vw;height:100vh;background:rgba(0,0,0,.94);z-index:100000;display:flex;flex-direction:column;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none;animation:lpframes-fade-in .2s ease-out}
@keyframes lpframes-fade-in{from{opacity:0}to{opacity:1}}
.lpframes-viewer__head{position:absolute;top:2em;left:3.5em;right:3.5em;display:flex;justify-content:space-between;align-items:center;z-index:2}
.lpframes-viewer__title{font-size:1.6em;font-weight:700;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.9);max-width:75vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lpframes-viewer__counter{font-size:1.3em;color:rgba(255,255,255,.8);font-weight:600;background:rgba(255,255,255,.12);padding:.2em .8em;border-radius:.4em;white-space:nowrap}
.lpframes-viewer__body{position:relative;width:90vw;height:80vh;display:flex;justify-content:center;align-items:center}
.lpframes-viewer__img{max-width:100%;max-height:100%;object-fit:contain;border-radius:.6em;box-shadow:0 10px 40px rgba(0,0,0,.85);cursor:pointer}
.lpframes-viewer__loader{position:absolute;width:3.5em;height:3.5em;border:4px solid rgba(255,255,255,.2);border-top-color:#fff;border-radius:50%;animation:lpframes-spin .8s linear infinite;z-index:3}
.lpframes-viewer__loader--hidden{display:none}
@keyframes lpframes-spin{to{transform:rotate(360deg)}}
.lpframes-viewer__arrow{position:absolute;top:50%;margin-top:-1.9em;width:3.8em;height:3.8em;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.75);background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.15);border-radius:50%;z-index:10;cursor:pointer}
.lpframes-viewer__arrow--left{left:2em}
.lpframes-viewer__arrow--right{right:2em}
.lpframes-viewer__arrow svg{width:2.2em;height:2.2em;display:block}
.lpframes-viewer__footer{position:absolute;bottom:2em;color:rgba(255,255,255,.55);font-size:1.05em;text-align:center;z-index:2}
@media screen and (max-width:767px){
.lpframes-cards{padding:.6em .8em 1em .8em!important}
.lpframes-card{width:15em!important;margin-right:.8em!important}
.lpframes-viewer__head{top:1em;left:1.2em;right:1.2em}
.lpframes-viewer__title{font-size:1.2em}
.lpframes-viewer__counter{font-size:1em}
.lpframes-viewer__arrow{display:none}
.lpframes-viewer__body{width:96vw;height:78vh}
.lpframes-viewer__footer{bottom:1em;font-size:.9em}
}
`;

    /* ---------- настройки ---------- */

    function fieldBool(name, fallback) {
        try {
            var value = Lampa.Storage.field(name);

            if (value === true || value === 'true' || value === 1 || value === '1') return true;
            if (value === false || value === 'false' || value === 0 || value === '0') return false;
        } catch (e) {}

        return fallback;
    }

    function fieldString(name, fallback) {
        try {
            var value = Lampa.Storage.field(name);

            if (value !== undefined && value !== null && value !== '') return String(value);
        } catch (e) {}

        return fallback;
    }

    function isEnabled() {
        return fieldBool(STORAGE_ENABLED, false);
    }

    function ambientEnabled() {
        return fieldBool(STORAGE_AMBIENT, true);
    }

    function framesLimit() {
        var raw = fieldString(STORAGE_LIMIT, 'all');

        // 0 — без ограничения: показываем все backdrops из TMDB.
        if (raw === 'all') return 0;

        var value = parseInt(raw, 10);

        if (!(value > 0)) value = 24;

        return Math.min(48, Math.max(6, value));
    }

    function thumbQuality() {
        return fieldString(STORAGE_QUALITY, 'w780') === 'w500' ? 'w500' : 'w780';
    }

    /* ---------- TMDB ---------- */

    function tmdbKey() {
        try {
            if (Lampa.TMDB && typeof Lampa.TMDB.key === 'function') {
                var key = Lampa.TMDB.key();

                if (key) return key;
            }
        } catch (e) {}

        return TMDB_API_KEY;
    }

    function tmdbApi(path) {
        try {
            if (Lampa.TMDB && typeof Lampa.TMDB.api === 'function') return Lampa.TMDB.api(path);
        } catch (e) {}

        return TMDB_API_BASE + path;
    }

    function tmdbImage(size, filePath) {
        if (typeof filePath !== 'string' || !filePath) return '';

        if (/^https?:\/\//i.test(filePath)) return filePath;

        if (filePath.charAt(0) !== '/') filePath = '/' + filePath;

        try {
            if (Lampa.TMDB && typeof Lampa.TMDB.image === 'function') return Lampa.TMDB.image('t/p/' + size + filePath);
        } catch (e) {}

        return TMDB_IMAGE_BASE + size + filePath;
    }

    function imagePath(value) {
        if (typeof value !== 'string') return '';

        var path = String(value).replace(/^\s+|\s+$/g, '');

        return /^\/[A-Za-z0-9._-]+$/.test(path) ? path : '';
    }

    function requestJson(url, callback) {
        var finished = false;

        function done(data) {
            if (finished) return;
            finished = true;

            if (typeof data === 'string') {
                try {
                    data = JSON.parse(data);
                } catch (e) {
                    data = null;
                }
            }

            callback(data || null);
        }

        try {
            var network = new Lampa.Reguest();

            if (typeof network.timeout === 'function') network.timeout(REQUEST_TIMEOUT);

            network.native(url, function (data) {
                done(data);
            }, function () {
                done(null);
            }, false, { dataType: 'json', timeout: REQUEST_TIMEOUT });

            return;
        } catch (e) {}

        // Запасной вариант, если Lampa.Reguest недоступен.
        try {
            if (typeof fetch === 'function') {
                fetch(url).then(function (response) {
                    return response.json();
                }).then(function (data) {
                    done(data);
                }).catch(function () {
                    done(null);
                });
                return;
            }
        } catch (e) {}

        done(null);
    }

    /* ---------- кэш кадров в памяти ---------- */

    var memoryCache = {};
    var cacheOrder = [];

    function cacheGet(key) {
        if (!Object.prototype.hasOwnProperty.call(memoryCache, key)) return null;
        return memoryCache[key];
    }

    function cacheSet(key, value) {
        if (!Object.prototype.hasOwnProperty.call(memoryCache, key)) {
            if (cacheOrder.length >= CACHE_MAX) {
                var oldest = cacheOrder.shift();
                delete memoryCache[oldest];
            }
            cacheOrder.push(key);
        }

        memoryCache[key] = value;
    }

    function normalizeFrames(data) {
        var source = data && Array.isArray(data.backdrops) ? data.backdrops.slice() : [];

        if (!source.length && data && Array.isArray(data.stills)) source = data.stills.slice();

        var decorated = [];

        for (var i = 0; i < source.length; i++) {
            var item = source[i];
            var path = item && imagePath(item.file_path);

            if (!path) continue;

            decorated.push({ item: item, path: path, index: i });
        }

        decorated.sort(function (a, b) {
            var countA = Number(a.item.vote_count) || 0;
            var countB = Number(b.item.vote_count) || 0;

            if (countB !== countA) return countB - countA;

            var voteA = Number(a.item.vote_average) || 0;
            var voteB = Number(b.item.vote_average) || 0;

            if (voteB !== voteA) return voteB - voteA;

            return a.index - b.index;
        });

        var limit = framesLimit();
        var quality = thumbQuality();
        var seen = {};
        var frames = [];

        for (var j = 0; j < decorated.length; j++) {
            var entry = decorated[j];

            if (seen[entry.path]) continue;
            seen[entry.path] = true;

            frames.push({
                thumb: tmdbImage(quality, entry.path),
                original: tmdbImage('original', entry.path),
                width: entry.item.width || 0,
                height: entry.item.height || 0
            });

            if (limit && frames.length >= limit) break;
        }

        return frames;
    }

    function fetchFrames(type, id, callback) {
        var key = type + '_' + id + '_' + framesLimit() + '_' + thumbQuality();
        var cached = cacheGet(key);

        if (cached) {
            callback(cached);
            return;
        }

        var path = type + '/' + encodeURIComponent(id) + '/images?api_key=' + encodeURIComponent(tmdbKey());
        var directUrl = TMDB_API_BASE + path;
        var proxyUrl = tmdbApi(path);

        function finish(data) {
            if (!data) {
                callback([]);
                return;
            }

            var frames = normalizeFrames(data);

            cacheSet(key, frames);
            callback(frames);
        }

        // Прокси TMDB Лампы ненадёжен для /images (отдаёт 500 и надолго
        // зависает на зеркалах), поэтому сначала идём напрямую в TMDB.
        requestJson(directUrl, function (data) {
            if (!data && proxyUrl && proxyUrl !== directUrl) {
                requestJson(proxyUrl, finish);
                return;
            }

            finish(data);
        });
    }

    /* ---------- помощники навигации ---------- */

    function nav() {
        return window.Navigator || (typeof Navigator !== 'undefined' ? Navigator : null);
    }

    function navCanMove(dir) {
        var n = nav();

        try {
            return !!(n && typeof n.canmove === 'function' && n.canmove(dir));
        } catch (e) {
            return false;
        }
    }

    function navMove(dir) {
        var n = nav();

        try {
            if (n && typeof n.move === 'function') n.move(dir);
        } catch (e) {}
    }

    function navFocused(elem) {
        var n = nav();

        try {
            if (n && typeof n.focused === 'function') n.focused(elem);
        } catch (e) {}
    }

    function changeBackground(url) {
        if (!url) return;

        try {
            if (Lampa.Background && typeof Lampa.Background.change === 'function') Lampa.Background.change(url);
        } catch (e) {}
    }

    /* ---------- полноэкранная галерея ---------- */

    var viewer = {
        active: false,
        frames: [],
        index: 0,
        title: '',
        html: null,
        prevController: 'items_line',
        lastFocus: null,
        restoreBackground: '',
        loadToken: 0,

        open: function (frames, startIndex, title, lastFocus, restoreBackground) {
            if (!frames || !frames.length) return;

            var self = this;

            this.frames = frames;
            this.index = Math.max(0, Math.min(startIndex || 0, frames.length - 1));
            this.title = title || '';
            this.lastFocus = lastFocus || null;
            this.restoreBackground = restoreBackground || '';

            try {
                this.prevController = Lampa.Controller.enabled().name || 'items_line';
            } catch (e) {
                this.prevController = 'items_line';
            }

            if (this.html) {
                this.html.remove();
                this.html = null;
            }

            this.active = true;
            this.loadToken++;

            var html = $(
                '<div class="lpframes-viewer">' +
                    '<div class="lpframes-viewer__head">' +
                        '<div class="lpframes-viewer__title"></div>' +
                        '<div class="lpframes-viewer__counter"></div>' +
                    '</div>' +
                    '<div class="lpframes-viewer__body">' +
                        '<div class="lpframes-viewer__loader lpframes-viewer__loader--hidden"></div>' +
                        '<img class="lpframes-viewer__img" alt="">' +
                    '</div>' +
                    '<div class="lpframes-viewer__arrow lpframes-viewer__arrow--left">' +
                        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
                            '<polyline points="15 18 9 12 15 6"></polyline>' +
                        '</svg>' +
                    '</div>' +
                    '<div class="lpframes-viewer__arrow lpframes-viewer__arrow--right">' +
                        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
                            '<polyline points="9 18 15 12 9 6"></polyline>' +
                        '</svg>' +
                    '</div>' +
                    '<div class="lpframes-viewer__footer">' +
                        '<span>Стрелки Влево / Вправо — переключение · Назад — выход</span>' +
                    '</div>' +
                '</div>'
            );

            html.find('.lpframes-viewer__title').text(this.title);

            html.find('.lpframes-viewer__arrow--left').on('click', function (event) {
                event.stopPropagation();
                self.prev();
            });

            html.find('.lpframes-viewer__arrow--right').on('click', function (event) {
                event.stopPropagation();
                self.next();
            });

            html.find('.lpframes-viewer__img').on('click', function () {
                self.next();
            });

            this.html = html;

            $('body').append(html);

            this.show(this.index);

            try {
                Lampa.Controller.add(VIEWER_CONTROLLER, {
                    toggle: function () {},
                    left: function () {
                        self.prev();
                    },
                    right: function () {
                        self.next();
                    },
                    up: function () {
                        self.close();
                    },
                    down: function () {
                        self.close();
                    },
                    back: function () {
                        self.close();
                    },
                    enter: function () {
                        self.next();
                    }
                });

                Lampa.Controller.toggle(VIEWER_CONTROLLER);
            } catch (e) {
                this.close();
            }
        },

        show: function (index) {
            if (!this.active || !this.html || !this.frames.length) return;

            var count = this.frames.length;
            this.index = ((index % count) + count) % count;

            var frame = this.frames[this.index];
            var token = ++this.loadToken;

            this.html.find('.lpframes-viewer__counter').text((this.index + 1) + ' / ' + count);

            var img = this.html.find('.lpframes-viewer__img');
            var loader = this.html.find('.lpframes-viewer__loader');

            // Миниатюра обычно уже загружена в строке — показываем её сразу,
            // оригинал подменяем после загрузки.
            img.attr('src', frame.thumb).css('opacity', '1').removeClass('loaded');
            loader.removeClass('lpframes-viewer__loader--hidden');

            var preload = new Image();

            preload.onload = function () {
                if (!viewer.active || token !== viewer.loadToken) return;
                img.attr('src', frame.original);
                loader.addClass('lpframes-viewer__loader--hidden');
            };

            preload.onerror = function () {
                if (!viewer.active || token !== viewer.loadToken) return;
                loader.addClass('lpframes-viewer__loader--hidden');
            };

            preload.src = frame.original;

            var nextFrame = this.frames[(this.index + 1) % count];
            var prevFrame = this.frames[(this.index - 1 + count) % count];

            if (nextFrame) {
                var nextImage = new Image();
                nextImage.src = nextFrame.original;
            }

            if (prevFrame) {
                var prevImage = new Image();
                prevImage.src = prevFrame.original;
            }
        },

        next: function () {
            this.show(this.index + 1);
        },

        prev: function () {
            this.show(this.index - 1);
        },

        close: function () {
            if (!this.active) return;

            this.active = false;
            this.loadToken++;

            if (this.html) {
                this.html.remove();
                this.html = null;
            }

            try {
                Lampa.Controller.toggle(this.prevController || 'items_line');
            } catch (e) {}

            if (this.lastFocus) navFocused(this.lastFocus);

            if (this.restoreBackground) {
                changeBackground(this.restoreBackground);
                this.restoreBackground = '';
            }
        }
    };

    /* ---------- строка кадров в карточке ---------- */

    function buildFramesItem(comp, line, lineScroll) {
        var item = {
            html: line[0],
            scroll: lineScroll,
            components: [],
            last: null,
            data: { title: 'Кадры' },

            render: function (js) {
                return js ? this.html : $(this.html);
            },

            use: function (module) {
                if (module) this.components.push(module);
            },

            emit: function (event) {
                var name = 'on' + event.charAt(0).toUpperCase() + event.slice(1);

                for (var i = 0; i < this.components.length; i++) {
                    var c = this.components[i];

                    if (c && typeof c[name] === 'function') c[name]();
                }
            },

            toggle: function () {
                var self = this;
                var body = lineScroll.render(true);

                if (comp && comp.items) comp.active = comp.items.indexOf(this);

                if (!this.last) this.last = line.find('.lpframes-card').first()[0] || false;

                Lampa.Controller.add('items_line', {
                    link: self,
                    toggle: function () {
                        if (!self.last) self.last = line.find('.lpframes-card').first()[0] || false;

                        Lampa.Controller.collectionSet(body);
                        Lampa.Controller.collectionFocus(self.last || false, body);
                        self.emit('toggle');
                    },
                    right: function () {
                        if (navCanMove('right')) navMove('right');
                    },
                    left: function () {
                        if (navCanMove('left')) navMove('left');
                        else self.emit('left');
                    },
                    down: function () {
                        self.emit('down');
                    },
                    up: function () {
                        self.emit('up');
                    },
                    back: function () {
                        self.emit('back');
                    }
                });

                Lampa.Controller.toggle('items_line');
            },

            destroy: function () {
                try {
                    lineScroll.destroy();
                } catch (e) {}

                line.remove();
            }
        };

        if (comp && typeof comp.emit === 'function') {
            item.use({
                onDown: comp.emit.bind(comp, 'down'),
                onUp: comp.emit.bind(comp, 'up'),
                onBack: comp.emit.bind(comp, 'back'),
                onLeft: comp.emit.bind(comp, 'left'),
                onActive: function () {
                    if (comp.items) comp.active = comp.items.indexOf(item);
                },
                onToggle: function () {
                    if (comp.scroll && comp.scroll.update) comp.scroll.update(item.render(true));
                }
            });
        }

        return item;
    }

    function buildFramesLine(frames, title, comp, scroll, restoreBackground) {
        if (!frames || !frames.length || typeof Lampa.Scroll !== 'function') return null;

        var line = $(
            '<div class="items-line lpframes-line layer--visible layer--render">' +
                '<div class="items-line__head">' +
                    '<div class="items-line__title">Кадры<span class="lpframes-count"></span></div>' +
                '</div>' +
                '<div class="items-line__body"></div>' +
            '</div>'
        );

        line.find('.lpframes-count').text('(' + frames.length + ')');

        var lineScroll = new Lampa.Scroll({ horizontal: true, step: 350 });

        lineScroll.body().addClass('lpframes-cards');

        lineScroll.onWheel = function (step) {
            if (step > 0) navMove('right');
            else if (navCanMove('left')) navMove('left');
            else Lampa.Controller.toggle('menu');
        };

        var framesItem = null;

        frames.forEach(function (frame, idx) {
            var card = $(
                '<div class="lpframes-card selector layer--visible layer--render">' +
                    '<div class="lpframes-card__view">' +
                        '<img class="lpframes-card__img" alt="">' +
                        '<div class="lpframes-card__num"></div>' +
                    '</div>' +
                '</div>'
            );

            var image = card.find('.lpframes-card__img');

            image.attr('src', frame.thumb);

            image.on('load', function () {
                $(this).addClass('loaded');
            });

            image.on('error', function () {
                $(this).remove();
            });

            card.find('.lpframes-card__num').text(String(idx + 1));

            card.on('hover:focus', function () {
                lineScroll.update(card, true);

                if (comp && comp.scroll && typeof comp.scroll.update === 'function') comp.scroll.update(line);

                if (framesItem) {
                    framesItem.last = this;
                    framesItem.emit('active');
                }

                if (ambientEnabled()) changeBackground(frame.thumb);
            });

            card.on('hover:hover', function () {
                navFocused(card[0]);
            });

            card.on('hover:enter', function () {
                viewer.open(frames, idx, title, card[0], restoreBackground);
            });

            lineScroll.append(card);
        });

        line.find('.items-line__body').append(lineScroll.render());

        framesItem = buildFramesItem(comp, line, lineScroll);

        return { item: framesItem, line: line, lineScroll: lineScroll };
    }

    function relatedTitle(title) {
        title = String(title || '').toLowerCase();

        if (!title) return false;

        var keys = ['title_collection', 'title_recomendations', 'title_similar'];

        for (var i = 0; i < keys.length; i++) {
            var translated = '';

            try {
                if (Lampa.Lang && typeof Lampa.Lang.translate === 'function') {
                    translated = String(Lampa.Lang.translate(keys[i]) || '').toLowerCase();
                }
            } catch (e) {}

            if (translated && title.indexOf(translated) >= 0) return true;
        }

        return /коллекц|рекоменд|похож|подобн|similar|recom|collection/i.test(title);
    }

    function descriptionTitle(title) {
        title = String(title || '').toLowerCase();

        if (!title) return false;

        var translated = '';

        try {
            if (Lampa.Lang && typeof Lampa.Lang.translate === 'function') {
                translated = String(Lampa.Lang.translate('full_detail') || '').toLowerCase();
            }
        } catch (e) {}

        if (translated && title.indexOf(translated) >= 0) return true;

        return /подробн|описан|detail|description|about/i.test(title);
    }

    function findDescriptionIndex(comp) {
        if (!comp || !comp.items || !comp.items.length) return -1;

        for (var i = 0; i < comp.items.length; i++) {
            var item = comp.items[i];

            if (!item) continue;

            var html = null;

            try {
                if (typeof item.render === 'function') html = $(item.render(true));
            } catch (e) {
                html = null;
            }

            if (html && html.length && html.find('.full-descr').length) return i;

            var title = (item.data && item.data.title) || '';
            var lineTitle = html && html.length ? html.find('.items-line__title').text() : '';

            if (descriptionTitle(title) || descriptionTitle(lineTitle)) return i;
        }

        return -1;
    }

    function findInsertIndex(comp) {
        if (!comp || !comp.items || !comp.items.length) return -1;

        for (var i = 0; i < comp.items.length; i++) {
            var item = comp.items[i];

            if (!item) continue;

            var html = null;

            try {
                if (typeof item.render === 'function') html = $(item.render(true));
            } catch (e) {
                html = null;
            }

            if (html && html.length && html.find('.card--collection').length) return i;

            var title = (item.data && item.data.title) || '';
            var lineTitle = html && html.length ? html.find('.items-line__title').text() : '';

            if (relatedTitle(title) || relatedTitle(lineTitle)) return i;
        }

        return -1;
    }

    function injectLine(comp, lineData, scroll) {
        var line = lineData.line;
        var item = lineData.item;
        var items = comp.items || [];
        var reference = null;

        // Кадры идут сразу под блоком «Подробно» (дата релиза, страны, жанры).
        var afterIndex = findDescriptionIndex(comp);

        if (afterIndex >= 0 && items[afterIndex]) {
            try {
                if (typeof items[afterIndex].render === 'function') reference = items[afterIndex].render(true);
            } catch (e) {
                reference = null;
            }

            if (reference && reference.parentNode) {
                $(reference).after(line);

                items.splice(afterIndex + 1, 0, item);

                if (typeof comp.active === 'number' && comp.active > afterIndex) comp.active++;

                return true;
            }
        }

        var index = findInsertIndex(comp);

        if (index >= 0 && items[index]) {
            try {
                if (typeof items[index].render === 'function') reference = items[index].render(true);
            } catch (e) {
                reference = null;
            }
        }

        if (reference && reference.parentNode) {
            line.insertBefore($(reference));

            items.splice(index, 0, item);

            if (typeof comp.active === 'number' && comp.active >= index) comp.active++;

            return true;
        }

        var container = scroll.render().find('.scroll__body').first();

        if (!container.length) container = scroll.render();

        container.append(line);

        if (comp && Array.isArray(comp.items)) comp.items.push(item);
        else {
            try {
                Lampa.Controller.collectionAppend(line.find('.selector'));
            } catch (e) {}
        }

        return true;
    }

    function layerUpdate() {
        try {
            if (Lampa.Layer && typeof Lampa.Layer.update === 'function') Lampa.Layer.update();
        } catch (e) {}
    }

    function layerVisible(root) {
        try {
            if (Lampa.Layer && typeof Lampa.Layer.visible === 'function') Lampa.Layer.visible(root);
        } catch (e) {}
    }

    function addFramesToCard(event) {
        if (!event || event.type !== 'complite') return;
        if (!isEnabled()) return;

        var movie = event.data && event.data.movie;

        if (!movie || !movie.id) return;

        var comp = event.link;

        if (!comp || !comp.scroll || typeof comp.scroll.render !== 'function') return;

        var scroll = comp.scroll;
        var root = scroll.render();

        if (!root || !root.length) return;
        if (root.find('.lpframes-line').length) return;

        var object = event.object || {};
        var method = object.method;

        var isTV = method === 'tv' || (method !== 'movie' && (
            movie.number_of_seasons !== undefined ||
            movie.first_air_date ||
            (!movie.title && !!movie.name)
        ));

        var type = isTV ? 'tv' : 'movie';
        var id = movie.id;
        var title = movie.title || movie.name || movie.original_title || movie.original_name || '';
        var restoreBackground = '';

        if (ambientEnabled() && movie.backdrop_path) restoreBackground = tmdbImage('w1280', movie.backdrop_path);

        fetchFrames(type, id, function (frames) {
            if (!frames || !frames.length) return;
            if (!isEnabled()) return;
            if (comp.destroyed) return;

            var currentRoot = scroll.render();

            if (!currentRoot || !currentRoot.length) return;
            if (!document.documentElement.contains(currentRoot[0])) return;
            if (currentRoot.find('.lpframes-line').length) return;

            // Ленивая догрузка строк в карточке считает длину comp.items по
            // rows, поэтому сначала материализуем оставшиеся строки, иначе
            // добавленный пункт сдвинет счётчик и одна строка не создастся.
            if (Array.isArray(comp.rows) && Array.isArray(comp.items) && comp.items.length < comp.rows.length) {
                var rest = comp.rows.slice(comp.items.length);

                comp.fragment = document.createDocumentFragment();
                rest.forEach(comp.emit.bind(comp, 'createAndAppend'));

                if (typeof comp.scroll.append === 'function') comp.scroll.append(comp.fragment);
            }

            if (currentRoot.find('.lpframes-line').length) return;

            var lineData = buildFramesLine(frames, title, comp, scroll, restoreBackground);

            if (!lineData) return;

            injectLine(comp, lineData, scroll);

            layerUpdate();
            layerVisible(scroll.render(true));
        });
    }

    /* ---------- настройки ---------- */

    function buildSettingsParams() {
        if (typeof Lampa.SettingsApi.removeParams === 'function') {
            Lampa.SettingsApi.removeParams(COMPONENT);
        }

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: STORAGE_ENABLED,
                type: 'trigger',
                values: '',
                default: false
            },
            field: {
                name: 'Включить',
                description: 'Показывает строку кадров на странице фильма или сериала'
            },
            onChange: function () {
                setTimeout(function () {
                    buildSettingsParams();

                    try {
                        if (Lampa.Settings && typeof Lampa.Settings.update === 'function' &&
                            Lampa.Controller && Lampa.Controller.enabled().name === 'settings_component') {
                            Lampa.Settings.update();
                        }
                    } catch (e) {}
                }, 50);
            }
        });

        if (!isEnabled()) return;

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: STORAGE_AMBIENT,
                type: 'trigger',
                values: '',
                default: true
            },
            field: {
                name: 'Фон при наведении',
                description: 'Менять фон экрана на выбранный кадр'
            }
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: STORAGE_LIMIT,
                type: 'select',
                values: {
                    all: 'Все кадры (без ограничения)',
                    '12': '12 кадров (быстро)',
                    '24': '24 кадра',
                    '36': '36 кадров'
                },
                default: 'all'
            },
            field: {
                name: 'Количество кадров',
                description: 'Сколько кадров загружать в строку карточки; «Все кадры» показывает всю галерею TMDB'
            }
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: STORAGE_QUALITY,
                type: 'select',
                values: {
                    w500: 'Среднее (w500)',
                    w780: 'Высокое (w780)'
                },
                default: 'w780'
            },
            field: {
                name: 'Качество миниатюр',
                description: 'Разрешение превью в строке; в галерее открывается оригинал'
            }
        });
    }

    function addSettings() {
        if (window.lpframes_settings_ready) return;
        window.lpframes_settings_ready = true;

        Lampa.SettingsApi.addComponent({
            component: COMPONENT,
            icon: ICON,
            name: PLUGIN_NAME
        });

        buildSettingsParams();
    }

    function addCss() {
        if (document.getElementById('lpframes-style')) return;

        var style = document.createElement('style');

        style.id = 'lpframes-style';
        style.type = 'text/css';
        style.appendChild(document.createTextNode(CSS));
        document.head.appendChild(style);
    }

    /* ---------- запуск ---------- */

    var inited = false;

    function init() {
        if (inited) return;
        inited = true;
        window.lpframes_inited = true;

        addCss();
        addSettings();

        try {
            if (Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
                Lampa.Listener.follow('full', addFramesToCard);
            }
        } catch (e) {
            console.error('[lampa-plagin]', PLUGIN_NAME, 'не удалось подписаться на карточку:', e);
        }

        console.log('[lampa-plagin] Кадры из фильма подключён');
    }

    var bootTries = 0;

    (function boot() {
        if (window.lpframes_inited || window.lpframes_plugin_booted) return;

        if (window.appready) {
            init();
            return;
        }

        if (window.Lampa && Lampa.Listener && !boot._followed) {
            boot._followed = true;

            try {
                Lampa.Listener.follow('app', function (event) {
                    if (event && event.type === 'ready') init();
                });
            } catch (e) {}
        }

        if (bootTries++ < 120) setTimeout(boot, 500);
    })();
})();
} catch (e) {
    console.error('[lampa-plagin] Кадры из фильма не загрузился:', e);
}
