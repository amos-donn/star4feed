/* star4FEED — static frontend.
   Reads public/data/feed.json (built by scripts/build-feed.mjs). No tracking, no third-party scripts. */
(function () {
  'use strict';

  var BASE = new URL('.', document.baseURI).pathname;
  var FEED_URL = new URL('data/feed.json', document.baseURI).href;
  var CACHE_KEY = 'star4feed-feed-v1';
  var THEME_KEY = 'star4feed-theme';

  var DEFAULT_CINEMA = {
    name: 'Star Theatre of St. Johnsbury',
    site: 'https://star4cinemas.com/',
    phone: '(802) 748-9511',
    timeZone: 'America/New_York'
  };

  var ICONS = {
    'arrow-left': '<path d="M11.5 4.5 6 10l5.5 5.5"/><path d="M6 10h9"/>',
    'arrow-up-right': '<path d="M6.5 13.5 13.5 6.5"/><path d="M8 6.5h5.5V12"/>',
    'arrow-right': '<path d="M4 10h11"/><path d="M10.5 5.5 15 10l-4.5 4.5"/>',
    'play': '<path d="M7.5 5.5v9l7-4.5-7-4.5Z"/>',
    'sun': '<circle cx="10" cy="10" r="3.25"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"/>',
    'moon': '<path d="M15.5 11.7A6.2 6.2 0 0 1 8.3 4.5a6.2 6.2 0 1 0 7.2 7.2Z"/>',
    'clock': '<circle cx="10" cy="10" r="6.5"/><path d="M10 6.5V10l2.5 1.5"/>',
    'alert-circle': '<circle cx="10" cy="10" r="6.5"/><path d="M10 6.5v4"/><circle cx="10" cy="13.3" r=".6" fill="currentColor" stroke="none"/>',
    'info': '<circle cx="10" cy="10" r="6.5"/><path d="M10 9.2v4"/><circle cx="10" cy="6.7" r=".6" fill="currentColor" stroke="none"/>',
    'film': '<rect x="3.5" y="3.5" width="13" height="13" rx="1.5"/><path d="M7 3.5v13M13 3.5v13M3.5 7.5H7M3.5 12.5H7M13 7.5h3.5M13 12.5h3.5"/>'
  };

  function icon(name, size) {
    var s = size || 16;
    return '<svg class="icon" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  // ---------- cinema time (showtimes are local wall-clock times at the cinema) ----------

  function tzName() {
    return (state.feed && state.feed.timeZone) || DEFAULT_CINEMA.timeZone;
  }

  function cinemaNow(date) {
    var d = date || new Date();
    var fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tzName(), year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    });
    var p = {};
    fmt.formatToParts(d).forEach(function (part) {
      if (part.type !== 'literal') p[part.type] = Number(part.value);
    });
    return {
      year: p.year, month: p.month, day: p.day, hour: p.hour, minute: p.minute, second: p.second,
      date: p.year + '-' + pad2(p.month) + '-' + pad2(p.day),
      ms: Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
    };
  }

  function dateParts(dateStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr || '');
    return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
  }

  function addDays(dateStr, n) {
    var p = dateParts(dateStr);
    if (!p) return dateStr;
    var t = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
    return t.getUTCFullYear() + '-' + pad2(t.getUTCMonth() + 1) + '-' + pad2(t.getUTCDate());
  }

  function fmtShort(dateStr) {
    var p = dateParts(dateStr);
    if (!p) return dateStr;
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(Date.UTC(p.y, p.m - 1, p.d, 12)));
  }

  function fmtWeekday(dateStr) {
    var p = dateParts(dateStr);
    if (!p) return dateStr;
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(new Date(Date.UTC(p.y, p.m - 1, p.d, 12)));
  }

  function fmtLong(dateStr) {
    var p = dateParts(dateStr);
    if (!p) return dateStr;
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(Date.UTC(p.y, p.m - 1, p.d, 12)));
  }

  function fmtDayMonth(dateStr) {
    var p = dateParts(dateStr);
    if (!p) return dateStr;
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(new Date(Date.UTC(p.y, p.m - 1, p.d, 12)));
  }

  function fmtMonthYear(dateStr) {
    var p = dateParts(dateStr);
    if (!p) return dateStr;
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', year: 'numeric' }).format(new Date(Date.UTC(p.y, p.m - 1, p.d, 12)));
  }

  function fmtDayYear(dateStr) {
    var p = dateParts(dateStr);
    if (!p) return dateStr;
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(Date.UTC(p.y, p.m - 1, p.d, 12)));
  }

  function fmtVotes(n) {
    return Number(n).toLocaleString('en-US');
  }

  function fmtClock(iso) {
    return new Intl.DateTimeFormat('en-US', { timeZone: tzName(), hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  }

  function relativeDay(dateStr, today) {
    if (dateStr === today) return 'today';
    if (dateStr === addDays(today, 1)) return 'tomorrow';
    return fmtWeekday(dateStr);
  }

  function showTime(show) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec((show && show.time) || '');
    if (!m) return null;
    var hh = +m[4], mm = +m[5];
    var h12 = hh % 12 || 12;
    var suffix = hh < 12 ? 'am' : 'pm';
    var clock = h12 + ':' + pad2(mm);
    return {
      date: m[1] + '-' + m[2] + '-' + m[3],
      ms: Date.UTC(+m[1], +m[2] - 1, +m[3], hh, mm),
      label: clock + ' ' + suffix,
      aria: clock + ' ' + suffix.toUpperCase()
    };
  }

  function upcomingShows(film) {
    var now = cinemaNow();
    var out = [];
    (film.shows || []).forEach(function (show) {
      var t = showTime(show);
      if (t && t.ms > now.ms) out.push({ show: show, t: t });
    });
    out.sort(function (a, b) { return a.t.ms - b.t.ms; });
    return out;
  }

  function isBuyable(show) {
    return Boolean(show && show.ticketUrl && show.available !== false && !show.soldOut);
  }

  function fmtMoney(n) {
    return '$' + Number(n).toFixed(2);
  }

  function dayTimeLabel(t, today) {
    var day = t.date === today ? 'today' : (t.date === addDays(today, 1) ? 'tomorrow' : fmtWeekday(t.date));
    return day + ', ' + t.label;
  }

  function formatRuntime(min) {
    var m = Math.round(Number(min));
    if (!m || m < 0) return '';
    var h = Math.floor(m / 60), rem = m % 60;
    if (h === 0) return rem + 'm';
    if (rem === 0) return h + 'h';
    return h + 'h ' + rem + 'm';
  }

  function releaseLabel(film) {
    if (!film.releaseDate) return '';
    if (film.releasePrecision === 'month') return 'Opens ' + fmtMonthYear(film.releaseDate);
    return 'Opens ' + fmtDayMonth(film.releaseDate);
  }

  // ---------- state ----------

  var state = {
    feed: null,
    route: null,
    loading: true,
    updating: false,
    loadError: false
  };

  function getCinema() {
    var c = (state.feed && state.feed.cinema) || {};
    return {
      name: c.name || DEFAULT_CINEMA.name,
      site: c.site || DEFAULT_CINEMA.site,
      phone: c.phone || DEFAULT_CINEMA.phone
    };
  }

  function phoneHref(phone) {
    var digits = String(phone || '').replace(/[^\d+]/g, '');
    return digits ? 'tel:' + digits : '';
  }

  function findFilm(id) {
    if (!state.feed) return null;
    var now = (state.feed.nowPlaying || []).filter(function (f) { return f.id === id; })[0];
    if (now) return { film: now, variant: 'now' };
    var soon = (state.feed.comingSoon || []).filter(function (f) { return f.id === id; })[0];
    if (soon) return { film: soon, variant: 'soon' };
    return null;
  }

  function movieHref(id, from) {
    return 'movie/' + encodeURIComponent(id) + (from ? '?from=' + encodeURIComponent(from) : '');
  }

  // ---------- shared markup ----------

  function externalTicketLink(url, cls, label) {
    return '<a class="' + cls + '" href="' + esc(url) + '" target="_blank" rel="noopener">' + label + icon('arrow-up-right', 16) +
      '<span class="sr-only"> (opens the cinema\'s ticket page in a new tab)</span></a>';
  }

  function fallbackPosterHtml(title, sizeClass) {
    return '<div class="poster poster--fallback ' + sizeClass + '" role="img" aria-label="' + esc('No poster for ' + title) + '">' +
      icon('film', 20) + '<span class="poster-fallback-title">' + esc(title) + '</span></div>';
  }

  function posterHtml(film, sizeClass, key, eager) {
    var url = film.poster && film.poster[key];
    var title = film.title || '';
    if (!url) return fallbackPosterHtml(title, sizeClass);
    return '<div class="poster ' + sizeClass + '" data-title="' + esc(title) + '">' +
      '<img src="' + esc(url) + '" alt="' + esc('Poster for ' + title) + '"' + (eager ? '' : ' loading="lazy"') + ' decoding="async"></div>';
  }

  function metaHtml(film) {
    var head = '';
    if (film.rating) head += '<span class="badge">' + esc(film.rating) + '</span>';
    if (film.runtimeMinutes) {
      head += (head ? '<span class="sep" aria-hidden="true">·</span>' : '') +
        '<span class="meta-text">' + esc(formatRuntime(film.runtimeMinutes)) + '</span>';
    }
    var out = head ? '<span class="meta-head">' + head + '</span>' : '';
    if (film.genres && film.genres.length) {
      // Keep the dot with the genre before it so a wrapped line never starts with a dot.
      out += '<span class="meta-genres">' + esc(film.genres.slice(0, 3).join('\u00A0· ')) + '</span>';
    }
    if (!out) return '';
    return '<p class="meta">' + out + '</p>';
  }

  var STAR_PATH = 'M10 2.7l2.26 4.58 5.06.74-3.66 3.57.86 5.04L10 14.24l-4.52 2.39.86-5.04L2.68 8.02l5.06-.74L10 2.7Z';

  function starSvg(filled) {
    return '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="' + STAR_PATH + '" fill="' + (filled ? 'currentColor' : 'none') +
      '" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  }

  function starsHtml(rating10) {
    var v = rating10 / 2;
    var rounded = Math.round(v * 2) / 2;
    var full = Math.floor(rounded);
    var half = rounded - full >= 0.5;
    var html = '';
    for (var i = 0; i < 5; i++) {
      if (i < full) html += '<span class="star star--full">' + starSvg(true) + '</span>';
      else if (i === full && half) html += '<span class="star star--half">' + starSvg(false) + '<span class="star-fill">' + starSvg(true) + '</span></span>';
      else html += '<span class="star">' + starSvg(false) + '</span>';
    }
    var label = (Math.round(v * 10) / 10).toFixed(1) + ' out of 5 stars';
    return '<span class="stars" role="img" aria-label="' + esc(label) + '">' + html + '</span>';
  }

  function imdbInfoHtml(film) {
    if (!film || !film.imdb) return '';
    var url = film.imdb;
    var hasRating = typeof film.imdbRating === 'number' && film.imdbRating > 0 &&
      typeof film.imdbVotes === 'number' && film.imdbVotes > 0;
    if (!hasRating) {
      return '<p class="imdb-line"><a class="imdb-link imdb-link--plain" href="' + esc(url) + '" target="_blank" rel="noopener">View on IMDb' +
        icon('arrow-up-right', 14) + '<span class="sr-only"> for ' + esc(film.title) + ' (opens in a new tab)</span></a></p>';
    }
    var score5 = (Math.round(film.imdbRating * 5) / 10).toFixed(1);
    var votes = fmtVotes(film.imdbVotes);
    var aria = 'IMDb page for ' + film.title + ': ' + score5 + ' out of 5 stars, ' + votes + ' votes on IMDb (opens in a new tab)';
    var html = '<p class="imdb-line"><a class="imdb-link" href="' + esc(url) + '" target="_blank" rel="noopener" aria-label="' + esc(aria) + '">' +
      starsHtml(film.imdbRating) +
      '<span class="imdb-score">' + esc(score5 + '/5') + '</span>' +
      '<span class="imdb-votes">' + esc(votes + ' votes') + '</span>' +
      icon('arrow-up-right', 14) + '</a></p>';
    var asOf = state.feed && state.feed.imdbRatingsAsOf;
    if (asOf) html += '<p class="quiet imdb-asof">IMDb rating as of ' + esc(fmtDayYear(asOf)) + '.</p>';
    return html;
  }

  function dataStampHtml() {
    var feed = state.feed;
    if (!feed || !feed.generatedAt) return '';
    var now = cinemaNow();
    var g = cinemaNow(new Date(feed.generatedAt));
    var sameDay = g.date === now.date;
    var text = 'Updated ';
    if (sameDay) text += 'today at ' + fmtClock(feed.generatedAt);
    else text += fmtDayMonth(g.date) + ', ' + fmtClock(feed.generatedAt);
    var ageHours = (Date.now() - new Date(feed.generatedAt).getTime()) / 3600000;
    if (!sameDay || ageHours > 3) text += ' · Last checked ' + fmtClock(feed.generatedAt);
    return text;
  }

  // ---------- lists ----------

  function rangeLabel(films, today) {
    var dates = [];
    films.forEach(function (f) {
      upcomingShows(f).forEach(function (x) { dates.push(x.t.date); });
    });
    dates.sort();
    if (!dates.length) return '';
    var min = dates[0], max = dates[dates.length - 1];
    if (min === max) return fmtShort(min);
    return fmtShort(min) + ' – ' + fmtShort(max);
  }

  function buyLinkHtml(url, filmTitle) {
    return '<a class="row-buy textlink" href="' + esc(url) + '" target="_blank" rel="noopener">Buy tickets' + icon('arrow-up-right', 16) +
      '<span class="sr-only"> for ' + esc(filmTitle) + ' (opens the cinema\'s ticket page in a new tab)</span></a>';
  }

  function timeLinkHtml(x, film, today) {
    var t = x.t;
    if (isBuyable(x.show)) {
      var aria = 'Buy tickets for ' + t.label + ' ' + relativeDay(t.date, today) + ', ' + film.title +
        " (opens the cinema's ticket page in a new tab)";
      return '<a class="ctx-time ctx-link" href="' + esc(x.show.ticketUrl) + '" target="_blank" rel="noopener" aria-label="' + esc(aria) + '">' +
        esc(t.label) + icon('arrow-up-right', 12) + '</a>';
    }
    return '<span class="ctx-time ctx-time--off">' + esc(t.label) + '</span>';
  }

  function nowContextHtml(film, up, today) {
    if (!up.length) {
      return '<p class="row-context"><span class="ctx-quiet">No shows listed</span></p>';
    }
    var todays = up.filter(function (x) { return x.t.date === today; });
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
    var cinema = getCinema();
    var today = cinemaNow().date;
    var up = isNow ? upcomingShows(film) : [];
    var firstBuy = up.filter(function (x) { return isBuyable(x.show); })[0];
    var buyUrl = isNow
      ? (firstBuy ? firstBuy.show.ticketUrl : null)
      : (film.saleOpen && film.ticketUrl ? film.ticketUrl : null);

    var backToList = (from === 'soon' || from === 'now') ? from : (found.variant === 'soon' ? 'soon' : 'now');
    var backHref = backToList === 'soon' ? 'coming-soon' : './';
    var backLabel = backToList === 'soon' ? 'Coming soon' : 'Now showing';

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
        body += '<p class="quiet showtimes-note">Times are set by the cinema and can change.</p>';
      }
      showtimes = '<section class="section" aria-labelledby="showtimes-label"><h2 class="section-label" id="showtimes-label">Showtimes</h2>' + body + '</section>';
    } else {
      showtimes = '<section class="section" aria-labelledby="showtimes-label"><h2 class="section-label" id="showtimes-label">Showtimes</h2>' +
        '<p class="quiet">Showtimes not announced yet.</p></section>';
    }

    return hero + syn + trailer + showtimes;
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

  function renderFooter() {
    var el = document.getElementById('footer');
    if (!el) return;
    var cinema = getCinema();
    var ph = phoneHref(cinema.phone);
    var html = '<div class="footer-inner">';
    html += '<p>Showtimes from <a href="' + esc(cinema.site) + '" target="_blank" rel="noopener">' + esc(cinema.name) + '</a>. Times can change.</p>';
    if (cinema.phone && ph) html += '<p>Cinema phone: <a href="' + esc(ph) + '">' + esc(cinema.phone) + '</a></p>';
    var stamp = dataStampHtml();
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
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#121211' : '#FBFAF8');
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
    else if (route.name === 'movie') {
      var found = findFilm(route.id);
      active = found ? found.variant : (from === 'soon' ? 'soon' : (from === 'now' ? 'now' : null));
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
    updateTabs(route, from);

    var main = document.getElementById('main');
    var html = '';
    var title = 'star4FEED';
    var desc = 'Showtimes and ticket links for Star Theatre of St. Johnsbury.';

    if (!state.feed) {
      if (state.loading) {
        html = route.name === 'movie' ? skeletonDetailHtml() : skeletonListHtml();
        title = route.name === 'soon' ? 'Coming soon · star4FEED' : 'Now showing · star4FEED';
      } else {
        html = errorStateHtml(route.name === 'movie');
        title = 'Showtimes could not load · star4FEED';
      }
    } else if (route.name === 'now') {
      html = renderNowView();
      title = 'Now showing · star4FEED';
      desc = 'What is playing now at Star Theatre of St. Johnsbury, with showtimes and links to buy tickets.';
    } else if (route.name === 'soon') {
      html = renderSoonView();
      title = 'Coming soon · star4FEED';
      desc = 'Films coming soon to Star Theatre of St. Johnsbury.';
    } else if (route.name === 'movie') {
      var found = findFilm(route.id);
      if (found) {
        html = renderDetailView(found, from);
        title = found.film.title + ' · star4FEED';
        desc = found.film.synopsis
          ? found.film.synopsis.split('\n')[0].slice(0, 160)
          : found.film.title + ' at Star Theatre of St. Johnsbury.';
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
        state.loading = false;
        state.updating = false;
        state.loadError = false;
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch (e) {}
        renderRoute();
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
          state.loadError = true;
          renderRoute();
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
