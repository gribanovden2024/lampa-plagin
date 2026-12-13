/* ========================================================================
 * Strawberry / sisi (si.skaz.tv)
 * регистрирует: раздел настроек sisi_settings (по умолчанию выключен); при включении — компоненты sisi_lampac и sisi_view_lampac, источник поиска, кнопка в левом меню
 * примечание: тянет данные с si.skaz.tv по HTTP; удалённое управление, eval и отправка email удалены
 * ======================================================================== */

try {
(function() {
  'use strict';

  var Defined = {
    use_api: 'lampac',
    localhost: 'http://si.skaz.tv/sisi',
    framework: ''
  };

  var PLUGIN_NAME = 'Strawberry 18+';

  var luid = Lampa.Storage.get('lampac_unic_id', '');
  if (!luid) {
    luid = Lampa.Utils.uid(8).toLowerCase();
    Lampa.Storage.set('lampac_unic_id', luid);
  }

  Lampa.Lang.add({
    lampac_sisiname: {
      ru: PLUGIN_NAME,
      en: PLUGIN_NAME,
      uk: PLUGIN_NAME,
      zh: PLUGIN_NAME
    }
  });

  var network = new Lampa.Reguest();
  var preview_timer, preview_video;

  function sourceTitle(title) {
    return Lampa.Utils.capitalizeFirstLetter(title.split('.')[0]);
  }

  function isVIP(element) {
    return /vip.mp4/.test(element.video);
  }

  function modal(text) {
    var id = Lampa.Storage.get('sisi_unic_id', '').toLowerCase();
    var controller = Lampa.Controller.enabled().name;
    var content = "<div class=\"about\">\n<div>"+(text||'Добавьте идентификатор устройства в init.conf')+"</div>\n<div class=\"about__contacts\">\n<div>\n<small>unic_id</small><br>\n"+luid+"\n</div>\n\n<div>\n<small>box_mac</small><br>\n"+id+"\n</div>\n</div>\n</div>";
	// "<div class=\"about\">\n<div>\u042D\u0442\u043E \u0432\u0438\u0434\u0435\u043E \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E \u0441 VIP \u043F\u043E\u0434\u043F\u0438\u0441\u043A\u043E\u0439. \u0414\u043B\u044F \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F VIP \u043F\u043E\u0434\u043F\u0438\u0441\u043A\u0438, \u043F\u0435\u0440\u0435\u0439\u0434\u0438\u0442\u0435 \u043D\u0430 \u0441\u0430\u0439\u0442 \u043A\u043E\u0442\u043E\u0440\u044B\u0439 \u0443\u043A\u0430\u0437\u0430\u043D \u043D\u0438\u0436\u0435 \u0438 \u0443\u043A\u0430\u0436\u0438\u0442\u0435 \u0432\u0430\u0448 ID</div>\n<div class=\"about__contacts\">\n<div>\n                <small>\u0421\u0430\u0439\u0442</small><br>\n{vip_site}\n</div>\n\n<div>\n<small>\u0412\u0430\u0448 ID</small><br>\n".concat(id, "\n</div>\n</div>\n</div>");
    Lampa.Modal.open({
      title: 'Доступ ограничен',
      html: $(content),
      size: 'medium', // small|medium
      onBack: function onBack() {
        Lampa.Modal.close();
        Lampa.Controller.toggle(controller);
      }
    });
  }

  function qualityDefault(qualitys) {
    var preferably = Lampa.Storage.get('video_quality_default', '1080') + 'p';
    var url;

    if (qualitys) {
      for (var q in qualitys) {
        if (q.indexOf(preferably) == 0) url = qualitys[q];
      }

      if (!url) url = qualitys[Lampa.Arrays.getKeys(qualitys)[0]];
    }

    return url;
  }

  function play(element) {
    var controller_enabled = Lampa.Controller.enabled().name;

    if (isVIP(element)) {
      return modal();
    }
	
    if (element.json) {
      Lampa.Loading.start(function() {
        network.clear();
        Lampa.Loading.stop();
      });
      Api.account(element.video + '&json=true');
      Api.qualitys(element.video, function(data) {
        if (data.error) {
          Lampa.Noty.show(Lampa.Lang.translate('torrent_parser_nofiles'));
          Lampa.Loading.stop();
          return;
        }

        var qualitys = data.qualitys || data;
        var recomends = data.recomends || [];
        Lampa.Loading.stop();

        for (var i in qualitys) {
          qualitys[i] = Api.account(qualitys[i], true);
        }

        var video = {
          title: element.name,
          url: Api.account(qualityDefault(qualitys), true),
          url_reserve: data.qualitys_proxy ? Api.account(qualityDefault(data.qualitys_proxy), true) : false,
          quality: qualitys,
		  headers: data.headers_stream
        };
        Lampa.Player.play(video);

        if (recomends.length) {
          recomends.forEach(function(a) {
            a.title = Lampa.Utils.shortText(a.name, 50);
            a.icon = '<img class="size-youtube" src="' + a.picture + '" />';
            a.template = 'selectbox_icon';

            a.url = function(call) {
              if (a.json) {
                Api.qualitys(a.video, function(data) {
                  a.quality = data.qualitys;
                  a.url = Api.account(qualityDefault(data.qualitys), true);
                  if (data.qualitys_proxy) a.url_reserve = Api.account(qualityDefault(data.qualitys_proxy), true);
                  call();
                });
              } else {
                a.url = a.video;
                call();
              }
            };
          });
          Lampa.Player.playlist(recomends);
        } else {
          Lampa.Player.playlist([video]);
        }

        Lampa.Player.callback(function() {
          Lampa.Controller.toggle(controller_enabled);
        });
      }, function() {
        Lampa.Noty.show(Lampa.Lang.translate('torrent_parser_nofiles'));
        Lampa.Loading.stop();
      });
    } else {
      if (element.qualitys) {
        for (var i in element.qualitys) {
          element.qualitys[i] = Api.account(element.qualitys[i], true);
        }
      }

      var video = {
        title: element.name,
        url: Api.account(qualityDefault(element.qualitys) || element.video, true),
        url_reserve: Api.account(qualityDefault(element.qualitys_proxy) || element.video_reserve || '', true),
        quality: element.qualitys
      };
      Lampa.Player.play(video);
      Lampa.Player.playlist([video]);
      Lampa.Player.callback(function() {
        Lampa.Controller.toggle(controller_enabled);
      });
    }
  }

  function fixCards(json) {
    json.forEach(function(m) {
      m.background_image = m.picture;
      m.poster = m.picture;
      m.img = m.picture;
      m.name = Lampa.Utils.capitalizeFirstLetter(m.name).replace(/\&(.*?);/g, '');

      // Новая Card по умолчанию вертикальная; сохраняем прежний
      // горизонтальный вид collection из InteractionCategory.
      m.params = m.params || {};
      m.params.style = m.params.style || {};
      m.params.style.name = 'collection';
    });
  }

  function hidePreview() {
    clearTimeout(preview_timer);

    if (preview_video) {
      var vid = preview_video.find('video')
			  
	  var pausePromise;

		try{
			pausePromise = vid.pause()
		}
		catch(e){ }

		if (pausePromise !== undefined) {
			pausePromise.then(function(){
				
			})
			.catch(function(e){
				
			});
		}
      preview_video.addClass('hide');
      preview_video = false;
    }
  }

  function preview(target, element) {
    hidePreview();
    preview_timer = setTimeout(function() {
      if (!element.preview || !Lampa.Storage.field('sisi_preview')) return;
      var video = target.find('video');
      var container = target.find('.sisi-video-preview');

      if (!video) {
        video = document.createElement('video');
        container = document.createElement('div');
        container.addClass('sisi-video-preview');
        container.style.position = 'absolute';
        container.style.width = '100%';
        container.style.height = '100%';
        container.style.left = '0';
        container.style.top = '0';
        container.style.overflow = 'hidden';
        container.style.borderRadius = '1em';
        video.style.position = 'absolute';
        video.style.width = '100%';
        video.style.height = '100%';
        video.style.left = '0';
        video.style.top = '0';
        video.style.objectFit = 'cover';
        container.append(video);
        target.find('.card__view').append(container);
        video.src = element.preview; // 'https://thumb-v4.xhcdn.com/a/og0z25CtaTIZXgzkV7qJ8Q/023/463/094/526x298.44.t.webm'
		video.addEventListener('ended', function() {
			container.addClass('hide')
		})
        video.load();
      }

      preview_video = container;
	  
	  var playPromise;

		try{
			playPromise = video.play()
		}
		catch(e){ }


		if (playPromise !== undefined) {
			playPromise.then(function(){
				
			})
			.catch(function(e){
				
			});
		}

      container.removeClass('hide');
    }, 1500);
  }

  function fixList(list) {
    list.forEach(function(a) {
      if (!a.quality && a.time) a.quality = a.time;
    });
    return list;
  }

  function menu$2(target, card_data) {
    if (!card_data.bookmark) return;
    var cm = [{
      title: !card_data.bookmark.uid ? 'В закладки' : 'Удалить из закладок'
    }];

    if (card_data.history_uid) {
      cm.push({
        title: 'Удалить из истории',
        history: true
      });
    }

    if (card_data.related) {
      cm.push({
        title: 'Похожие',
        related: true
      });
    }

    if (card_data.model) {
      cm.push({
        title: card_data.model.name,
        model: true
      });
    }
	
    if (Lampa.Platform.is('android') && Lampa.Storage.field('player') !== 'inner') {
      cm.push({
        title: 'Плеер Lampa',
        lampaplayer: true
      });
    }

    Lampa.Select.show({
      title: 'Меню',
      items: cm,
      onSelect: function onSelect(m) {
        if (m.model) {
          Lampa.Activity.push({
            url: Defined.localhost.replace('/sisi', '') + '/' + card_data.model.uri,
            title: 'Модель - ' + card_data.model.name,
            component: 'sisi_view_' + Defined.use_api,
            page: 1
          });
        } else if (m.related) {
          Lampa.Activity.push({
            url: card_data.video + '&related=true',
            title: 'Похожие - ' + card_data.title,
            component: 'sisi_view_' + Defined.use_api,
            page: 1
          });
        } else if (m.history) {
          Api.history(card_data, function(status) {
            Lampa.Noty.show('Успешно');
          });
          Lampa.Controller.toggle('content');
        } else if (m.lampaplayer) {
          Lampa.Controller.toggle('content');
          play(card_data);
        } else {
          Api.bookmark(card_data, !card_data.bookmark.uid, function(status) {
            Lampa.Noty.show('Успешно');
          });
          Lampa.Controller.toggle('content');
        }
      },
      onBack: function onBack() {
        Lampa.Controller.toggle('content');
      }
    });
  }

  var Utils = {
    sourceTitle: sourceTitle,
    play: play,
    fixCards: fixCards,
    isVIP: isVIP,
    preview: preview,
    hidePreview: hidePreview,
    fixList: fixList,
    menu: menu$2
  };

  var menu;

  function ApiHttp() {
    var _this = this;

    var network = new Lampa.Reguest();

    this.menu = function(success, error) {
      if (menu) return success(menu);
      network.silent(this.account(Defined.localhost), function(data) {
        if (data.channels) {
          menu = data.channels;
          success(menu);
        } else {
          error(data.msg);
        }
      }, error);
    };

    this.view = function(params, success, error) {
      var u = Lampa.Utils.addUrlComponent(params.url, 'pg=' + (params.page || 1));
      network.silent(this.account(u), function(json) {
        if (json.accsdb) {
          error();
          Lampa.Noty.show(json.denymsg || json.msg, {style: 'error', time: 8000});
        } else if (json.list) {
          json.results = Utils.fixList(json.list);
          json.collection = true;
          json.total_pages = json.total_pages || 30;
          Utils.fixCards(json.results);
          delete json.list;
          success(json);
        } else {
          error();
        }
      }, error);
    };

    this.bookmark = function(element, add, call) {
      var u = Defined.localhost + '/bookmark/' + (add ? 'add' : 'remove?id=' + element.bookmark.uid);
      var body = element && element.id ? JSON.stringify({ id: element.id }) : undefined;

      network.silent(this.account(u), function(e) {
        call(true);
      }, function() {
        call(false);
      }, body, body ? {
        headers: {
          'Content-Type': 'application/json'
        }
      } : undefined);
    };

    this.history = function(element, call) {
      var u = Defined.localhost + '/history/remove?id=' + element.history_uid;
      network.silent(this.account(u), function(e) {
        call(true);
      }, function() {
        call(false);
      });
    };

    this.account = function(u) {
      u = u.replace(/^[\?&]+/, '');
      u = u.replace(/[\?&]+$/, '');
	  
      if (u.indexOf(Defined.localhost.replace('/sisi', '')) === -1 && window.location.hostname !== 'localhost') return u;

      var unic_id = Lampa.Storage.get('sisi_unic_id', '');
      var uid = Lampa.Storage.get('lampac_unic_id', '');

      if (u.indexOf('box_mac=') === -1)
        u = Lampa.Utils.addUrlComponent(u, 'box_mac=' + unic_id);

      if (uid) {
        if (u.indexOf('uid=') === -1)
          u = Lampa.Utils.addUrlComponent(u, 'uid=' + encodeURIComponent(uid));
      }

      return u;
    };

    this.playlist = function(add_url_query, oncomplite, error) {
      var load = function load() {
        var status = new Lampa.Status(menu.length);

        status.onComplite = function(data) {
          var items = [];
          menu.forEach(function(m) {
            if (data[m.playlist_url] && data[m.playlist_url].results.length) items.push(data[m.playlist_url]);
          });
          if (items.length) oncomplite(items);
          else error();
        };

        menu.forEach(function(m) {
          function loadThis() {
            var separator = m.playlist_url.indexOf('?') !== -1 ? '&' : '?';
            network.silent(_this.account(m.playlist_url.replace(/[\?&]+$/, '') + separator + add_url_query.replace(/^[\?&]+/, '')), function(json) {
              if (json.accsdb) {
                status.error();
                Lampa.Noty.show(json.denymsg || json.msg, {style: 'error', time: 8000});
              } else if (json.list) {
                json.title = Utils.sourceTitle(m.title);
                json.results = Utils.fixList(json.list);
                json.url = m.playlist_url;
                json.collection = true;
                json.line_type = 'none';
                json.card_events = {
                  onMenu: Utils.menu,
                  onEnter: function onEnter(card, element) {
                    Utils.hidePreview();
                    Utils.play(element);
                  }
                };
                Utils.fixCards(json.results);
                delete json.list;
                status.append(m.playlist_url, json);
              } else {
                status.error();
              }
            }, status.error.bind(status));
          }

          loadThis();
        });
      };

      if (menu) load();
      else {
        _this.menu(load, error);
      }
    };

    this.main = function(params, oncomplite, error) {
      this.playlist('', oncomplite, error);
    };

    this.search = function(params, oncomplite, error) {
      this.playlist('?search=' + encodeURIComponent(params.query), oncomplite, error);
    };

    this.qualitys = function(video_url, oncomplite, error) {
      network.silent(this.account(video_url + '&json=true'), function(json) {
        if (json.accsdb) {
          error();
          Lampa.Noty.show(json.denymsg || json.msg, {style: 'error', time: 8000});
        } else oncomplite(json);
      }, error);
    };

    this.clear = function() {
      network.clear();
    };
  }

  var ApiHttp$1 = new ApiHttp();

  var Api = ApiHttp$1;

  function Sisi(object) {
    var comp = Lampa.Maker.make('Main', object, function(module) {
      return module.only('Items', 'Create', 'Empty', 'Callback');
    });

    comp.use({
      onCreate: function() {
        var _this = this;

        Api.main(object, function(data) {
          _this.build(data);
        }, function(er) {
          _this.empty(er);
        });
      },

      onInstance: function(line, element) {
        line.use({
          onMore: function(data) {
            Lampa.Activity.push({
              url: data.url,
              title: data.title,
              component: 'sisi_view_' + Defined.use_api,
              page: 2
            });
          },

          onInstance: function(card) {
            card.use({
              onFocus: function() {
                try {
                  Lampa.Background.change(Lampa.Utils.cardImgBackground(card.data));
                } catch (e) {}

                Utils.preview(card.html, card.data);
              },

              onEnter: function() {
                var data = card.data;

                if (!data) return;

                if (!data.source) data.source = object.source;

                if (typeof data.gender !== 'undefined') {
                  Lampa.Activity.push({
                    url: data.url,
                    title: Lampa.Lang.translate('title_person'),
                    component: 'actor',
                    id: data.id,
                    source: data.source || object.source
                  });
                } else {
                  Lampa.Activity.push({
                    url: data.url,
                    component: 'full',
                    id: data.id,
                    method: data.name ? 'tv' : 'movie',
                    card: data,
                    source: data.source || object.source
                  });
                }
              }
            });
          }
        });
      }
    });

    return comp;
  }

  function View(object) {
    Lampa.Utils.extendParams(object, {
      items: {
        mapping: 'grid',
        cols: 3
      }
    });

    var comp = Lampa.Maker.make('Category', object);
    var menu;

    comp.use({
      onCreate: function() {
        var _this = this;

        Api.view(object, function(data) {
          menu = data.menu;

          if (menu) {
            menu.forEach(function(m) {
              var spl = m.title.split(':');
              m.title = spl[0].trim();
              if (spl[1]) m.subtitle = Lampa.Utils.capitalizeFirstLetter(spl[1].trim().replace(/all/i, 'Любой'));

              if (m.submenu) {
                m.submenu.forEach(function(s) {
                  s.title = Lampa.Utils.capitalizeFirstLetter(s.title.trim().replace(/all/i, 'Любой'));
                });
              }
            });
          }

          _this.build(data);

          if (!data.results.length && object.url.indexOf('/bookmarks')) {
            Lampa.Noty.show('Удерживайте ОК на видео для добавления в закладки.', {
              time: 10000
            });
          }
        }, function() {
          _this.empty();
        });
      },

      onNext: function(resolve, reject) {
        Api.view(object, resolve, reject);
      },

      onInstance: function(card, element) {
        card.menu_list.push({
          title: 'Действия',
          menu: function() {
            return Utils.menu(card.html, card.data);
          }
        });

        card.use({
          onEnter: function() {
            Utils.hidePreview();
            Utils.play(element);
          },

          onFocus: function() {
            Utils.preview(card.html, card.data);
          }
        });
      },

      onRight: function() {
        comp.filter();
      }
    });

    comp.filter = function() {
      if (menu) {
        var items = menu.filter(function(m) {
          return !m.search_on;
        });
        var search = menu.find(function(m) {
          return m.search_on;
        });
        if (!search) search = object.search_start;
        if (!items.length && !search) return;

        if (search) {
          Lampa.Arrays.insert(items, 0, {
				title: 'Найти',
				onSelect: function onSelect() {
				  $('body').addClass('ambience--enable')
				  Lampa.Input.edit({
					title: 'Поиск',
					value: '',
					free: true,
					nosave: true
				  }, function (value) {
					$('body').removeClass('ambience--enable')
					Lampa.Controller.toggle('content');

					if (value) {
					  var separator = search.playlist_url.indexOf('?') !== -1 ? '&' : '?';
					  Lampa.Activity.push({
						url: search.playlist_url + separator + 'search=' + encodeURIComponent(value),
						title: 'Поиск - ' + value,
						component: 'sisi_view_' + Defined.use_api,
						search_start: search,
						page: 1
					  });
					}
				  });
				}
			  });
        }

        Lampa.Select.show({
          title: 'Фильтр',
          items: items,
          onBack: function onBack() {
            Lampa.Controller.toggle('content');
          },
          onSelect: function onSelect(a) {
            menu.forEach(function(m) {
              m.selected = m == a ? true : false;
            });

            if (a.submenu) {
              Lampa.Select.show({
                title: a.title,
                items: a.submenu,
                onBack: function onBack() {
                  comp.filter();
                },
                onSelect: function onSelect(b) {
                  Lampa.Activity.push({
                    title: object.title,
                    url: b.playlist_url,
                    component: 'sisi_view_' + Defined.use_api,
                    page: 1
                  });
                }
              });
            } else {
              comp.filter();
            }
          }
        });
      }
    };

    return comp;
  }
  
    var Search = {
      title: PLUGIN_NAME,
      search: function search(params, oncomplite) {
        Api.search(params, oncomplite);
      },
      onCancel: function onCancel() {
        Api.clear();
      },
      params: {
        lazy: true,
        align_left: true,
        card_events: {
          onMenu: function onMenu() {}
        }
      },
      onMore: function onMore(params, close) {
        close();
        var url = Lampa.Utils.addUrlComponent(params.data.url, 'search=' + encodeURIComponent(params.query));
        Lampa.Activity.push({
          url: url,
          title: 'Поиск - ' + params.query,
          component: 'sisi_view_' + Defined.use_api,
          page: 2
        });
      },
      onSelect: function onSelect(params, close) {
        Utils.play(params.element);
      },
      onAppend: function onAppend(card) {
        card.render().addClass('card--collection');
      }
    };
	

  function startPlugin() {
    window['plugin_sisi_' + Defined.use_api + '_ready'] = true;
    var unic_id = Lampa.Storage.get('sisi_unic_id', '');

    if (!unic_id) {
      unic_id = Lampa.Utils.uid(8).toLowerCase();
      Lampa.Storage.set('sisi_unic_id', unic_id);
    }

    Lampa.Component.add('sisi_' + Defined.use_api, Sisi);
    Lampa.Component.add('sisi_view_' + Defined.use_api, View); 
	//addSourceSearch();

    var menu_button = null;
    var app_menu_buttons = [];
    var app_menu_added = false;
    var search_added = false;

    function isEnabled() {
      return String(Lampa.Storage.get('sisi_enabled', false)) === 'true';
    }

    function addSearch() {
      if (search_added) return;
      search_added = true;
      if (Lampa.Search && Lampa.Search.addSource) Lampa.Search.addSource(Search);
    }

    function removeSearch() {
      if (!search_added) return;
      search_added = false;
      if (Lampa.Search && Lampa.Search.removeSource) Lampa.Search.removeSource(Search);
    }

    function addFilter() {
      var activi;
      var timer;
      var button = $("<div class=\"head__action head__settings selector\">\n            <svg height=\"36\" viewBox=\"0 0 38 36\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n                <rect x=\"1.5\" y=\"1.5\" width=\"35\" height=\"33\" rx=\"1.5\" stroke=\"currentColor\" stroke-width=\"3\"></rect>\n                <rect x=\"7\" y=\"8\" width=\"24\" height=\"3\" rx=\"1.5\" fill=\"currentColor\"></rect>\n                <rect x=\"7\" y=\"16\" width=\"24\" height=\"3\" rx=\"1.5\" fill=\"currentColor\"></rect>\n                <rect x=\"7\" y=\"25\" width=\"24\" height=\"3\" rx=\"1.5\" fill=\"currentColor\"></rect>\n                <circle cx=\"13.5\" cy=\"17.5\" r=\"3.5\" fill=\"currentColor\"></circle>\n                <circle cx=\"23.5\" cy=\"26.5\" r=\"3.5\" fill=\"currentColor\"></circle>\n                <circle cx=\"21.5\" cy=\"9.5\" r=\"3.5\" fill=\"currentColor\"></circle>\n            </svg>\n        </div>");
      button.hide().on('hover:enter', function() {
        if (activi) {
          if(Lampa.Manifest.app_digital >= 300) activi.activity.component.filter();
          else activi.activity.component().filter();
        }
      });
      $('.head .open--search').after(button);
      Lampa.Listener.follow('activity', function(e) {
        if (e.type == 'start') activi = e.object;
        clearTimeout(timer);
        timer = setTimeout(function() {
          if (activi) {
            if (activi.component !== 'sisi_view_' + Defined.use_api) {
              button.hide();
              activi = false;
            }
          }
        }, 1000);

        if (e.type == 'start' && e.component == 'sisi_view_' + Defined.use_api) {
          button.show();
          activi = e.object;
        }
      });
    }

    function buildSettingsParams() {
      Lampa.SettingsApi.removeParams('sisi_settings');

      Lampa.SettingsApi.addParam({
        component: 'sisi_settings',
        param: {
          name: 'sisi_enabled',
          type: 'trigger',
          values: '',
          "default": false
        },
        field: {
          name: 'Включить',
          description: 'Показывает настройки плагина и пункт в левом меню'
        },
        onChange: function onChange() {
          setTimeout(function() {
            buildSettingsParams();
            syncPluginState();

            if (Lampa.Settings && typeof Lampa.Settings.update === 'function' && Lampa.Controller.enabled().name === 'settings_component') {
              Lampa.Settings.update();
            }
          }, 50);
        }
      });

      if (!isEnabled()) return;

      Lampa.SettingsApi.addParam({
        component: 'sisi_settings',
        param: {
          name: 'sisi_preview',
          type: 'trigger',
          values: '',
          "default": true
        },
        field: {
          name: 'Предпросмотр',
          description: 'Показывать предпросмотр при наведение на карточку'
        },
        onRender: function onRender(item) {}
      });
    }

    function addSettings() {
      if (window.sisi_settings_ready) return;
      window.sisi_settings_ready = true;
      // собственный пункт настроек плагина
      Lampa.SettingsApi.addComponent({
        component: 'sisi_settings',
        icon: '<svg width="200" height="243" viewBox="0 0 200 243" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M187.714 130.727C206.862 90.1515 158.991 64.2019 100.983 64.2019C42.9759 64.2019 -4.33044 91.5669 10.875 130.727C26.0805 169.888 63.2501 235.469 100.983 234.997C138.716 234.526 168.566 171.303 187.714 130.727Z" stroke="currentColor" stroke-width="15"/><path d="M102.11 62.3146C109.995 39.6677 127.46 28.816 169.692 24.0979C172.514 56.1811 135.338 64.2018 102.11 62.3146Z" stroke="currentColor" stroke-width="15"/><path d="M90.8467 62.7863C90.2285 34.5178 66.0667 25.0419 31.7127 33.063C28.8904 65.1461 68.8826 62.7863 90.8467 62.7863Z" stroke="currentColor" stroke-width="15"/><path d="M100.421 58.5402C115.627 39.6677 127.447 13.7181 85.2149 9C82.3926 41.0832 83.5258 35.4214 100.421 58.5402Z" stroke="currentColor" stroke-width="15"/><rect x="39.0341" y="98.644" width="19.1481" height="30.1959" rx="9.57407" fill="currentColor"/><rect x="90.8467" y="92.0388" width="19.1481" height="30.1959" rx="9.57407" fill="currentColor"/><rect x="140.407" y="98.644" width="19.1481" height="30.1959" rx="9.57407" fill="currentColor"/><rect x="116.753" y="139.22" width="19.1481" height="30.1959" rx="9.57407" fill="currentColor"/><rect x="64.9404" y="139.22" width="19.1481" height="30.1959" rx="9.57407" fill="currentColor"/><rect x="93.0994" y="176.021" width="19.1481" height="30.1959" rx="9.57407" fill="currentColor"/></svg>',
        name: PLUGIN_NAME
      });

      buildSettingsParams();
    }

    function add() {
      if (menu_button) return;

      var button = $("<li class=\"menu__item selector\" data-action=\"sisi\">\n            <div class=\"menu__ico\">\n                <svg width=\"200\" height=\"243\" viewBox=\"0 0 200 243\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M187.714 130.727C206.862 90.1515 158.991 64.2019 100.983 64.2019C42.9759 64.2019 -4.33044 91.5669 10.875 130.727C26.0805 169.888 63.2501 235.469 100.983 234.997C138.716 234.526 168.566 171.303 187.714 130.727Z\" stroke=\"currentColor\" stroke-width=\"15\"/><path d=\"M102.11 62.3146C109.995 39.6677 127.46 28.816 169.692 24.0979C172.514 56.1811 135.338 64.2018 102.11 62.3146Z\" stroke=\"currentColor\" stroke-width=\"15\"/><path d=\"M90.8467 62.7863C90.2285 34.5178 66.0667 25.0419 31.7127 33.063C28.8904 65.1461 68.8826 62.7863 90.8467 62.7863Z\" stroke=\"currentColor\" stroke-width=\"15\"/><path d=\"M100.421 58.5402C115.627 39.6677 127.447 13.7181 85.2149 9C82.3926 41.0832 83.5258 35.4214 100.421 58.5402Z\" stroke=\"currentColor\" stroke-width=\"15\"/><rect x=\"39.0341\" y=\"98.644\" width=\"19.1481\" height=\"30.1959\" rx=\"9.57407\" fill=\"currentColor\"/><rect x=\"90.8467\" y=\"92.0388\" width=\"19.1481\" height=\"30.1959\" rx=\"9.57407\" fill=\"currentColor\"/><rect x=\"140.407\" y=\"98.644\" width=\"19.1481\" height=\"30.1959\" rx=\"9.57407\" fill=\"currentColor\"/><rect x=\"116.753\" y=\"139.22\" width=\"19.1481\" height=\"30.1959\" rx=\"9.57407\" fill=\"currentColor\"/><rect x=\"64.9404\" y=\"139.22\" width=\"19.1481\" height=\"30.1959\" rx=\"9.57407\" fill=\"currentColor\"/><rect x=\"93.0994\" y=\"176.021\" width=\"19.1481\" height=\"30.1959\" rx=\"9.57407\" fill=\"currentColor\"/></svg>\n            </div>\n            <div class=\"menu__text\">" + PLUGIN_NAME + "</div>\n        </li>");

      if (true) {
        var pw = $('<div>s</div>');
        pw.css({
          position: 'absolute',
          right: '-0.3em',
          bottom: '-0.5em',
          backgroundColor: '#fff',
          color: '#000',
          padding: '0.2em 0.4em',
          fontSize: '0.6em',
          borderRadius: '0.5em',
          fontWeight: 900,
          textTransform: 'uppercase'
        });
        button.find('.menu__ico').css('position', 'relative').append(pw);
      }

      button.on('hover:enter', function() {
        // Проверка и создание Lampa.ParentalControl, если не существует
        if (!Lampa.ParentalControl) {
            Lampa.ParentalControl = {
            query: function(success, error) {
                // По умолчанию всегда разрешает доступ
                if (typeof success === 'function') success();
            }
            };
        }
        Lampa.ParentalControl.query(function() {
          Api.menu(function(data) {
            // let items = [{
            //     title: 'Все'
            // }]
            var items = [];
			
            if (false && (Defined.use_api !== 'pwa' || Lampa.Platform.is('android'))) {
              items.push({
                title: 'Все'
              });
            }

            data.forEach(function(a) {
              a.title = Utils.sourceTitle(a.title);
            });
            items = items.concat(data);
            Lampa.Select.show({
              title: 'Сайты',
              items: items,
              onSelect: function onSelect(a) {
                if (a.playlist_url) {
                  Lampa.Activity.push({
                    url: a.playlist_url,
                    title: a.title,
                    component: 'sisi_view_' + Defined.use_api,
                    page: 1
                  });
                } else {
                  Lampa.Activity.push({
                    url: '',
                    title: PLUGIN_NAME,
                    component: 'sisi_' + Defined.use_api,
                    page: 1
                  });
                }
              },
              onBack: function onBack() {
                Lampa.Controller.toggle('menu');
              }
            });
          }, function(e) {
			  if (typeof e == 'string') modal(e)
		  });
        }, function() {});
      });
      $('.menu .menu__list').eq(0).append(button);
      menu_button = button;
    }

    function addMenu() {
      if (window.lampa_settings.sisi_app) {
        if (app_menu_added) return;
        app_menu_added = true;

        Api.menu(function(data) {
          data.forEach(function(a) {
            a.title = Utils.sourceTitle(a.title);

            var button = Lampa.Menu.addButton('<img src="./img/icons/settings/more.svg">', a.title, function() {
              if (a.playlist_url) {
                Lampa.Activity.push({
                  url: a.playlist_url,
                  title: a.title,
                  component: 'sisi_view_' + Defined.use_api,
                  page: 1
                });
              } else {
                Lampa.Activity.push({
                  url: '',
                  title: PLUGIN_NAME,
                  component: 'sisi_' + Defined.use_api,
                  page: 1
                });
              }
            });

            app_menu_buttons.push(button);

            if (!isEnabled()) button.remove();
          });
        });
      } else {
        add();
      }
    }

    function removeMenu() {
      app_menu_added = false;

      while (app_menu_buttons.length) {
        var button = app_menu_buttons.pop();
        if (button && button.remove) button.remove();
      }

      if (menu_button) {
        menu_button.remove();
        menu_button = null;
      }
    }

    function syncPluginState() {
      if (isEnabled()) {
        addMenu();
        addSearch();
      } else {
        removeMenu();
        removeSearch();
      }
    }
	
	function init(){
		syncPluginState();
		addFilter();
		addSettings();
	}

    if (window.appready) init();
    else {
      Lampa.Listener.follow('app', function(e) {
        if (e.type == 'ready') init();
      });
    }
  }

  if (!window['plugin_sisi_' + Defined.use_api + '_ready']) {
    startPlugin();
    /*
    if(true){
        let s = document.createElement('script')
            s.onload = function(){
                Blazor.start({
                    loadBootResource: function (type, name, defaultUri, integrity) {
                        return Defined.framework+'/_framework/' + name
                    }
                })
                  startPlugin()
            }
              s.setAttribute('autostart', 'false')
            s.setAttribute('src', Defined.framework+'/_framework/blazor.webassembly.js')
        
            document.body.appendChild(s)
    }
    else startPlugin()
    */
  }

})();
} catch (e) {
    console.error('[lampa-plagin] Strawberry / sisi (si.skaz.tv) не загрузился:', e);
}
