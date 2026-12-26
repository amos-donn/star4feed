// Adapter for Rialto Theatre (lancasterrialto.com), Lancaster, NH.
// Source: the public showtimes API that the cinema's own website calls
// (lancasterrialto.com/api/gatsby-source-boxofficeapi/). The schedule endpoint
// lists every posted show with date, time, screen, tags and the Veezi ticket
// link. The movies endpoint gives title, rating, runtime, genres, synopsis and
// poster. No API key and no sign-in.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdir, unlink } from 'node:fs/promises';
import {
  fetchText, oneLine, slugify,
  downloadImage, nowCinema, naiveMs, writeJsonAtomic,
} from './_shared.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSTER_DIR = path.join(ROOT, 'public', 'posters');
const OUT_FILE = path.join(ROOT, 'public', 'data', 'feeds', 'rialto-theatre.json');

export const THEATER = {
  id: 'rialto-theatre',
  name: 'Rialto Theatre',
  site: 'https://www.lancasterrialto.com/',
  phone: '(603) 631-1138',
  address: '80 Main St, Lancaster, NH 03584',
  ticketHome: 'https://www.lancasterrialto.com/movies/',
};

const API = 'https://www.lancasterrialto.com/api/gatsby-source-boxofficeapi/';
const THEATER_CODE = 'X0MPP';
const PREFIX = 'rialto-theatre--';
const EMPTY_NOTE = 'No showtimes are posted for Rialto Theatre right now. Call (603) 631-1138 to confirm.';
const DAYS_AHEAD = 60;

function compactDate(dateStr) {
  return `${dateStr}T00:00:00`;
}

function addDays(dateStr, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n));
  const pad = (v) => String(v).padStart(2, '0');
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

async function fetchJson(url) {
  const text = await fetchText(url);
  return JSON.parse(text);
}

// [{ "theaters": JSON object }] — the API expects one JSON object per theater.
function scheduleUrl(fromDate, toDate) {
  const theater = JSON.stringify({ id: THEATER_CODE, timeZone: 'America/New_York' });
  return `${API}schedule?from=${encodeURIComponent(compactDate(fromDate))}` +
    `&theaters=${encodeURIComponent(theater)}` +
    `&to=${encodeURIComponent(compactDate(toDate))}`;
}

function moviesUrl(ids) {
  const parts = ids.map((id) => `ids=${encodeURIComponent(id)}`);
  return `${API}movies?basic=false&castingLimit=3&${parts.join('&')}`;
}

// Ticket link and sold-out state for one posted show.
function ticketInfo(show) {
  const list = (show && show.data && Array.isArray(show.data.ticketing)) ? show.data.ticketing : [];
  let url = null;
  for (const t of list) {
    const urls = t && Array.isArray(t.urls) ? t.urls : [];
    if (urls.length) { url = urls[0]; break; }
  }
  const rate = show && show.occupancy && typeof show.occupancy.rate === 'number' ? show.occupancy.rate : null;
  const soldOut = Boolean((url && /[?&]x-wwm-soldout=1/i.test(url)) || (rate != null && rate >= 100));
  return { url: url || null, soldOut };
}

function auditoriumName(show) {
  const screen = show && show.screen && show.screen.name ? oneLine(String(show.screen.name)) : '';
  const tags = Array.isArray(show && show.tags) ? show.tags : [];
  const captions = tags.some((t) => /OpenCaption/i.test(String(t)));
  const base = screen ? `Screen ${screen}` : THEATER.name;
  return captions ? `${base} (open captions)` : base;
}

