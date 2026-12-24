    if (todays.length) {
      var shown = todays.slice(0, 3).map(function (x) { return timeLinkHtml(x, film, today); }).join('');
      var more = todays.length > 3 ? '<span class="ctx-more">+' + (todays.length - 3) + ' more</span>' : '';
      return '<p class="row-context"><span class="ctx-label">Today</span>' + shown + more + '</p>';
    }
    var next = up[0];
    return '<p class="row-context"><span class="ctx-quiet">No shows today</span><span class="ctx-next">Next: ' +
      esc(relativeDay(next.t.date, today)) + ', ' + timeLinkHtml(next, film, today) + '</span></p>';
  }

  function nowRowHtml(film, up, today) {
    return '<li class="row">' +
      posterHtml(film, 'poster--list', 'small', false) +
      '<div class="row-body">' +
        '<h2 class="row-title"><a class="row-link" href="' + esc(movieHref(film.id, 'now')) + '" data-link>' + esc(film.title) + '</a></h2>' +
        metaHtml(film) +
        '<div class="row-actions">' +
          nowContextHtml(film, up, today) +
        '</div>' +
      '</div>' +
    '</li>';
  }

  function soonRowHtml(film) {
    var buy = film.saleOpen && film.ticketUrl ? film.ticketUrl : null;
    return '<li class="row">' +
      posterHtml(film, 'poster--list', 'small', false) +
      '<div class="row-body">' +
        '<h2 class="row-title"><a class="row-link" href="' + esc(movieHref(film.id, 'soon')) + '" data-link>' + esc(film.title) + '</a></h2>' +
        metaHtml(film) +
        (film.releaseDate ? '<p class="release-line">' + esc(releaseLabel(film)) + '</p>' : '') +
        (film.synopsis ? '<p class="soon-syn">' + esc(film.synopsis.replace(/\s*\n\s*/g, ' ')) + '</p>' : '') +
        (buy ? '<div class="row-actions">' + buyLinkHtml(buy, film.title) + '</div>' : '') +
      '</div>' +
    '</li>';
  }

  function renderNowView() {
    var feed = state.feed;
    var cinema = getCinema();
    var today = cinemaNow().date;
    var films = feed.nowPlaying || [];

    if (!films.length) {
      return '<div class="page-header"><h1>Now showing</h1><p class="lede">At ' + esc(cinema.name) + '.</p></div>' +
        '<section class="state">' +
          '<h2 class="state-title">Nothing is listed right now.</h2>' +
          '<p>The cinema has not posted showtimes yet. Check coming soon, or visit star4cinemas.com.</p>' +
          '<div class="state-actions">' +
            '<a class="btn btn-secondary" href="coming-soon" data-link>See coming soon</a>' +
            '<a class="textlink" href="' + esc(cinema.site) + '" target="_blank" rel="noopener">star4cinemas.com' + icon('arrow-up-right', 16) + '<span class="sr-only"> (opens in a new tab)</span></a>' +
          '</div>' +
        '</section>';
    }

    var withToday = [], withoutToday = [];
    films.forEach(function (f) {
      var up = upcomingShows(f);
      var hasToday = up.some(function (x) { return x.t.date === today; });
      (hasToday ? withToday : withoutToday).push({ film: f, up: up });
    });
    var ordered = withToday.concat(withoutToday);
    var range = rangeLabel(films, today);
    var lede = 'At ' + cinema.name + '.' + (range ? ' ' + range : '');

    return '<div class="page-header"><h1>Now showing</h1><p class="lede">' + esc(lede) + '</p></div>' +
      '<ul class="movie-list" role="list">' +
      ordered.map(function (x) { return nowRowHtml(x.film, x.up, today); }).join('') +
      '</ul>' +
      '<p class="quiet list-note">Times link to the cinema\'s ticket page.</p>';
  }

  function renderSoonView() {
    var feed = state.feed;
    var cinema = getCinema();
    var films = feed.comingSoon || [];

    if (!films.length) {
      return '<div class="page-header"><h1>Coming soon</h1><p class="lede">At ' + esc(cinema.name) + '.</p></div>' +
        '<section class="state">' +
          '<h2 class="state-title">Nothing announced yet.</h2>' +
          '<p>New films are posted here when the cinema announces them.</p>' +
          '<div class="state-actions"><a class="textlink" href="' + esc(cinema.site) + '" target="_blank" rel="noopener">star4cinemas.com' + icon('arrow-up-right', 16) + '<span class="sr-only"> (opens in a new tab)</span></a></div>' +
        '</section>';
    }

    var anySale = films.some(function (f) { return Boolean(f.saleOpen && f.ticketUrl); });
    var lede = anySale ? 'Announced films. Some are on sale now.' : 'Announced, not on sale yet.';

    return '<div class="page-header"><h1>Coming soon</h1><p class="lede">' + esc(lede) + '</p></div>' +
      '<ul class="movie-list" role="list">' +
      films.map(soonRowHtml).join('') +
      '</ul>' +
      '<p class="quiet list-note">More films are added as the cinema announces them.</p>';
  }

  // ---------- movie detail ----------

  function showPricesHtml(items) {
    var groups = [];
    var bySig = {};
    items.forEach(function (x) {
      var show = x.show;
      var types = (show.ticketTypes || []).filter(function (t) { return t && t.name && typeof t.total === 'number'; });
      var fees = (show.fees || []).filter(function (f) { return f && f.name && typeof f.amount === 'number' && f.amount > 0; });
      if (!types.length && !fees.length) return;
      var sig = JSON.stringify([
        types.map(function (t) { return [t.name, t.total]; }),
        fees.map(function (f) { return [f.name, f.amount]; })
      ]);
      var g = bySig[sig];
      if (!g) {
        g = { times: [], types: types, fees: fees, feeSig: JSON.stringify(fees.map(function (f) { return [f.name, f.amount]; })) };
        bySig[sig] = g;
        groups.push(g);
      }
      g.times.push(x.t.label);
    });
    if (!groups.length) return '';
    var multi = groups.length > 1;
    var sameFees = groups.every(function (g) { return g.feeSig === groups[0].feeSig; });
    var priceSpans = function (list, key) {
      return list.map(function (t) {
        return '<span class="price-item">' + esc(t.name + ' ' + fmtMoney(t[key])) + '</span>';
      }).join('\u00A0· ');
    };
    var html = '';
    groups.forEach(function (g) {
      var parts = [];
      if (multi) parts.push('<span class="prices-when">' + esc(g.times.join(', ')) + ':</span>');
      if (g.types.length) parts.push(priceSpans(g.types, 'total'));
      if (!sameFees && g.fees.length) parts.push(priceSpans(g.fees, 'amount'));
      html += '<p class="prices-line">' + parts.join(' ') + '</p>';
    });
    if (sameFees && groups[0].fees.length) {
      html += '<p class="prices-line prices-fee">Fees: ' + priceSpans(groups[0].fees, 'amount') + '</p>';
    }
    return '<div class="prices" aria-label="Ticket prices">' + html + '</div>';
  }

  function dayGroupHtml(date, items, today) {
    var prefix = '';
    if (date === today) prefix = 'Today';
    else if (date === addDays(today, 1)) prefix = 'Tomorrow';
    var heading = prefix
      ? prefix + ' <span class="day-date">· ' + esc(fmtShort(date)) + '</span>'
      : esc(fmtShort(date));
    var longDate = fmtLong(date);
    var chips = items.map(function (x) {
      var show = x.show, t = x.t;
      var aud = show.auditorium || 'the cinema';
      if (isBuyable(show)) {
        var aria = 'Buy tickets for ' + t.aria + ' on ' + longDate + ' at ' + aud + " (opens the cinema's ticket page in a new tab)";
        return '<a class="chip" href="' + esc(show.ticketUrl) + '" target="_blank" rel="noopener" aria-label="' + esc(aria) + '">' +
          esc(t.label) + icon('arrow-up-right', 14) + '</a>';
      }
      var offAria = t.aria + ' on ' + longDate + ' at ' + aud + ' (off sale)';
      return '<span class="chip chip--off" aria-label="' + esc(offAria) + '">' + esc(t.label) + '</span>';
    }).join('');
    return '<div class="day-group"><h3 class="day-heading">' + heading + '</h3><div class="chips">' + chips + '</div>' +
      showPricesHtml(items) + '</div>';
  }

  function renderDetailView(found, from) {
    var film = found.film;
    var isNow = found.variant === 'now';
    var cinema = getCinema(found.feed);
    var today = cinemaNow().date;
    var up = isNow ? upcomingShows(film) : [];
    var firstBuy = up.filter(function (x) { return isBuyable(x.show); })[0];
    var buyUrl = isNow
      ? (firstBuy ? firstBuy.show.ticketUrl : null)
      : (film.saleOpen && film.ticketUrl ? film.ticketUrl : null);

    var backToList = (from === 'soon' || from === 'now' || from === 'theaters') ? from : (found.variant === 'soon' ? 'soon' : 'now');
    var backHref = backToList === 'soon' ? 'coming-soon' : (backToList === 'theaters' ? 'theaters' : './');
    var backLabel = backToList === 'soon' ? 'Coming soon' : (backToList === 'theaters' ? 'Theaters' : 'Now showing');

    var action = '';
    if (buyUrl) {
      var buyLabel = firstBuy ? ' for ' + esc(dayTimeLabel(firstBuy.t, today)) : '';
      action = '<a class="btn btn-primary hero-btn" id="hero-buy" href="' + esc(buyUrl) + '" target="_blank" rel="noopener">Buy tickets' + buyLabel + icon('arrow-up-right', 16) +
        '<span class="sr-only"> (opens the cinema\'s ticket page in a new tab)</span></a>' +
        '<p class="quiet hero-note">Ticket sales are handled by the cinema.</p>';
    } else if (isNow && up.length) {
      var ph = phoneHref(cinema.phone);
      action = '<p class="quiet hero-note">Off sale. Call ' + (ph ? '<a class="inline-link" href="' + esc(ph) + '">' + esc(cinema.phone) + '</a>' : 'the cinema') + ' to confirm.</p>';
    } else {
      action = '<p class="quiet hero-note">Tickets not on sale yet.</p>';
    }

    var releaseLine = !isNow && film.releaseDate ? '<p class="release-line">' + esc(releaseLabel(film)) + '</p>' : '';

    var hero = '<a class="backlink" href="' + backHref + '" data-link>' + icon('arrow-left', 16) + esc(backLabel) + '</a>' +
      '<div class="detail-hero">' +
        posterHtml(film, 'poster--lg', 'large', true) +
        '<div class="hero-main">' +
          '<div class="hero-text"><h1 class="detail-title">' + esc(film.title) + '</h1>' + metaHtml(film) + releaseLine + imdbInfoHtml(film) + '</div>' +
          '<div class="hero-action">' + action + '</div>' +
        '</div>' +
      '</div>';

    var syn = '';
    if (film.synopsis) {
      var paras = film.synopsis.split(/\n+/).map(function (p) { return p.trim(); }).filter(Boolean);
      syn = '<section class="section" aria-labelledby="synopsis-label"><h2 class="section-label" id="synopsis-label">Synopsis</h2>' +
        paras.map(function (p) { return '<p class="synopsis">' + esc(p) + '</p>'; }).join('') + '</section>';
    }

    var trailer = '';
    if (film.trailerUrl) {
      trailer = '<section class="section" aria-labelledby="trailer-label"><h2 class="section-label" id="trailer-label">Trailer</h2>' +
        '<a class="textlink trailer-link" href="' + esc(film.trailerUrl) + '" target="_blank" rel="noopener">' + icon('play', 16) + 'Watch trailer' + icon('arrow-up-right', 16) +
        '<span class="sr-only"> (opens in a new tab)</span></a></section>';
    }

    var showtimes;
    if (isNow) {
      var allShows = film.shows || [];
      var body = '';
      if (!allShows.length) {
        body = '<p class="quiet">No showtimes listed yet. Check back soon.</p>';
      } else if (!up.length) {
        body = '<p class="quiet">No more shows today.</p>';
      } else {
        var todays = up.filter(function (x) { return x.t.date === today; });
        if (!todays.length) {
          var next = up[0];
          body += '<p class="quiet no-shows-today">No shows today. Next: ' + esc(relativeDay(next.t.date, today)) + ', ' + esc(next.t.label) + '</p>';
        }
        var groups = [];
        var byDate = {};
        up.forEach(function (x) {
          if (!byDate[x.t.date]) { byDate[x.t.date] = []; groups.push(x.t.date); }
          byDate[x.t.date].push(x);
        });
        groups.forEach(function (date) { body += dayGroupHtml(date, byDate[date], today); });
        var feedNote = found.feed && found.feed.cinema && found.feed.cinema.showtimeNote;
        if (feedNote) body += '<p class="quiet showtimes-note">' + esc(feedNote) + '</p>';
        body += '<p class="quiet showtimes-note">Times are set by the cinema and can change.</p>';
      }
      showtimes = '<section class="section" aria-labelledby="showtimes-label"><h2 class="section-label" id="showtimes-label">Showtimes</h2>' + body + '</section>';
    } else {
      showtimes = '<section class="section" aria-labelledby="showtimes-label"><h2 class="section-label" id="showtimes-label">Showtimes</h2>' +
        '<p class="quiet">Showtimes not announced yet.</p></section>';
    }

    return hero + syn + trailer + showtimes;
  }

  // ---------- theaters, map and finder ----------

  function defaultFilters() {
    return { theater: 'all', distance: '50', film: 'all', day: 'all', part: 'all' };
  }

  function readFilters() {
    if (state.filters) return state.filters;
    var f = defaultFilters();
    try {
      var raw = localStorage.getItem(FILTER_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        Object.keys(f).forEach(function (k) { if (typeof saved[k] === 'string') f[k] = saved[k]; });
      }
    } catch (e) {}
    state.filters = f;
    return f;
  }

  function saveFilters() {
    try { localStorage.setItem(FILTER_KEY, JSON.stringify(state.filters)); } catch (e) {}
  }

  function normKey(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function theaterList() {
    return (state.theaters && state.theaters.theaters) || [];
  }

  function openTheaters() {
    return theaterList().filter(function (t) { return t.status !== 'closed'; }).sort(function (a, b) {
      return a.distanceMiles - b.distanceMiles || a.name.localeCompare(b.name);
    });
  }

  function closedTheaters() {
    return theaterList().filter(function (t) { return t.status === 'closed'; }).sort(function (a, b) {
      return a.distanceMiles - b.distanceMiles || a.name.localeCompare(b.name);
    });
  }

  function feedFor(id) {
    return id === STAR_ID ? state.feed : state.feeds[id];
  }

  function coveredTheaters() {
    return openTheaters().filter(function (t) {
      return t.status === 'covered' && Boolean(feedFor(t.id));
    });
  }

  function distLabel(t) {
    if (!t.distanceMiles) return '0 mi';
    return (t.approximate ? '≈' : '') + Number(t.distanceMiles).toFixed(1) + ' mi';
  }

  function theaterMapHtml() {
    var doc = state.theaters;
    if (!doc) return '';
    var active = openTheaters();
    var origin = doc.origin || { lat: 44.4177571, lon: -72.0164422 };
    var W = 720, H = 440, cx = 360, cy = 220, K = 3.3;
    var cosLat = Math.cos(origin.lat * Math.PI / 180);
    function px(lon) { return cx + (lon - origin.lon) * cosLat * 69.172 * K; }
    function py(lat) { return cy - (lat - origin.lat) * 69.172 * K; }
    var svg = '<svg class="theater-map" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Map of movie theaters within 50 miles of Star Theatre in St. Johnsbury">';
    [10, 25, 50].forEach(function (mi) {
      var r = mi * K;
      svg += '<circle class="map-ring" cx="' + cx + '" cy="' + cy + '" r="' + r.toFixed(1) + '"/>';
      if (mi !== 10) {
        svg += '<text class="map-ring-label" x="' + cx + '" y="' + (cy - r + 13).toFixed(1) + '">' + mi + ' mi</text>';
      }
    });
    svg += '<line class="map-axis" x1="' + cx + '" y1="10" x2="' + cx + '" y2="' + (H - 10) + '"/>';
    svg += '<line class="map-axis" x1="10" y1="' + cy + '" x2="' + (W - 10) + '" y2="' + cy + '"/>';
