// Adapter for The Colonial Theatre (bethlehemcolonial.org), Bethlehem, NH.
// Source: the public "All Upcoming Films" list (/series/movies/) and each
// event's public page. Showtimes and ticket links come from the page's
// schema.org Event data (subEvent = each performance, offers = ThunderTix).
// The film season runs May through December; when the cinema posts no upcoming
// film events, the feed is written with an empty list and a season note.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdir, unlink } from 'node:fs/promises';
import {
  fetchText, decodeEntities, oneLine, slugify,
  downloadImage, nowCinema, naiveMs, writeJsonAtomic,
} from './_shared.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSTER_DIR = path.join(ROOT, 'public', 'posters');
const OUT_FILE = path.join(ROOT, 'public', 'data', 'feeds', 'the-colonial-theatre.json');

export const THEATER = {
  id: 'the-colonial-theatre',
  name: 'The Colonial Theatre',
  site: 'https://bethlehemcolonial.org/',
  phone: '(603) 869-3422',
  address: '2050 Main St, Bethlehem, NH 03574',
  ticketHome: 'https://bethlehemcolonial.org/series/movies/',
};

const LIST_URL = 'https://bethlehemcolonial.org/series/movies/';
const PREFIX = 'the-colonial-theatre--';
const SEASON_NOTE = 'The Colonial Theatre is closed for the season. Film showtimes return in May 2027. Call (603) 869-3422 for the event line.';

function stripTags(html) {
  return oneLine(decodeEntities(String(html || '').replace(/<[^>]+>/g, ' ')));
}

// One card per upcoming film event on the list page.
export function parseEventList(html) {
  const items = [];
  const seen = new Set();
  const artRe = /<article\b[^>]*class="[^"]*mc_event[^"]*"[^>]*>([\s\S]*?)<\/article>/g;
  let m;
  while ((m = artRe.exec(html))) {
    const block = m[1];
    const urlM = /href="([^"]*\/events\/[^"#?]+)"/.exec(block);
    if (!urlM) continue;
    const url = decodeEntities(urlM[1]);
    if (seen.has(url)) continue;
    const h2 = /<h2[^>]*class="entry-title"[^>]*>([\s\S]*?)<\/h2>/.exec(block);
    if (!h2) continue;
    const spanM = /<span[^>]*class="title"[^>]*>([\s\S]*?)<\/span>/.exec(h2[1]);
    const title = stripTags(spanM ? spanM[1] : h2[1]);
    if (!title) continue;
    const smallM = /<small[^>]*class="event-title[^"]*"[^>]*>([\s\S]*?)<\/small>/.exec(h2[1]);
    const dateM = /<h4[^>]*class="dates"[^>]*>([\s\S]*?)<\/h4>/.exec(block);
    const ticketM = /href="(https?:\/\/[^"]*thundertix\.com\/[^"]+)"/.exec(block);
    seen.add(url);
    items.push({
      url,
      title,
      series: smallM ? stripTags(smallM[1]).replace(/:\s*$/, '') : '',
      dateText: dateM ? stripTags(dateM[1]) : '',
      ticketUrl: ticketM ? decodeEntities(ticketM[1]) : null,
    });
  }
  return items;
}

function imageUrl(image) {
  if (!image) return '';
  if (typeof image === 'string') return decodeEntities(image);
  if (Array.isArray(image)) return imageUrl(image[0]);
  if (typeof image === 'object' && image.url) return decodeEntities(String(image.url));
  return '';
}

