/* star4FEED — static frontend.
   Reads public/data/feed.json (built by scripts/build-feed.mjs). No tracking, no third-party scripts. */
(function () {
  'use strict';

  var BASE = new URL('.', document.baseURI).pathname;
  var FEED_URL = new URL('data/feed.json', document.baseURI).href;
  var THEATERS_URL = new URL('data/theaters.json', document.baseURI).href;
  var STAR_ID = 'star-theatre';
  var FILTER_KEY = 'star4feed-filters';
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

  function tzName(feed) {
    return (feed && feed.timeZone) || (state.feed && state.feed.timeZone) || DEFAULT_CINEMA.timeZone;
  }

  function cinemaNow(date, feed) {
    var d = date || new Date();
    var fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tzName(feed), year: 'numeric', month: '2-digit', day: '2-digit',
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
    feeds: {},
    theaters: null,
    theatersPromise: null,
    theatersError: false,
    filters: null,
    route: null,
    loading: true,
    updating: false,
    loadError: false
  };

  function getCinema(feed) {
    var f = feed || state.feed;
    var c = (f && f.cinema) || {};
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

  function findFilm(id, theaterId) {
    if (!state.feed) return null;
    var order = [];
    if (theaterId && state.feeds[theaterId]) order.push(theaterId);
    if (order.indexOf(STAR_ID) < 0) order.push(STAR_ID);
    Object.keys(state.feeds).forEach(function (tid) {
      if (order.indexOf(tid) < 0) order.push(tid);
    });
    for (var i = 0; i < order.length; i++) {
      var tid = order[i];
      var feed = state.feeds[tid];
      if (!feed) continue;
      var now = (feed.nowPlaying || []).filter(function (f) { return f.id === id; })[0];
      if (now) return { film: now, variant: 'now', theaterId: tid, feed: feed };
      var soon = (feed.comingSoon || []).filter(function (f) { return f.id === id; })[0];
      if (soon) return { film: soon, variant: 'soon', theaterId: tid, feed: feed };
    }
    return null;
  }

  function movieHref(id, from, theaterId) {
    var qs = [];
    if (from) qs.push('from=' + encodeURIComponent(from));
    if (theaterId) qs.push('theater=' + encodeURIComponent(theaterId));
    return 'movie/' + encodeURIComponent(id) + (qs.length ? '?' + qs.join('&') : '');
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

  function dataStampHtml(feed) {
    feed = feed || state.feed;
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
