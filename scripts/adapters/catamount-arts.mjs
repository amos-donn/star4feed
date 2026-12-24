// Adapter for Catamount Arts (catamountarts.org).
// Source: the public /film/ page (list of upcoming film shows) and each show's
// public detail page. Showtimes and ticket links come from the page's schema.org
// Event data; rating, runtime, synopsis and trailer come from the detail block.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdir, unlink } from 'node:fs/promises';
import {
  fetchText, decodeEntities, cleanText, oneLine, slugify,
  downloadImage, nowCinema, naiveMs, writeJsonAtomic,
} from './_shared.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSTER_DIR = path.join(ROOT, 'public', 'posters');
const OUT_FILE = path.join(ROOT, 'public', 'data', 'feeds', 'catamount-arts.json');

export const THEATER = {
  id: 'catamount-arts',
  name: 'Catamount Arts',
  site: 'https://www.catamountarts.org/',
  phone: '(802) 748-2600',
  address: '115 Eastern Ave., St. Johnsbury, VT 05819',
  ticketHome: 'https://www.catamountarts.org/find-tickets',
};

const FILM_URL = 'https://www.catamountarts.org/film/';
const PREFIX = 'catamount-arts--';

function parseFilmList(html) {
  const seen = new Map();
  const re = /<div class="media media--list-item">([\s\S]*?)<div class="media__view-details">/g;
  let m;
  while ((m = re.exec(html))) {
    const block = m[1];
    const link = /<a class="media__info" href="([^"]+)"/.exec(block) || /href="([^"]+)"/.exec(block);
    const titleM = /<div class="media__title">([\s\S]*?)<\/div>/.exec(block);
    const imgM = /<img[^>]*data-src="([^"]+)"/.exec(block);
    if (!link || !titleM) continue;
    const url = decodeEntities(link[1]);
    const title = oneLine(decodeEntities(titleM[1].replace(/<[^>]+>/g, '')));
    if (!/\/show\/details\//.test(url) || !title) continue;
    if (!seen.has(url)) seen.set(url, { url, title, image: imgM ? decodeEntities(imgM[1]) : '' });
  }
  return [...seen.values()];
}

function parseEvents(html) {
  const events = [];
  const seen = new Set();
  for (const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    let json;
    try { json = JSON.parse(m[1].trim()); } catch { continue; }
    const graph = Array.isArray(json['@graph']) ? json['@graph'] : [json];
    for (const node of graph) {
      if (!node || node['@type'] !== 'Event') continue;
      const mm = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(String(node.startDate || ''));
      if (!mm) continue;
      let offer = node.offers;
      if (Array.isArray(offer)) offer = offer[0];
      const ticketUrl = offer && offer.url ? decodeEntities(String(offer.url)) : null;
      const time = `${mm[1]}T${mm[2]}:00`;
      const key = time + '|' + (ticketUrl || '');
      if (seen.has(key)) continue;
      seen.add(key);
      events.push({ date: mm[1], time, ticketUrl });
    }
  }
  return events;
}

function parseInfo(html) {
  const start = html.indexOf('<div class="event-detail__info">');
  const out = { rating: '', runtimeMinutes: null, synopsis: '', trailerUrl: null };
  if (start < 0) return out;
  let end = html.indexOf('<div class="event-detail__dates', start);
  if (end < 0) end = Math.min(html.length, start + 40000);
  let block = html.slice(start, end);

  const ratingM = /Rating:<\/span>\s*([^<]+)/i.exec(block);
  if (ratingM) out.rating = oneLine(decodeEntities(ratingM[1]));
  const runtimeM = /Runtime:<\/span>\s*(\d+)\s*(?:minutes?|mins?)/i.exec(block);
  if (runtimeM) out.runtimeMinutes = Number(runtimeM[1]);
  const trailerM = /<a[^>]+href="([^"]+)"[^>]*>\s*trailer\s*<\/a>/i.exec(block);
  if (trailerM) out.trailerUrl = decodeEntities(trailerM[1]);

  const castIdx = block.search(/<span class="BoldText">Cast:<\/span>/i);
  if (castIdx >= 0) {
    let rest = block.slice(castIdx);
    rest = rest.replace(/^<span class="BoldText">Cast:<\/span>[\s\S]*?<span><br\s*\/?><\/span>/i, '');
    rest = rest.replace(/^(?:\s*<span><br\s*\/?><\/span>)+/i, '');
    const stop = rest.search(/Watch the\s*(?:<a|$)|<a[^>]*>\s*trailer\s*<\/a>/i);
    if (stop >= 0) rest = rest.slice(0, stop);
    out.synopsis = cleanText(rest).replace(/\n+/g, '\n').trim();
  }
  return out;
}

export async function build() {
  const startedAt = new Date();
  const listHtml = await fetchText(FILM_URL);
  const items = parseFilmList(listHtml);
  if (!items.length) throw new Error('No films found on catamountarts.org/film/');

  const { ms: nowMs } = nowCinema();
  const usedIds = new Set();
  const keep = new Set();
  const films = [];

  for (const item of items) {
    const html = await fetchText(item.url);
    const events = parseEvents(html)
      .filter((e) => naiveMs(e.date, e.time.slice(11, 16)) > nowMs)
      .sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    if (!events.length) continue;

    const info = parseInfo(html);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
    const title = oneLine(decodeEntities((h1 ? h1[1] : item.title).replace(/<[^>]+>/g, ' '))) || item.title;

    let id = slugify(title);
    const base = id;
    let n = 2;
    while (usedIds.has(id)) id = `${base}-${n++}`;
    usedIds.add(id);

    const shows = events.map((e) => {
      const ei = /EventInstanceID=(\d+)/.exec(e.ticketUrl || '');
      return {
        id: ei ? Number(ei[1]) : null,
        placeId: null,
        auditorium: 'Catamount Arts Center',
        time: e.time,
        date: e.date,
        soldOut: false,
        available: true,
        ticketUrl: e.ticketUrl,
        ticketTypes: [],
        fees: [],
      };
    });

    const posterSrc = item.image ||
      (/event-detail__img[^>]*?data-src="([^"]+)"/.exec(html) || [])[1] || '';
    let poster = null;
    if (posterSrc) {
      const largeName = `${PREFIX}${id}.jpg`;
      const smallName = `${PREFIX}${id}-sm.jpg`;
      const okLarge = await downloadImage(posterSrc, path.join(POSTER_DIR, largeName));
      const okSmall = okLarge ? await downloadImage(posterSrc, path.join(POSTER_DIR, smallName)) : false;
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
      title,
      rating: info.rating,
      runtimeMinutes: info.runtimeMinutes,
      genres: [],
      synopsis: info.synopsis,
      imdb: null,
      imdbId: null,
      trailerUrl: info.trailerUrl,
      showtimeLines: [],
      poster,
      shows,
      source: 'catamountarts.org film page',
    });
    await new Promise((r) => setTimeout(r, 120));
  }

  if (!films.length) throw new Error('No upcoming films parsed from catamountarts.org');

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
    },
    rangeText: null,
    imdbRatingsAsOf: null,
    nowPlaying: films,
    comingSoon: [],
  };
  const bytes = await writeJsonAtomic(OUT_FILE, feed);
  return `films=${films.length}, shows=${films.reduce((n, f) => n + f.shows.length, 0)}, bytes=${bytes}`;
}
