// Adapter for Jax Jr. Cinemas (jaxjr.com), Littleton, NH.
// Source: the public home page only. It lists films with a "Playing at Jax Jr"
// run (trailer embeds with captions), a poster gallery, and a weekly
// "Showtime Hours" box. The cinema posts no per-film schedule and sells no
// tickets online, so each film gets the posted weekly hours for its run.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdir, unlink } from 'node:fs/promises';
import {
  fetchText, decodeEntities, cleanText, oneLine, normTitle, slugify,
  downloadImage, nowCinema, naiveMs, writeJsonAtomic,
} from './_shared.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSTER_DIR = path.join(ROOT, 'public', 'posters');
const OUT_FILE = path.join(ROOT, 'public', 'data', 'feeds', 'jax-jr-cinemas.json');

export const THEATER = {
  id: 'jax-jr-cinemas',
  name: 'Jax Jr. Cinemas',
  site: 'https://jaxjr.com/',
  phone: '(603) 575-5314',
  address: '32 Main St, Littleton, NH 03561',
  ticketHome: 'https://jaxjr.com/',
};

const HOME_URL = 'https://jaxjr.com/';
const PREFIX = 'jax-jr-cinemas--';
const SHOWTIME_NOTE = 'Jax Jr. posts weekly showtime hours, not a per-film schedule and no online tickets. Times shown use those posted hours for each film. Call (603) 575-5314 to confirm.';

const MONTHS = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

// Poster file names do not always spell out the film name.
const POSTER_ALIASES = {
  jm3: ['jumanji'],
  ab3: ['angry', 'birds'],
  dune3: ['dune'],
};

function cleanTrailerTitle(raw) {
  let s = decodeEntities(raw || '');
  s = s.replace(/\s*\|\s*.*$/, '');
  s = s.replace(/\s+[-–—]\s+(?:new\s+|official\s+)?trailer.*$/i, '');
  s = s.replace(/\s*\((?:4k|hd|official[^)]*)\)\s*$/i, '');
  s = oneLine(s);
  if (s && s === s.toUpperCase()) {
    s = s.toLowerCase().replace(/(^|[\s:–-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  }
  return s;
}

// "Playing at Jax Jr December 17th – January 6th" -> { start: 'YYYY-MM-DD', end: 'YYYY-MM-DD' }
function parseRun(text, today) {
  const m = /([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?\s*[–—-]\s*([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?/.exec(oneLine(text));
  if (!m) return null;
  const m1 = MONTHS[m[1].toLowerCase()];
  const m2 = MONTHS[m[3].toLowerCase()];
  if (!m1 || !m2) return null;
  const pad = (n) => String(n).padStart(2, '0');
  let y1 = today.year;
  if (naiveMs(`${y1}-${pad(m1)}-${pad(+m[2])}`, '00:00') < naiveMs(today.date, '00:00') - 60 * 86400000) y1 += 1;
  let y2 = y1;
  if (m2 < m1 || (m2 === m1 && +m[4] < +m[2])) y2 += 1;
  return { start: `${y1}-${pad(m1)}-${pad(+m[2])}`, end: `${y2}-${pad(m2)}-${pad(+m[4])}` };
}

// Films the page marks as "Playing at Jax Jr" (trailer embed + caption).
function parsePlaying(html, today) {
  const films = [];
  const seen = new Set();
  const figRe = /<figure\b[^>]*wp-block-embed[^>]*>([\s\S]*?)<\/figure>/g;
  let m;
  while ((m = figRe.exec(html))) {
    const block = m[1];
    const capM = /<figcaption[^>]*>([\s\S]*?)<\/figcaption>/.exec(block);
    if (!capM) continue;
    const capText = oneLine(cleanText(capM[1]));
    if (!/playing\s+at\s+jax\s+jr/i.test(capText)) continue;
    const ifr = /<iframe\b[^>]*>/i.exec(block);
    if (!ifr) continue;
    const titleAttr = /title="([^"]*)"/i.exec(ifr[0]);
    const srcAttr = /src="([^"]*)"/i.exec(ifr[0]);
    const title = cleanTrailerTitle(titleAttr ? titleAttr[1] : '');
    if (!title) continue;
    const run = parseRun(capText.replace(/playing\s+at\s+jax\s+jr/i, ''), today);
    if (!run) continue;
    const key = normTitle(title);
    if (seen.has(key)) continue;
    seen.add(key);
    const yt = srcAttr ? /youtube(?:-nocookie)?\.com\/embed\/([\w-]+)/i.exec(decodeEntities(srcAttr[1])) : null;
    films.push({
      title,
      run,
      trailerUrl: yt ? `https://www.youtube.com/watch?v=${yt[1]}` : null,
    });
  }
  return films;
}

// Weekly hours box: "Monday: 7pm ... Saturday: 1pm 4pm 7pm 9pm Sunday: 1pm 4pm 7pm"
function parseHours(html) {
  const hours = {};
  const hIdx = html.search(/<h[1-6][^>]*>\s*Showtime Hours\s*<\/h[1-6]>/i);
  if (hIdx < 0) return hours;
  const seg = html.slice(hIdx, hIdx + 3000);
  const pM = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(seg);
  if (!pM) return hours;
  const parts = pM[1].split(/<strong>/i).slice(1);
  for (const part of parts) {
    const nameM = /^\s*([A-Za-z]+)\s*:?\s*<\/strong>([\s\S]*)$/i.exec(part);
    if (!nameM) continue;
    const day = nameM[1].toLowerCase();
    if (!WEEKDAYS.includes(day)) continue;
    const times = [];
    for (const t of nameM[2].matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/gi)) {
      let hh = +t[1] % 12;
      if (t[3].toLowerCase() === 'pm') hh += 12;
      times.push({ h: hh, m: +(t[2] || 0) });
    }
    if (times.length) hours[day] = times;
  }
  return hours;
}

function parsePosters(html) {
  const posters = [];
  const imgRe = /<img\b[^>]*>/g;
  let m;
  while ((m = imgRe.exec(html))) {
    const tag = m[0];
    const titleM = /data-image-title="([^"]*)"/i.exec(tag);
    const origM = /data-orig-file="([^"]*)"/i.exec(tag);
    if (!titleM || !origM) continue;
    const url = decodeEntities(origM[1]).split('?')[0];
    if (!/jaxjr\.com\/wp-content\/uploads\//i.test(url)) continue;
    posters.push({ title: decodeEntities(titleM[1]), url });
  }
  return posters;
}

