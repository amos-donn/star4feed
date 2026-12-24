    }
    return '<div class="skeleton" aria-hidden="true"><div class="page-header"><div class="sk sk-title"></div><div class="sk sk-lede"></div></div>' + rows + '</div>' +
      '<p class="sr-only" role="status">Loading showtimes</p>';
  }

  function skeletonDetailHtml() {
    return '<div class="skeleton" aria-hidden="true">' +
      '<div class="sk sk-back"></div>' +
      '<div class="sk-detail">' +
        '<div class="sk sk-poster sk-detail-poster"></div>' +
        '<div class="sk-lines"><div class="sk sk-bar sk-w60"></div><div class="sk sk-bar sk-w40"></div><div class="sk sk-bar sk-w50"></div><div class="sk sk-btn"></div></div>' +
      '</div>' +
      '<div class="sk sk-section"></div>' +
      '</div><p class="sr-only" role="status">Loading movie details</p>';
  }

  function activeFeed() {
    if (state.route && state.route.name === 'movie' && state.route.theater && state.feeds[state.route.theater]) {
      return state.feeds[state.route.theater];
    }
    return state.feed;
  }

  function renderFooter() {
    var el = document.getElementById('footer');
    if (!el) return;
    var feed = activeFeed();
    var cinema = getCinema(feed);
    var ph = phoneHref(cinema.phone);
    var html = '<div class="footer-inner">';
    html += '<p>Showtimes from <a href="' + esc(cinema.site) + '" target="_blank" rel="noopener">' + esc(cinema.name) + '</a>. Times can change.</p>';
    if (cinema.phone && ph) html += '<p>Cinema phone: <a href="' + esc(ph) + '">' + esc(cinema.phone) + '</a></p>';
    var stamp = dataStampHtml(feed);
    if (stamp) html += '<p class="stamp">' + esc(stamp) + (state.updating ? '<span class="updating">Updating…</span>' : '') + '</p>';
    else if (state.updating) html += '<p class="stamp">Updating…</p>';
    html += '</div>';
    el.innerHTML = html;
  }

  var themeFadeTimer = null;

  function applyTheme(theme, animate) {
    var root = document.documentElement;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (themeFadeTimer) { clearTimeout(themeFadeTimer); themeFadeTimer = null; }
    if (animate && !reduce) {
      root.classList.add('theme-fade');
      // Flush styles once so the browser sees the transition rules before the
      // theme attribute changes. Without this, the colours snap in the same frame.
      void root.offsetWidth;
      // Re-arm the timer on every click so rapid switches never queue or cut off.
      themeFadeTimer = setTimeout(function () {
        themeFadeTimer = null;
        root.classList.remove('theme-fade');
      }, 320);
    } else {
      root.classList.remove('theme-fade');
    }
    root.setAttribute('data-theme', theme);
  }

  function renderThemeToggle() {
    var btn = document.getElementById('theme-toggle');
    if (!btn) return;
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    btn.innerHTML = icon(dark ? 'sun' : 'moon', 20);
    btn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    btn.title = dark ? 'Switch to light theme' : 'Switch to dark theme';
  }

  // ---------- routing ----------

  function parseRoute() {
    var p = location.pathname;
    if (BASE !== '/' && p.indexOf(BASE) === 0) {
      p = p.slice(BASE.length - 1);
    } else if (p.indexOf('/star4feed/') === 0) {
      p = p.slice('/star4feed'.length);
    }
    p = p.replace(/\/+$/, '') || '/';
    if (p === '/') return { name: 'now', path: p };
    if (p === '/coming-soon') return { name: 'soon', path: p };
    if (p === '/theaters') return { name: 'theaters', path: p };
    var m = /^\/movie\/([^/]+)$/.exec(p);
    if (m) {
      var id;
      try { id = decodeURIComponent(m[1]); } catch (e) { id = m[1]; }
      return { name: 'movie', id: id, path: p };
    }
    return { name: 'unknown', path: p };
  }

  function updateTabs(route, from) {
    var active = null;
    if (route.name === 'now') active = 'now';
    else if (route.name === 'soon') active = 'soon';
    else if (route.name === 'theaters') active = 'theaters';
    else if (route.name === 'movie') {
      var found = findFilm(route.id, route.theater);
      active = from === 'theaters' ? 'theaters' : (found ? found.variant : (from === 'soon' ? 'soon' : (from === 'now' ? 'now' : null)));
    }
    document.querySelectorAll('.tab').forEach(function (tab) {
      if (tab.getAttribute('data-nav') === active) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
  }

  var stickyObserver = null;

  function afterRender() {
    var main = document.getElementById('main');
    main.querySelectorAll('.poster img').forEach(function (img) {
      img.addEventListener('error', function () {
        var el = img.closest('.poster');
        if (!el) return;
        var title = el.getAttribute('data-title') || '';
        var size = el.classList.contains('poster--lg') ? 'poster--lg' : 'poster--list';
        el.outerHTML = fallbackPosterHtml(title, size);
      }, { once: true });
    });

    if (stickyObserver) { stickyObserver.disconnect(); stickyObserver = null; }
    document.body.classList.remove('sticky-on');
    var stickyRoot = document.getElementById('sticky-root');
    var heroBtn = main.querySelector('#hero-buy');
    if (!heroBtn || !('IntersectionObserver' in window)) { stickyRoot.innerHTML = ''; return; }
    stickyRoot.innerHTML = '<div class="sticky-bar" id="sticky-bar" data-visible="false">' +
      '<a class="btn btn-primary btn-block" href="' + esc(heroBtn.getAttribute('href')) + '" target="_blank" rel="noopener">' +
      heroBtn.innerHTML + '</a></div>';
    var bar = document.getElementById('sticky-bar');
    stickyObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var showBar = !entry.isIntersecting && entry.boundingClientRect.top < 0 && window.matchMedia('(max-width: 639px)').matches;
        bar.setAttribute('data-visible', showBar ? 'true' : 'false');
        document.body.classList.toggle('sticky-on', showBar);
      });
    }, { threshold: 0 });
    stickyObserver.observe(heroBtn);
  }

  function renderRoute(opts) {
    opts = opts || {};
    var route = parseRoute();
    state.route = route;
    var params = new URLSearchParams(location.search);
    var from = params.get('from');
    route.theater = params.get('theater');
    updateTabs(route, from);

    var main = document.getElementById('main');
    var html = '';
    var title = 'star4FEED';
    var desc = 'Showtimes and ticket links for Star Theatre of St. Johnsbury.';

    if (!state.feed && route.name !== 'theaters') {
      if (state.loading) {
        html = route.name === 'movie' ? skeletonDetailHtml() : skeletonListHtml();
        title = route.name === 'soon' ? 'Coming soon · star4FEED' : 'Now showing · star4FEED';
      } else {
        html = errorStateHtml(route.name === 'movie');
        title = 'Showtimes could not load · star4FEED';
      }
    } else if (route.name === 'theaters') {
      html = renderTheatersView();
      title = 'Theaters · star4FEED';
      desc = 'Movie theaters within 50 miles of Star Theatre of St. Johnsbury, closest first.';
    } else if (route.name === 'now') {
      html = renderNowView();
      title = 'Now showing · star4FEED';
      desc = 'What is playing now at Star Theatre of St. Johnsbury, with showtimes and links to buy tickets.';
    } else if (route.name === 'soon') {
      html = renderSoonView();
      title = 'Coming soon · star4FEED';
      desc = 'Films coming soon to Star Theatre of St. Johnsbury.';
    } else if (route.name === 'movie') {
      var found = findFilm(route.id, route.theater);
      if (found) {
        route.theater = found.theaterId;
        html = renderDetailView(found, from);
        title = found.film.title + ' · star4FEED';
        desc = found.film.synopsis
          ? found.film.synopsis.split('\n')[0].slice(0, 160)
          : found.film.title + ' at ' + getCinema(found.feed).name + '.';
      } else {
        html = renderNotFoundView();
        title = 'Movie not listed · star4FEED';
      }
    } else {
      html = renderNotFoundView();
      title = 'Not found · star4FEED';
    }

    if (state.feed && state.loadError) html = noticeHtml() + html;
    main.innerHTML = html;
    document.title = title;
    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', desc);
    renderFooter();
    afterRender();

    if (opts.scrollToTop) window.scrollTo(0, 0);
    else if (typeof opts.restoreScroll === 'number') {
      var y = opts.restoreScroll;
      requestAnimationFrame(function () { window.scrollTo(0, y); });
    }
  }

  // ---------- data loading ----------

  function ensureTheaters() {
    if (state.theatersPromise) return state.theatersPromise;
    state.theatersPromise = fetch(THEATERS_URL, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (doc) {
        if (!doc || !Array.isArray(doc.theaters)) throw new Error('Bad theater list');
        state.theaters = doc;
        state.theatersError = false;
        var covered = doc.theaters.filter(function (t) {
          return t.status === 'covered' && t.id !== STAR_ID && t.feed;
        });
        return Promise.all(covered.map(function (t) {
          return fetch(new URL(t.feed, document.baseURI).href, { cache: 'no-store' })
            .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
            .then(function (feed) { if (feed && Array.isArray(feed.nowPlaying)) state.feeds[t.id] = feed; })
            .catch(function () { /* the theater stays listed even if its feed fails */ });
        }));
      })
      .catch(function () {
        state.theatersError = true;
        state.theatersPromise = null;
      })
      .then(function () {
        if (state.route && state.route.name === 'theaters') renderRoute();
      });
    return state.theatersPromise;
  }

  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      return d && (Array.isArray(d.nowPlaying) || Array.isArray(d.comingSoon)) ? d : null;
    } catch (e) { return null; }
  }

  function isSameDayAsNow(iso) {
    try { return cinemaNow(new Date(iso)).date === cinemaNow().date; } catch (e) { return false; }
  }

  function loadFeed() {
    if (state.feed) {
      state.updating = true;
      renderFooter();
    } else {
      state.loading = true;
      state.loadError = false;
      renderRoute();
    }
    fetch(FEED_URL, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || (!Array.isArray(data.nowPlaying) && !Array.isArray(data.comingSoon))) throw new Error('Bad feed');
        state.feed = data;
        state.feeds[STAR_ID] = data;
        state.loading = false;
        state.updating = false;
        state.loadError = false;
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch (e) {}
        ensureTheaters().then(function () { renderRoute(); });
      })
      .catch(function () {
        state.loading = false;
        state.updating = false;
        if (state.feed) {
          state.loadError = true;
          renderRoute();
          return;
        }
        var cached = readCache();
        if (cached && cached.generatedAt && isSameDayAsNow(cached.generatedAt)) {
          state.feed = cached;
          state.feeds[STAR_ID] = cached;
          state.loadError = true;
          ensureTheaters().then(function () { renderRoute(); });
        } else {
          state.feed = null;
          state.loadError = true;
          renderRoute();
        }
      });
  }

  // ---------- init ----------

  function init() {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light', false);
    renderThemeToggle();
    renderRoute();
    ensureTheaters();
    loadFeed();

    document.getElementById('theme-toggle').addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next, true);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      renderThemeToggle();
    });

    document.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || !target.closest) return;
      var retry = target.closest('#retry');
      if (retry) {
        e.preventDefault();
        state.theatersPromise = null;
        state.theatersError = false;
        ensureTheaters();
        loadFeed();
        return;
      }
      var a = target.closest('a');
      if (!a) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (a.target === '_blank' || a.hasAttribute('download')) return;
      var href = a.getAttribute('href') || '';
      if (href === '#main') {
        e.preventDefault();
        var m = document.getElementById('main');
        if (m) m.focus();
        return;
      }
      if (/^(https?:|tel:|mailto:|#)/.test(href)) return;
      var url;
      try { url = new URL(href, document.baseURI); } catch (err) { return; }
      if (url.origin !== location.origin) return;
      e.preventDefault();
      if (a.classList.contains('backlink') && history.state && history.state.fromList) {
        history.back();
        return;
      }
      var isRow = a.classList.contains('row-link');
      if (isRow) {
        try { history.replaceState(Object.assign({}, history.state || {}, { scrollY: window.scrollY }), ''); } catch (err) {}
      }
      history.pushState({ fromList: isRow, scrollY: 0 }, '', url.pathname + url.search + url.hash);
      renderRoute({ scrollToTop: true });
    });

    document.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.matches || !t.matches('#film-filters select')) return;
      state.filters = readFilters();
      state.filters[t.name] = t.value;
      saveFilters();
      renderFilterResults();
    });

    window.addEventListener('popstate', function (e) {
      var y = e.state && typeof e.state.scrollY === 'number' ? e.state.scrollY : null;
      renderRoute(y != null ? { restoreScroll: y } : { scrollToTop: true });
    });

    function refreshVisible() {
      if (state.feed) renderRoute();
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshVisible(); });
    window.addEventListener('focus', refreshVisible);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