// All upcoming shows for this theater, grouped by movie id.
export function parseSchedule(data, nowMs) {
  const theater = data && data[THEATER_CODE];
  if (!theater || !theater.schedule || typeof theater.schedule !== 'object') return new Map();
  const byMovie = new Map();
  for (const [movieId, days] of Object.entries(theater.schedule)) {
    if (!days || typeof days !== 'object') continue;
    const shows = [];
    for (const [date, list] of Object.entries(days)) {
      if (!Array.isArray(list)) continue;
      for (const s of list) {
        if (!s || s.isExpired) continue;
        const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(String(s.startsAt || ''));
        if (!m) continue;
        const day = m[1];
        const hhmm = `${m[2]}:${m[3]}`;
        if (naiveMs(day, hhmm) <= nowMs) continue;
        const t = ticketInfo(s);
        shows.push({
          id: null,
          placeId: null,
          auditorium: auditoriumName(s),
          time: `${day}T${hhmm}:00`,
          date: day,
          soldOut: t.soldOut,
          available: true,
          ticketUrl: t.soldOut ? null : t.url,
          ticketTypes: [],
          fees: [],
        });
      }
    }
    shows.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    if (shows.length) byMovie.set(String(movieId), shows);
  }
  return byMovie;
}

function releaseCertificate(movie) {
  if (movie && movie.certificate) return oneLine(String(movie.certificate));
  const releases = Array.isArray(movie && movie.releases) ? movie.releases : [];
  for (const r of releases) {
    const cert = r && r.rating && r.rating.certificate;
    if (cert) return oneLine(String(cert));
  }
  return '';
}

export async function build() {
  const startedAt = new Date();
  const now = nowCinema(startedAt);
  const fromDate = now.date;
  const toDate = addDays(now.date, DAYS_AHEAD);

  const scheduleData = await fetchJson(scheduleUrl(fromDate, toDate));
  const showsByMovie = parseSchedule(scheduleData, now.ms);

  const usedIds = new Set();
  const keep = new Set();
  const films = [];

  if (showsByMovie.size) {
    const movieList = await fetchJson(moviesUrl([...showsByMovie.keys()]));
    for (const movie of Array.isArray(movieList) ? movieList : []) {
      const movieId = movie && movie.id != null ? String(movie.id) : '';
      const shows = showsByMovie.get(movieId);
      if (!movieId || !shows || !shows.length) continue;
      const title = oneLine(String(movie.title || ''));
      if (!title) continue;

      let id = slugify(title);
      const base = id;
      let n = 2;
      while (usedIds.has(id)) id = `${base}-${n++}`;
      usedIds.add(id);

      let poster = null;
      if (movie.poster) {
        const fileName = `${PREFIX}${id}.jpg`;
        const ok = await downloadImage(movie.poster, path.join(POSTER_DIR, fileName));
        if (ok) {
          keep.add(fileName);
          poster = { small: `posters/${fileName}`, large: `posters/${fileName}` };
        }
      }

      const runtimeSecs = Number(movie.runtime);
      const runtimeMinutes = Number.isFinite(runtimeSecs) && runtimeSecs > 0 ? Math.round(runtimeSecs / 60) : null;
      const genres = String(movie.genres || '')
        .split(',')
        .map((g) => oneLine(g))
        .filter(Boolean);

      films.push({
        id,
        title,
        rating: releaseCertificate(movie),
        runtimeMinutes,
        genres,
        synopsis: oneLine(String(movie.synopsis || '')),
        imdb: null,
        imdbId: null,
        trailerUrl: null,
        showtimeLines: [],
        poster,
        shows,
        source: 'lancasterrialto.com showtimes API',
      });
    }
  }

  try {
    for (const f of await readdir(POSTER_DIR)) {
      if (f.startsWith(PREFIX) && !keep.has(f)) await unlink(path.join(POSTER_DIR, f)).catch(() => {});
    }
  } catch { /* poster dir may not exist yet */ }

  const feed = {
    generatedAt: startedAt.toISOString(),
    timeZone: 'America/New_York',
    cinema: {
      name: THEATER.name,
      site: THEATER.site,
      phone: THEATER.phone,
      address: THEATER.address,
      ticketHome: THEATER.ticketHome,
      showtimeNote: films.length ? null : EMPTY_NOTE,
    },
    rangeText: null,
    imdbRatingsAsOf: null,
    nowPlaying: films,
    comingSoon: [],
  };
  const bytes = await writeJsonAtomic(OUT_FILE, feed);
  return `films=${films.length}, shows=${films.reduce((n, f) => n + f.shows.length, 0)}, bytes=${bytes}`;
}