function tokenSet(text) {
  const out = new Set();
  const base = normTitle(text).split(' ').filter((t) => t && !['the', 'of', 'a', 'an', 'part', 'movie'].includes(t));
  for (const t of base) {
    out.add(t);
    for (const alias of POSTER_ALIASES[t] || []) out.add(alias);
  }
  return out;
}

function findPoster(filmTitle, posters, used) {
  const want = tokenSet(filmTitle);
  let best = null;
  let bestScore = 0;
  for (const p of posters) {
    if (used.has(p.url)) continue;
    const have = tokenSet(p.title);
    let score = 0;
    for (const t of want) if (have.has(t)) score += 1;
    if (score > bestScore) { best = p; bestScore = score; }
  }
  return bestScore > 0 ? best : null;
}

function addDays(dateStr, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n));
  const pad = (v) => String(v).padStart(2, '0');
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

function weekdayOf(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  return WEEKDAYS[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)).getUTCDay()];
}

export async function build() {
  const startedAt = new Date();
  const html = await fetchText(HOME_URL);
  const cinemaNow = nowCinema(startedAt);
  const today = { year: +cinemaNow.date.slice(0, 4) };

  const hours = parseHours(html);
  if (!Object.keys(hours).length) throw new Error('No Showtime Hours found on jaxjr.com');
  const playing = parsePlaying(html, today);
  if (!playing.length) throw new Error('No films marked "Playing at Jax Jr" on jaxjr.com');
  const posters = parsePosters(html);

  const usedIds = new Set();
  const usedPosters = new Set();
  const keep = new Set();
  const films = [];
  const pad = (n) => String(n).padStart(2, '0');

  for (const item of playing) {
    let id = slugify(item.title);
    const base = id;
    let n = 2;
    while (usedIds.has(id)) id = `${base}-${n++}`;
    usedIds.add(id);

    // All open hours between the run start (not before today) and the run end.
    const shows = [];
    let day = item.run.start < cinemaNow.date ? cinemaNow.date : item.run.start;
    if (item.run.end < day) continue;
    for (let guard = 0; guard < 120 && day <= item.run.end; guard++, day = addDays(day, 1)) {
      for (const t of hours[weekdayOf(day)] || []) {
        const time = `${day}T${pad(t.h)}:${pad(t.m)}:00`;
        if (naiveMs(day, `${pad(t.h)}:${pad(t.m)}`) <= cinemaNow.ms) continue;
        shows.push({
          id: null,
          placeId: null,
          auditorium: 'Jax Jr. Cinemas',
          time,
          date: day,
          soldOut: false,
          available: true,
          ticketUrl: null,
          ticketTypes: [],
          fees: [],
        });
      }
    }
    shows.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    if (!shows.length) continue;

    let poster = null;
    const p = findPoster(item.title, posters, usedPosters);
    if (p) {
      usedPosters.add(p.url);
      const largeName = `${PREFIX}${id}.jpg`;
      const smallName = `${PREFIX}${id}-sm.jpg`;
      const okLarge = await downloadImage(p.url + '?resize=600,900&ssl=1', path.join(POSTER_DIR, largeName));
      const okSmall = okLarge ? await downloadImage(p.url + '?resize=300,450&ssl=1', path.join(POSTER_DIR, smallName)) : false;
      if (okLarge) keep.add(largeName);
      if (okSmall) keep.add(smallName);
      if (okLarge || okSmall) {
        poster = {
          small: `posters/${okSmall ? smallName : largeName}`,
          large: `posters/${okLarge ? largeName : smallName}`,
        };
      }
    }

    films.push({
      id,
      title: item.title,
      rating: '',
      runtimeMinutes: null,
      genres: [],
      synopsis: '',
      imdb: null,
      imdbId: null,
      trailerUrl: item.trailerUrl,
      showtimeLines: [],
      poster,
      shows,
      source: 'jaxjr.com home page',
    });
    await new Promise((r) => setTimeout(r, 100));
  }

  if (!films.length) throw new Error('No upcoming Jax Jr. shows built from jaxjr.com');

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
      showtimeNote: SHOWTIME_NOTE,
    },
    rangeText: null,
    imdbRatingsAsOf: null,
    nowPlaying: films,
    comingSoon: [],
  };
  const bytes = await writeJsonAtomic(OUT_FILE, feed);
  return `films=${films.length}, shows=${films.reduce((n, f) => n + f.shows.length, 0)}, bytes=${bytes}`;
}
