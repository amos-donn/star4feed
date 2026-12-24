    svg += '<text class="map-region" x="' + px(-72.46).toFixed(1) + '" y="' + py(44.58).toFixed(1) + '">VERMONT</text>';
    svg += '<text class="map-region" x="' + px(-71.56).toFixed(1) + '" y="' + py(44.18).toFixed(1) + '">NEW HAMPSHIRE</text>';
    var placed = [];
    active.forEach(function (t, i) {
      var covered = t.status === 'covered';
      var cls = covered ? 'map-pin map-pin--covered' : 'map-pin map-pin--planned';
      var ox = px(t.lon), oy = py(t.lat);
      var x = ox, y = oy;
      // Nudge pins apart when two theaters sit almost on the same spot.
      for (var k = 0; k < 6; k++) {
        var hit = placed.some(function (p) { return Math.hypot(p.x - x, p.y - y) < 14; });
        if (!hit) break;
        x += 11; y += (k % 2 ? 9 : -9);
      }
      placed.push({ x: x, y: y });
      if (Math.abs(x - ox) > 1) {
        svg += '<line class="map-axis" x1="' + ox.toFixed(1) + '" y1="' + oy.toFixed(1) + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>';
      }
      x = x.toFixed(1); y = y.toFixed(1);
      svg += '<a class="' + cls + '" href="#theater-' + esc(t.id) + '" aria-label="' + esc(t.name + ', ' + distLabel(t) + (covered ? ', showtimes on star4FEED' : ', planned')) + '">' +
        '<title>' + esc(t.name + ' · ' + distLabel(t)) + '</title>' +
        '<circle cx="' + x + '" cy="' + y + '" r="' + (covered ? 7 : 6) + '"/>' +
        '<text x="' + x + '" y="' + y + '">' + (i + 1) + '</text></a>';
    });
    svg += '</svg>';
    return '<div class="map-wrap"><div class="map-scroll">' + svg + '</div></div>' +
      '<p class="map-legend"><span><span class="legend-dot legend-dot--covered"></span>Showtimes on star4FEED</span>' +
      '<span><span class="legend-dot legend-dot--planned"></span>Planned</span>' +
      '<span>Dashed rings: 10, 25 and 50 miles. Pin numbers match the list.</span></p>';
  }

  function showHour(show) {
    var m = /T(\d{2}):(\d{2})/.exec((show && show.time) || '');
    return m ? { h: +m[1], m: +m[2] } : null;
  }

  function partMatch(show, part) {
    if (part === 'all') return true;
    var hm = showHour(show);
    if (!hm) return false;
    var mins = hm.h * 60 + hm.m;
    if (part === 'morning') return mins < 12 * 60;
    if (part === 'afternoon') return mins >= 12 * 60 && mins < 17 * 60;
    if (part === 'evening') return mins >= 17 * 60 && mins < 21 * 60;
    if (part === 'late') return mins >= 21 * 60;
    return true;
  }

  function filmOptions() {
    var out = [], seen = {};
    coveredTheaters().forEach(function (t) {
      var feed = feedFor(t.id);
      (feed.nowPlaying || []).forEach(function (f) {
        var k = normKey(f.title);
        if (!seen[k]) { seen[k] = true; out.push({ key: k, title: f.title }); }
      });
    });
    out.sort(function (a, b) { return a.title.localeCompare(b.title); });
    return out;
  }

  function dayOptions() {
    var dates = [], seen = {};
    var today = cinemaNow().date;
    coveredTheaters().forEach(function (t) {
      var feed = feedFor(t.id);
      (feed.nowPlaying || []).forEach(function (f) {
        upcomingShows(f).forEach(function (x) {
          if (x.t.date >= today && !seen[x.t.date]) { seen[x.t.date] = true; dates.push(x.t.date); }
        });
      });
    });
    dates.sort();
    return dates;
  }

  function resultTimeHtml(x, film, today) {
    var t = x.t;
    var dayPrefix = '';
    if (t.date !== today) dayPrefix = (t.date === addDays(today, 1) ? 'Tomorrow' : fmtWeekday(t.date)) + ' ';
    if (isBuyable(x.show)) {
      var aria = 'Buy tickets for ' + t.label + ' ' + relativeDay(t.date, today) + ', ' + film.title + " (opens the cinema's ticket page in a new tab)";
      return '<a class="ctx-time ctx-link" href="' + esc(x.show.ticketUrl) + '" target="_blank" rel="noopener" aria-label="' + esc(aria) + '">' +
        esc(dayPrefix + t.label) + icon('arrow-up-right', 12) + '</a>';
    }
    return '<span class="ctx-time ctx-time--off">' + esc(dayPrefix + t.label) + '</span>';
  }

  function filterResults() {
    var f = readFilters();
    var maxDist = Number(f.distance) || 50;
    var items = [];
    coveredTheaters().forEach(function (t) {
      if (f.theater !== 'all' && f.theater !== t.id) return;
      if (Number(t.distanceMiles) > maxDist) return;
      var feed = feedFor(t.id);
      (feed.nowPlaying || []).forEach(function (film) {
        if (f.film !== 'all' && normKey(film.title) !== f.film) return;
        var shows = upcomingShows(film).filter(function (x) {
          if (f.day !== 'all' && x.t.date !== f.day) return false;
          return partMatch(x.show, f.part);
        });
        if (!shows.length) return;
        items.push({ film: film, theater: t, shows: shows, first: shows[0].t.ms });
      });
    });
    items.sort(function (a, b) { return a.first - b.first || a.theater.distanceMiles - b.theater.distanceMiles; });
    return items;
  }

  function filterResultsHtml() {
    var items = filterResults();
    var today = cinemaNow().date;
    if (!items.length) return '<p class="quiet filter-empty">No shows match these filters.</p>';
    return '<ul class="movie-list filter-list" role="list">' + items.map(function (it) {
      var film = it.film, t = it.theater;
      var shown = it.shows.slice(0, 8);
      var more = it.shows.length > 8 ? '<span class="ctx-more">+' + (it.shows.length - 8) + ' more</span>' : '';
      return '<li class="row filter-row">' +
        posterHtml(film, 'poster--list', 'small', false) +
        '<div class="row-body">' +
          '<h3 class="row-title"><a class="row-link" href="' + esc(movieHref(film.id, 'theaters', t.id)) + '" data-link>' + esc(film.title) + '</a></h3>' +
          metaHtml(film) +
          '<p class="result-theater">' + esc(t.name) + ' <span class="res-dist">· ' + esc(distLabel(t)) + '</span></p>' +
          '<div class="result-times">' + shown.map(function (x) { return resultTimeHtml(x, film, today); }).join('') + more + '</div>' +
        '</div>' +
      '</li>';
    }).join('') + '</ul>';
  }

  function filterCountHtml() {
    var f = readFilters();
    var n = filterResults().length;
    var covered = coveredTheaters();
    var from = covered.length + (covered.length === 1 ? ' theater' : ' theaters');
    if (f.theater !== 'all') {
      var pick = covered.filter(function (t) { return t.id === f.theater; })[0];
      if (pick) from = pick.name;
    }
    return 'Showing ' + n + (n === 1 ? ' film' : ' films') + ' from ' + from + '.';
  }

  function renderFilterResults() {
    var el = document.getElementById('filter-results');
    if (!el) return;
    el.innerHTML = filterResultsHtml();
    var count = document.getElementById('filter-count');
    if (count) count.textContent = filterCountHtml();
  }

  function selectHtml(name, label, value, options) {
    var html = '<div class="filter-field"><label for="filter-' + name + '">' + esc(label) + '</label>' +
      '<select id="filter-' + name + '" name="' + name + '">';
    options.forEach(function (o) {
      html += '<option value="' + esc(o.value) + '"' + (o.value === value ? ' selected' : '') + '>' + esc(o.label) + '</option>';
    });
    return html + '</select></div>';
  }

  function finderHtml() {
    var f = readFilters();
    var covered = coveredTheaters();
    if (!covered.length) return '';
    var theaterOpts = [{ value: 'all', label: 'All covered theaters' }].concat(covered.map(function (t) {
      return { value: t.id, label: t.name + ' (' + distLabel(t) + ')' };
    }));
    if (f.theater !== 'all' && !covered.some(function (t) { return t.id === f.theater; })) f.theater = 'all';
    var films = filmOptions();
    if (f.film !== 'all' && !films.some(function (o) { return o.key === f.film; })) f.film = 'all';
    var filmOpts = [{ value: 'all', label: 'All films' }].concat(films.map(function (o) { return { value: o.key, label: o.title }; }));
    var today = cinemaNow().date;
    var dayOpts = [{ value: 'all', label: 'Any day' }, { value: today, label: 'Today' }, { value: addDays(today, 1), label: 'Tomorrow' }];
    dayOptions().forEach(function (d) {
      if (d === today || d === addDays(today, 1)) return;
      dayOpts.push({ value: d, label: fmtWeekday(d) + ', ' + fmtDayMonth(d) });
    });
    if (f.day !== 'all' && !dayOpts.some(function (o) { return o.value === f.day; })) f.day = 'all';
    var distOpts = [
      { value: '5', label: 'Within 5 miles' },
      { value: '15', label: 'Within 15 miles' },
      { value: '25', label: 'Within 25 miles' },
      { value: '50', label: 'Within 50 miles' }
    ];
    if (!distOpts.some(function (o) { return o.value === String(f.distance); })) f.distance = '50';
    var partOpts = [
      { value: 'all', label: 'Any time' },
      { value: 'morning', label: 'Before noon' },
      { value: 'afternoon', label: 'Noon to 5 pm' },
      { value: 'evening', label: '5 pm to 9 pm' },
      { value: 'late', label: 'After 9 pm' }
    ];
    if (!partOpts.some(function (o) { return o.value === f.part; })) f.part = 'all';
    saveFilters();
    return '<div class="filters" id="film-filters">' +
      selectHtml('theater', 'Theater', f.theater, theaterOpts) +
      selectHtml('distance', 'Distance', String(f.distance), distOpts) +
      selectHtml('film', 'Film', f.film, filmOpts) +
      selectHtml('day', 'Day', f.day, dayOpts) +
      selectHtml('part', 'Time', f.part, partOpts) +
      '</div>' +
      '<p class="filter-count" id="filter-count">' + esc(filterCountHtml()) + '</p>' +
      '<div id="filter-results">' + filterResultsHtml() + '</div>';
  }

  function theaterItemHtml(t, num) {
    var covered = t.status === 'covered';
    var nameHtml = esc(t.name);
    if (t.website) {
      nameHtml = '<a href="' + esc(t.website) + '" target="_blank" rel="noopener">' + esc(t.name) + icon('arrow-up-right', 14) +
        '<span class="sr-only"> (opens the theater\'s website in a new tab)</span></a>';
    }
    return '<li class="theater-item' + (covered ? ' theater-item--covered' : '') + '" id="theater-' + esc(t.id) + '">' +
      '<span class="theater-num" aria-hidden="true">' + num + '</span>' +
      '<div class="theater-main"><h2 class="theater-name">' + nameHtml + '</h2>' +
        '<p class="theater-addr">' + esc(t.address) + '</p>' +
        (t.note ? '<p class="theater-note">' + esc(t.note) + '</p>' : '') + '</div>' +
      '<div class="theater-side"><span class="theater-dist">' + esc(distLabel(t)) + '</span>' +
        '<span class="theater-tag">' + esc(covered ? 'On star4FEED' : 'Planned') + '</span></div>' +
      '</li>';
  }

  function closedItemHtml(t) {
    var nameHtml = esc(t.name);
    if (t.website) {
      nameHtml = '<a href="' + esc(t.website) + '" target="_blank" rel="noopener">' + esc(t.name) + icon('arrow-up-right', 14) +
        '<span class="sr-only"> (opens the theater\'s website in a new tab)</span>' + '</a>';
    }
    return '<li class="theater-item theater-item--closed" id="theater-' + esc(t.id) + '">' +
      '<div class="theater-main"><h3 class="theater-name">' + nameHtml + '</h3>' +
        '<p class="theater-addr">' + esc(t.address) + '</p>' +
        (t.closedNote ? '<p class="theater-note">' + esc(t.closedNote) + '</p>' : '') + '</div>' +
      '<div class="theater-side"><span class="theater-dist">' + esc(distLabel(t)) + '</span>' +
        '<span class="theater-tag">Closed</span></div>' +
      '</li>';
  }

  function renderTheatersView() {
    if (!state.theaters) {
      if (state.theatersError) {
        return '<section class="state">' +
          '<h1 class="state-title">The theater list could not load.</h1>' +
          '<p>This is usually a short connection problem.</p>' +
          '<div class="state-actions"><button class="btn btn-secondary" type="button" id="retry">Try again</button></div>' +
          '</section>';
      }
      return skeletonListHtml();
    }
    var doc = state.theaters;
    var active = openTheaters();
    var closed = closedTheaters();
    var coveredCount = coveredTheaters().length;
    var radius = doc.radiusMiles || 50;
    var lede = active.length + ' open movie theaters within ' + radius + ' miles of Star Theatre. Distances are straight-line miles.' +
      (coveredCount > 1 ? ' ' + coveredCount + ' have showtimes here.' : '');
    var html = '<div class="page-header"><h1>Theaters</h1><p class="lede">' + esc(lede) + '</p></div>' +
      '<section class="map-section" aria-labelledby="map-label"><h2 class="section-label" id="map-label">Map of covered theaters</h2>' + theaterMapHtml() + '</section>';
    var finder = finderHtml();
    if (finder) {
      html += '<section class="section" aria-labelledby="finder-label"><h2 class="section-label" id="finder-label">Find a film</h2>' + finder + '</section>';
    }
    html += '<section class="section" aria-labelledby="list-label"><h2 class="section-label" id="list-label">All open theaters, closest first</h2>' +
      '<ol class="theater-list">' + active.map(function (t, i) { return theaterItemHtml(t, i + 1); }).join('') + '</ol>' +
      '<p class="quiet list-note">Theaters marked Planned are not on star4FEED yet.</p></section>';
    if (closed.length) {
      html += '<section class="section" aria-labelledby="closed-label"><h2 class="section-label" id="closed-label">Closed</h2>' +
        '<ul class="theater-list theater-list--closed">' + closed.map(closedItemHtml).join('') + '</ul></section>';
    }
    return html;
  }

  function renderNotFoundView() {
    return '<section class="state">' +
      '<h1 class="state-title">That movie is not listed.</h1>' +
      '<p>It may have left the schedule.</p>' +
      '<div class="state-actions"><a class="textlink" href="./" data-link>See what is showing' + icon('arrow-right', 16) + '</a></div>' +
      '</section>';
  }

  function errorStateHtml(isDetail) {
    var cinema = getCinema();
    var ph = phoneHref(cinema.phone);
    var back = isDetail ? '<a class="backlink" href="./" data-link>' + icon('arrow-left', 16) + 'Back to now showing</a>' : '';
    return '<section class="state">' + back +
      '<h1 class="state-title">Showtimes could not load.</h1>' +
      '<p>This is usually a short connection problem.</p>' +
      '<div class="state-actions">' +
        '<button class="btn btn-secondary" type="button" id="retry">Try again</button>' +
        '<a class="textlink" href="' + esc(cinema.site) + '" target="_blank" rel="noopener">Open star4cinemas.com' + icon('arrow-up-right', 16) + '<span class="sr-only"> (opens in a new tab)</span></a>' +
      '</div>' +
      (cinema.phone && ph ? '<p>Or call <a class="inline-link" href="' + esc(ph) + '">' + esc(cinema.phone) + '</a>.</p>' : '') +
      '</section>';
  }

  function noticeHtml() {
    if (!state.feed || !state.loadError) return '';
    var g = cinemaNow(new Date(state.feed.generatedAt));
    var when = fmtDayMonth(g.date) + ', ' + fmtClock(state.feed.generatedAt);
    return '<div class="notice" role="status">Showing the last saved showtimes from ' + esc(when) +
      '. New showtimes could not load. <button class="linklike" type="button" id="retry">Try again</button></div>';
  }

  // ---------- skeleton, footer, theme ----------

  function skeletonListHtml() {
    var rows = '';
    for (var i = 0; i < 4; i++) {
      rows += '<div class="sk-row"><div class="sk sk-poster"></div><div class="sk-lines"><div class="sk sk-bar sk-w60"></div><div class="sk sk-bar sk-w40"></div><div class="sk sk-bar sk-w50"></div></div></div>';