// Film details + every performance from one event page.
export function parseEventPage(html) {
  let event = null;
  for (const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    let json;
    try { json = JSON.parse(m[1].trim()); } catch { continue; }
    const graph = Array.isArray(json['@graph']) ? json['@graph'] : [json];
    for (const node of graph) {
      if (!node || node['@type'] !== 'Event' || !node.startDate) continue;
      if (!event || (Array.isArray(node.subEvent) && node.subEvent.length)) event = node;
    }
  }
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
  const og = /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/.exec(html);
  const yt = /youtube(?:-nocookie)?\.com\/embed\/([\w-]+)/.exec(html);
  const name = event && event.name ? oneLine(event.name) : stripTags(h1 ? h1[1] : '');
  const description = event && event.description ? oneLine(event.description) : '';
  const image = (event && event.image ? imageUrl(event.image) : '') || (og ? decodeEntities(og[1]) : '');
  const trailerUrl = yt ? `https://www.youtube.com/watch?v=${yt[1]}` : null;

  const perfSources = event && Array.isArray(event.subEvent) && event.subEvent.length ? event.subEvent : (event ? [event] : []);
  const shows = perfSources.map((e) => {
    const mm = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(String(e.startDate || ''));
    if (!mm) return null;
    let offer = e.offers;
    if (Array.isArray(offer)) offer = offer[0];
    const ticketUrl = offer && offer.url ? decodeEntities(String(offer.url)) : null;
    const availability = offer && offer.availability ? String(offer.availability) : '';
    return {
      date: mm[1],
      time: `${mm[1]}T${mm[2]}:00`,
      ticketUrl: ticketUrl && !/^https?:\/\/bethlehemcolonial\.org\//i.test(ticketUrl) ? ticketUrl : null,
      soldOut: /SoldOut/i.test(availability),
    };
  }).filter(Boolean);

  const runtimeM = /(\d+)\s*h(?:\s*(\d+)\s*m)?|\b(\d+)\s*m\b/.exec(description);
  let runtimeMinutes = null;
  if (runtimeM) {
    runtimeMinutes = runtimeM[3] ? Number(runtimeM[3]) : Number(runtimeM[1]) * 60 + Number(runtimeM[2] || 0);
    if (runtimeMinutes < 30 || runtimeMinutes > 400) runtimeMinutes = null;
  }
  const ratingM = /\b(NC-17|PG-13|PG|G|R|NR)\b(?!\s*[a-z])/.exec(description);

  return {
    name,
    description,
    runtimeMinutes,
    rating: ratingM ? ratingM[1] : '',
    image,
    trailerUrl,
    shows: shows.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0)),
  };
}

export async function build() {
  const startedAt = new Date();
  const listHtml = await fetchText(LIST_URL);
  const items = parseEventList(listHtml);
  const now = nowCinema(startedAt);
  const usedIds = new Set();
  const keep = new Set();
  const films = [];

  for (const item of items) {
    let detail;
    try {
      detail = parseEventPage(await fetchText(item.url));
      await new Promise((r) => setTimeout(r, 120));
    } catch {
      continue;
    }
    const shows = detail.shows
      .filter((s) => naiveMs(s.date, s.time.slice(11, 16)) > now.ms)
      .map((s) => ({
        id: null,
        placeId: null,
        auditorium: 'The Colonial Theatre',
        time: s.time,
        date: s.date,
        soldOut: s.soldOut,
        available: true,
        ticketUrl: s.soldOut ? null : (s.ticketUrl || item.ticketUrl || null),
        ticketTypes: [],
        fees: [],
      }));
    if (!shows.length) continue;

    const title = detail.name || item.title;
    let id = slugify(title);
    const base = id;
    let n = 2;
    while (usedIds.has(id)) id = `${base}-${n++}`;
    usedIds.add(id);

    let poster = null;
    if (detail.image) {
      const extM = /\.(png|jpe?g|webp)(?:\?|$)/i.exec(detail.image);
      const ext = extM ? extM[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
      const fileName = `${PREFIX}${id}.${ext}`;
      const ok = await downloadImage(detail.image, path.join(POSTER_DIR, fileName));
      if (ok) {
        keep.add(fileName);
        poster = { small: `posters/${fileName}`, large: `posters/${fileName}` };
      }
    }

    films.push({
      id,
      title,
      rating: detail.rating,
      runtimeMinutes: detail.runtimeMinutes,
      genres: [],
      synopsis: detail.description,
      imdb: null,
      imdbId: null,
      trailerUrl: detail.trailerUrl,
      showtimeLines: [],
      poster,
      shows,
      source: 'bethlehemcolonial.org event page',
    });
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
      showtimeNote: films.length ? null : SEASON_NOTE,
    },
    rangeText: null,
    imdbRatingsAsOf: null,
    nowPlaying: films,
    comingSoon: [],
  };
  const bytes = await writeJsonAtomic(OUT_FILE, feed);
  return `films=${films.length}, shows=${films.reduce((n, f) => n + f.shows.length, 0)}, bytes=${bytes}`;
}
