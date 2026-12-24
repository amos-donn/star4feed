#!/usr/bin/env node
// star4FEED snapshot builder.
// Fetches the cinema's public sources, merges them, drops passed shows,
// caches posters, and writes public/data/feed.json for the static frontend.
// No API keys, no browser, no Origin header (scheduleV1 returns 403 with Origin).

import { mkdir, writeFile, readFile, readdir, unlink, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(OUT_DIR, 'data');
const POSTER_DIR = path.join(OUT_DIR, 'posters');

const CINEMA = {
  name: 'Star Theatre of St. Johnsbury',
  site: 'https://star4cinemas.com/',
  phone: '(802) 748-9511',
  address: '17 Eastern Ave., St. Johnsbury, VT 05819',
  timeZone: 'America/New_York',
  rtn: '18015',
  chain: 'independent',
  ticketHome: 'https://app.formovietickets.com/?chain=independent&rtn=18015',
};

const URLS = {
  nowPlaying: 'https://star4cinemas.com/now-playing/',
  comingSoon: 'https://star4cinemas.com/coming-soon/',
  schedule: 'https://app.formovietickets.com/schedules/scheduleV1/L18015.json',
  showInfo: (id, place) =>
    `https://18015.formovietickets.com/app/rtsappdata/showinfo.json?scheduleId=${encodeURIComponent(id)}&placeId=${encodeURIComponent(place)}`,
  rtsPoster: (hash) => `https://app.formovietickets.com/schedules/graphics/${hash}_200_300_85.jpg`,
  imdbRatings: 'https://datasets.imdbws.com/title.ratings.tsv.gz',
  ticketLink: (showId, placeId) =>
    `https://app.formovietickets.com/?chain=independent&rtn=18015&showId=${encodeURIComponent(showId)}&placeId=${encodeURIComponent(placeId)}&page=pickTicket`,
};

const UA = 'star4FEED-snapshot/1.0 (+https://github.com/amos-donn/star4feed)';

// ---------- small helpers ----------

function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function cleanText(html) {
  return decodeEntities(
    String(html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function oneLine(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function normTitle(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function slugify(s) {
  return normTitle(s).replace(/\s+/g, '-') || 'movie';
}

function titleCase(s) {
  const small = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
  const words = String(s || '').toLowerCase().split(/\s+/);
  return words
    .map((w, i) => {
      if (i > 0 && small.has(w)) return w;
      // Keep simple hyphenated parts capitalized: "in-law" -> "In-Law"
      return w
        .split('-')
        .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : p))
        .join('-');
    })
    .join(' ');
}

async function fetchWithTimeout(url, headers = {}, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: { 'User-Agent': UA, Accept: '*/*', ...headers },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url) {
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`GET ${url} -> HTTP ${res.status}`);
  return res.text();
}

async function fetchJson(url) {
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`GET ${url} -> HTTP ${res.status}`);
  return res.json();
}

// ---------- cinema clock (America/New_York wall clock, stored as naively comparable ms) ----------

const tzFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: CINEMA.timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function tzParts(date = new Date()) {
  const parts = {};
  for (const p of tzFormatter.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return parts;
}

function naiveMs(y, mo, d, h = 0, mi = 0, s = 0) {
  return Date.UTC(y, mo - 1, d, h, mi, s);
}

function parseShowLocal(time) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(time || ''));
  if (!m) return null;
  return {
    date: `${m[1]}-${m[2]}-${m[3]}`,
    ms: naiveMs(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] || 0)),
  };
}

function nowCinemaMs() {
  const p = tzParts(new Date());
  return naiveMs(p.year, p.month, p.day, p.hour, p.minute, p.second);
}

function todayCinema() {
  const p = tzParts(new Date());
  const pad = (n) => String(n).padStart(2, '0');
  return { date: `${p.year}-${pad(p.month)}-${pad(p.day)}`, year: p.year, month: p.month, day: p.day };
}

// ---------- WordPress page parsing ----------

function extractHeadingModules(html) {
  const re = /<div class="fl-module fl-module-pp-heading[^"]*"[^>]*>[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/g;
  return html.match(re) || [];
}

function fieldFromSubheading(block, label) {
  const re = new RegExp(`<strong>\\s*${label}\\s*:?\\s*<\\/strong>([\\s\S]*?)(?=<br\\s*\\/?>|<\\/p>|<strong>|$)`, 'i');
  const m = re.exec(block);
  return m ? oneLine(cleanText(m[1])) : '';
}

function parseMovieModule(mod) {
  const titleMatch = /class="[^"]*pp-primary-title[^"]*"[^>]*>([\s\S]*?)<\/span>/.exec(mod);
  if (!titleMatch) return null;
  const title = oneLine(cleanText(titleMatch[1]));
  if (!title) return null;

  const subIdx = mod.indexOf('pp-sub-heading');
  const sub = subIdx >= 0 ? mod.slice(subIdx) : '';
  const fullText = oneLine(cleanText(sub));
  if (!/Rating\s*:/i.test(fullText) && !/Genre\s*:/i.test(fullText) && !/Synopsis\s*:/i.test(fullText)) {
    return null; // page heading or date-range module, not a film
  }

  // Take the IMDb link from this film's own heading module, so remakes and
  // same-title films never get matched to the wrong title page.
  const imdbMatch = /href="([^"]*imdb\.com\/title\/tt\d+[^"]*)"/.exec(mod);
  const imdbIdMatch = imdbMatch ? /imdb\.com\/title\/(tt\d+)/.exec(decodeEntities(imdbMatch[1])) : null;
  const imdbId = imdbIdMatch ? imdbIdMatch[1] : null;
  const firstParagraph = sub.indexOf('<p');
  const showtimeHtml = firstParagraph > 0 ? sub.slice(0, firstParagraph) : '';
  const showtimeLines = cleanText(showtimeHtml)
    .split('\n')
    .map(oneLine)
    .filter(Boolean);

  // Date line for coming soon: first <h3> before the field paragraph that is not a showtime pattern.
  let dateText = '';
  const h3 = /<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(showtimeHtml || sub);
  if (h3) {
    const txt = oneLine(cleanText(h3[1]));
    if (txt && !/\d{1,2}:\d{2}/.test(txt)) dateText = txt;
  }

  const genresRaw = fieldFromSubheading(sub, 'Genres?');
  const runtimeRaw = fieldFromSubheading(sub, 'Running Time');
  const minutesMatch = /(\d{1,3})\s*(?:mins?|minutes?)?\.?/i.exec(runtimeRaw);
  const synopsisBlock = sub.slice(sub.search(/<strong>\s*Synopsis\s*:?\s*<\/strong>/i));
  let synopsis = '';
  const synMatch = /<strong>\s*Synopsis\s*:?\s*<\/strong>([\s\S]*)$/i.exec(sub);
  if (synMatch) {
    synopsis = cleanText(synMatch[1].replace(/<\/div>[\s\S]*$/i, ''))
      .split('\n')
      .map(oneLine)
      .filter(Boolean)
      .join('\n');
  }

  return {
    title,
    imdb: imdbId ? `https://www.imdb.com/title/${imdbId}/` : null,
    imdbId,
    showtimeLines,
    dateText,
    genres: genresRaw
      ? genresRaw
          .split(/\s*[-–·|]\s*/)
          .map((g) => g.trim())
          .filter(Boolean)
      : [],
    rating: fieldFromSubheading(sub, 'Rating'),
    runtimeMinutes: minutesMatch ? Number(minutesMatch[1]) : null,
    synopsis,
  };
}

function parsePosterImages(html) {
  const posters = [];
  const imgRe = /<img\b[^>]*>/gi;
  let m;
  while ((m = imgRe.exec(html))) {
    const tag = m[0];
    const attr = (name) => {
      const a = new RegExp(`\\b${name}="([^"]*)"`, 'i').exec(tag);
      return a ? decodeEntities(a[1]) : '';
    };
    const src = attr('data-src') || attr('src');
    if (!/star4cinemas\.com\/wp-content\/uploads\//.test(src)) continue;
    const w = Number(attr('width') || 0);
    const h = Number(attr('height') || 0);
    // Movie posters are tall (2:3-ish); skip logo/header images.
    if (!(h >= 300 && h > w * 1.15)) continue;
    const srcset = attr('data-srcset') || attr('srcset');
    const large = src;
    let small = src;
    if (srcset) {
      const candidates = srcset
        .split(',')
        .map((part) => {
          const bits = part.trim().split(/\s+/);
          const width = parseInt((bits[1] || '').replace(/[^\d]/g, ''), 10) || 0;
          return { url: bits[0], width };
        })
        .filter((c) => c.url && c.width > 0);
      const target = 220;
      const best = candidates
        .filter((c) => c.width >= 150 && c.width <= 420)
        .sort((a, b) => Math.abs(a.width - target) - Math.abs(b.width - target))[0];
      if (best) small = best.url;
    }
    posters.push({ alt: attr('alt'), small, large });
  }
  return posters;
}

function attachPosters(movies, posters) {
  if (!posters.length) return movies;
  if (posters.length === movies.length) {
    movies.forEach((mv, i) => (mv.posterSources = posters[i]));
    return movies;
  }
  const used = new Set();
  for (const mv of movies) {
    const nt = normTitle(mv.title);
    let idx = posters.findIndex((p, i) => !used.has(i) && normTitle(p.alt) && nt.includes(normTitle(p.alt)));
    if (idx < 0) idx = posters.findIndex((p, i) => !used.has(i) && normTitle(p.alt).includes(nt));
    if (idx >= 0) {
      used.add(idx);
      mv.posterSources = posters[idx];
    }
  }
  // Any leftover movies get leftover posters in order.
  const leftovers = posters.filter((_, i) => !used.has(i));
  let li = 0;
  for (const mv of movies) if (!mv.posterSources && li < leftovers.length) mv.posterSources = leftovers[li++];
  return movies;
}

function parseNowPlaying(html) {
  const rangeMatch = /class="pp-heading-link"[^>]*>[\s\S]*?<\/a>|class="pp-primary-title"[^>]*>([\s\S]*?)<\/span>/.exec(html);
  let rangeText = '';
  const h2Re = /<h2[^>]*class="heading-title"[^>]*>[\s\S]*?<span class="[^"]*pp-primary-title[^"]*">([\s\S]*?)<\/span>/g;
  let hm;
  while ((hm = h2Re.exec(html))) {
    const txt = oneLine(cleanText(hm[1]));
    if (/thru|through|\d{1,2}\/\d{1,2}/i.test(txt) && /thru|through|-/i.test(txt)) {
      rangeText = txt;
      break;
    }
  }
  const seen = new Map();
  for (const mod of extractHeadingModules(html)) {
    const movie = parseMovieModule(mod);
    if (!movie) continue;
    const key = normTitle(movie.title);
    const prev = seen.get(key);
    if (!prev) seen.set(key, movie);
    else {
      // Prefer the copy with more filled fields (desktop/mobile duplicates).
      const score = (x) => ['rating', 'runtimeMinutes', 'synopsis', 'imdb'].filter((k) => x[k]).length + x.genres.length;
      if (score(movie) > score(prev)) seen.set(key, movie);
    }
  }
  const movies = attachPosters([...seen.values()], parsePosterImages(html));
  return { rangeText, movies };
}

const MONTHS = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function parseReleaseDate(dateText, today) {
  const txt = oneLine(dateText).replace(/\u200b/g, '');
  if (!txt) return null;
  const pad = (n) => String(n).padStart(2, '0');
  let month = null;
  for (const [name, num] of Object.entries(MONTHS)) {
    if (new RegExp(`\\b${name}\\b`, 'i').test(txt)) {
      month = num;
      break;
    }
  }
  if (month) {
    const dayMatch = new RegExp(`\\b${Object.keys(MONTHS).find((k) => MONTHS[k] === month)}\\b\\s+(\\d{1,2})`, 'i').exec(txt);
    const yearMatch = /\b(20\d{2})\b/.exec(txt);
    let year = yearMatch ? Number(yearMatch[1]) : today.year;
    if (!yearMatch) {
      if (dayMatch) {
        const cand = naiveMs(year, month, Number(dayMatch[1]));
        const floor = naiveMs(today.year, today.month, today.day) - 60 * 86400000;
        if (cand < floor) year += 1;
      } else if (month < today.month) {
        year += 1;
      }
    }
    if (dayMatch) return { date: `${year}-${pad(month)}-${pad(Number(dayMatch[1]))}`, precision: 'day' };
    return { date: `${year}-${pad(month)}-01`, precision: 'month' };
  }
  // Numeric like 12/22 or 12/22/2026
  const num = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/.exec(txt);
  if (num) {
    const year = num[3] ? Number(num[3]) : today.year;
    return { date: `${year}-${pad(Number(num[1]))}-${pad(Number(num[2]))}`, precision: 'day' };
  }
  return null;
}

function parseComingSoon(html, today) {
  const seen = new Map();
  for (const mod of extractHeadingModules(html)) {
    const movie = parseMovieModule(mod);
    if (!movie) continue;
    const key = normTitle(movie.title);
    const prev = seen.get(key);
    const score = (x) => ['rating', 'runtimeMinutes', 'synopsis', 'imdb', 'dateText'].filter((k) => x[k]).length + x.genres.length;
    if (!prev || score(movie) > score(prev)) seen.set(key, movie);
  }
  const movies = [...seen.values()].map((mv) => ({ ...mv, release: parseReleaseDate(mv.dateText, today) }));
  return attachPosters(movies, parsePosterImages(html));
}

// ---------- schedule + showinfo ----------

function normalizeRating(r) {
  if (!r) return '';
  return String(r).trim().replace(/^PG-?13$/i, 'PG-13').replace(/^NC-?17$/i, 'NC-17');
}

function rtsPosterForTitle(title, graphics) {
  if (!title || !Array.isArray(graphics)) return null;
  const ids = Array.isArray(title.Graphics) ? title.Graphics : [];
  const g = graphics.find((x) => x && x.id != null && ids.includes(x.id) && x.type === 1 && x.hash);
  return g ? { small: URLS.rtsPoster(g.hash), large: URLS.rtsPoster(g.hash) } : null;
}

async function fetchShowInfo(show, queueDelayMs = 40) {
  try {
    const res = await fetchWithTimeout(URLS.showInfo(show.id, show.placeId), {}, 25000);
    if (!res.ok) return { available: false, ticketTypes: [], fees: [] };
    const data = await res.json();
    if (!data || data.type === 'error' || !Array.isArray(data.Ticket)) {
      return { available: false, ticketTypes: [], fees: [] };
    }
    const ticketTypes = data.Ticket.map((t) => ({
      name: String(t.Name || '').trim(),
      total: typeof t.PriceWOTax100 === 'number' && typeof t.Tax100 === 'number' ? (t.PriceWOTax100 + t.Tax100) / 100 : null,
    })).filter((t) => t.name && t.total != null);
    const rtnFees = data.Settings && data.Settings.fees && Array.isArray(data.Settings.fees.rtnFees)
      ? data.Settings.fees.rtnFees : [];
    const fees = rtnFees.map((f) => ({
      name: String(f.name || '').trim(),
      type: String(f.type || '').trim(),
      amount: typeof f.amountx100 === 'number' ? f.amountx100 / 100 : null,
    })).filter((f) => f.name && f.amount != null && f.amount > 0);
    return { available: true, ticketTypes, fees };
  } catch {
    return { available: false, ticketTypes: [], fees: [] };
  } finally {
    if (queueDelayMs) await new Promise((r) => setTimeout(r, queueDelayMs));
  }
}

// ---------- poster caching ----------

async function downloadImage(url, dest) {
  try {
    const res = await fetchWithTimeout(url, { Accept: 'image/*' }, 25000);
    if (!res.ok) return false;
    const type = res.headers.get('content-type') || '';
    if (!type.startsWith('image/')) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 500) return false;
    await writeFile(dest, buf);
    return true;
  } catch {
    return false;
  }
}

async function resolvePosters(films) {
  await mkdir(POSTER_DIR, { recursive: true });
  const keep = new Set();
  for (const film of films) {
    const src = film._posterSources; // { small, large } candidate URLs, or null
    const alt = film._posterSourcesAlt || null;
    if (!src && !alt) {
      film.poster = null;
      continue;
    }
    const largeName = `${film.id}.jpg`;
    const smallName = `${film.id}-sm.jpg`;
    let okLarge = false;
    let okSmall = false;
    if (src) {
      okLarge = await downloadImage(src.large, path.join(POSTER_DIR, largeName));
      okSmall = await downloadImage(src.small || src.large, path.join(POSTER_DIR, smallName));
    }
    if (!okLarge && !okSmall && alt) {
      okLarge = await downloadImage(alt.large, path.join(POSTER_DIR, largeName));
      okSmall = await downloadImage(alt.small || alt.large, path.join(POSTER_DIR, smallName));
    }
    if (okLarge || okSmall) {
      if (okLarge) keep.add(largeName);
      if (okSmall) keep.add(smallName);
      film.poster = {
        small: (okSmall ? `posters/${smallName}` : `posters/${largeName}`),
        large: (okLarge ? `posters/${largeName}` : `posters/${smallName}`),
      };
    } else if (src || alt) {
      // Last resort: hotlink the original poster URL.
      const remote = src || alt;
      film.poster = { small: remote.small || remote.large, large: remote.large };
    } else {
      film.poster = null;
    }
    delete film._posterSources;
    delete film._posterSourcesAlt;
  }
  // Clean out poster files from films no longer listed.
  try {
    const existing = await readdir(POSTER_DIR);
    for (const f of existing) {
      // Other theaters keep their own prefixed poster files ("<theater-id>--...").
      if (!keep.has(f) && !f.includes('--')) await unlink(path.join(POSTER_DIR, f)).catch(() => {});
    }
  } catch {
    /* poster dir may not exist yet */
  }
}

// ---------- IMDb ratings ----------

// Fetches IMDb's public title ratings dataset once per UTC day. The dataset is
// published by IMDb at datasets.imdbws.com and updated daily. Runs later in the
// same day reuse the dated values already in the committed snapshot, so the
// numbers on the site always carry their as-of date.
async function attachImdbRatings(films) {
  const wanted = [...new Set(films.map((f) => f.imdbId).filter(Boolean))];
  const todayUtc = new Date().toISOString().slice(0, 10);
  let prev = null;
  try {
    prev = JSON.parse(await readFile(path.join(DATA_DIR, 'feed.json'), 'utf8'));
  } catch {
    prev = null;
  }
  const prevMap = new Map();
  const prevAsOf = prev && typeof prev.imdbRatingsAsOf === 'string' ? prev.imdbRatingsAsOf : null;
  if (prev) {
    for (const f of [...(prev.nowPlaying || []), ...(prev.comingSoon || [])]) {
      if (!f || !f.imdbId) continue;
      prevMap.set(f.imdbId, {
        rating: typeof f.imdbRating === 'number' && f.imdbRating > 0 ? f.imdbRating : null,
        votes: typeof f.imdbVotes === 'number' && f.imdbVotes > 0 ? f.imdbVotes : null,
      });
    }
  }
  const prevCovers = Boolean(prevAsOf) && wanted.every((id) => prevMap.has(id));
  let map = new Map();
  let asOf = null;
  let fetched = false;
  const usePrev = () => {
    if (!prevAsOf) return false;
    map = new Map();
    for (const id of wanted) {
      const v = prevMap.get(id);
      if (v && typeof v.rating === 'number' && typeof v.votes === 'number') map.set(id, v);
    }
    asOf = prevAsOf;
    return true;
  };
  if (prevAsOf === todayUtc && prevCovers) {
    usePrev();
  } else {
    try {
      console.log('[snapshot] fetching IMDb ratings dataset...');
      const res = await fetchWithTimeout(URLS.imdbRatings, { Accept: 'application/gzip, application/octet-stream' }, 60000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 100000) throw new Error('file too small');
      const lastMod = res.headers.get('last-modified');
      const lmDate = lastMod && !Number.isNaN(Date.parse(lastMod)) ? new Date(lastMod).toISOString().slice(0, 10) : null;
      const runDate = res.headers.get('x-amz-meta-run-date');
      asOf = lmDate || (runDate && /^\d{4}-\d{2}-\d{2}$/.test(runDate) ? runDate : todayUtc);
      const want = new Set(wanted);
      const text = gunzipSync(buf).toString('utf8');
      const lines = text.split('\n');
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;
        const t1 = line.indexOf('\t');
        if (t1 < 3) continue;
        const id = line.slice(0, t1);
        if (!want.has(id)) continue;
        const t2 = line.indexOf('\t', t1 + 1);
        if (t2 < 0) continue;
        const rating = Number(line.slice(t1 + 1, t2));
        const votes = Number(line.slice(t2 + 1));
        if (Number.isFinite(rating) && rating > 0 && Number.isFinite(votes) && votes > 0) {
          map.set(id, { rating, votes: Math.round(votes) });
        }
      }
      fetched = true;
    } catch (err) {
      console.warn(`[snapshot] IMDb ratings fetch failed: ${err.message}`);
      if (!usePrev()) {
        map = new Map();
        asOf = null;
      }
    }
  }
  for (const f of films) {
    const r = f.imdbId ? map.get(f.imdbId) : null;
    f.imdbRating = r ? r.rating : null;
    f.imdbVotes = r ? r.votes : null;
  }
  return {
    wanted: wanted.length,
    matched: films.filter((f) => typeof f.imdbRating === 'number').length,
    asOf,
    fetched,
  };
}

// ---------- main ----------

async function main() {
  const startedAt = new Date();
  console.log(`[snapshot] start ${startedAt.toISOString()}`);

  const [nowHtml, soonHtml, schedule] = await Promise.all([
    fetchText(URLS.nowPlaying),
    fetchText(URLS.comingSoon),
    fetchJson(URLS.schedule),
  ]);
  if (!schedule || !schedule.location || !Array.isArray(schedule.location.Titles)) {
    throw new Error('Schedule JSON has an unexpected shape');
  }
  const location = schedule.location;
  if (location.rtn && String(location.rtn) !== CINEMA.rtn) {
    throw new Error(`Unexpected rtn ${location.rtn}; expected ${CINEMA.rtn}`);
  }

  const today = todayCinema();
  const nowMs = nowCinemaMs();
  const nowPlayingWp = parseNowPlaying(nowHtml);
  const comingSoonWpMovies = parseComingSoon(soonHtml, today);
  console.log(`[snapshot] wp now-playing=${nowPlayingWp.movies.length} coming-soon=${comingSoonWpMovies.length}`);

  const places = new Map((location.places || []).map((p) => [Number(p.localPlaceID), String(p.name || '')]));
  const usedIds = new Set();
  const uniqueId = (base) => {
    let id = base;
    let n = 2;
    while (usedIds.has(id)) id = `${base}-${n++}`;
    usedIds.add(id);
    return id;
  };

  // All upcoming shows from the schedule, grouped by normalized title.
  const scheduleByTitle = new Map();
  for (const t of location.Titles) {
    const shows = (Array.isArray(t.Shows) ? t.Shows : [])
      .map((s) => {
        const local = parseShowLocal(s.time);
        if (!local || local.ms <= nowMs) return null; // drop shows that already started
        return {
          id: Number(s.Id),
          placeId: Number(s.place),
          auditorium: places.get(Number(s.place)) || `AUD ${s.place}`,
          time: String(s.time).slice(0, 19),
          date: local.date,
          _ms: local.ms,
          soldOut: Boolean(s.so),
          ticketUrl: URLS.ticketLink(s.Id, s.place),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a._ms - b._ms);
    scheduleByTitle.set(normTitle(t.title), { rts: t, shows, used: false });
  }

  const nowFilms = [];
  for (const mv of nowPlayingWp.movies) {
    const sched = scheduleByTitle.get(normTitle(mv.title)) || null;
    const rts = sched ? sched.rts : null;
    if (sched) sched.used = true;
    const rtsPoster = rtsPosterForTitle(rts, location.Graphics);
    let posterSources = mv.posterSources || null;
    if (rtsPoster) {
      if (!posterSources) posterSources = rtsPoster;
      else {
        // Keep WP poster if it exists; remember RTS as a fallback via film._posterSourcesAlt.
      }
    }
    const runtime = mv.runtimeMinutes || (rts && rts.lengthsecs ? Math.round(Number(rts.lengthsecs) / 60) : null);
    nowFilms.push({
      id: uniqueId(slugify(mv.title)),
      title: mv.title,
      rating: normalizeRating(mv.rating || (rts && rts.rating) || ''),
      runtimeMinutes: runtime || null,
      genres: mv.genres || [],
      synopsis: mv.synopsis || '',
      imdb: mv.imdb || null,
      imdbId: mv.imdbId || null,
      showtimeLines: mv.showtimeLines || [],
      _posterSources: posterSources,
      _posterSourcesAlt: mv.posterSources && rtsPoster ? rtsPoster : null,
      shows: sched ? sched.shows : [],
      source: sched ? 'wordpress+schedule' : 'wordpress',
    });
  }

  // Films in the ticketing schedule that WordPress has not listed yet: still show them.
  for (const [key, entry] of scheduleByTitle) {
    if (entry.used) continue;
    if (!entry.shows.length) continue; // nothing upcoming, no data to show
    const rts = entry.rts;
    const title = titleCase(rts.title);
    nowFilms.push({
      id: uniqueId(slugify(title)),
      title,
      rating: normalizeRating(rts.rating || ''),
      runtimeMinutes: rts.lengthsecs ? Math.round(Number(rts.lengthsecs) / 60) : null,
      genres: [],
      synopsis: cleanText(rts.synopsis || ''),
      imdb: null,
      imdbId: null,
      showtimeLines: [],
      _posterSources: rtsPosterForTitle(rts, location.Graphics),
      _posterSourcesAlt: null,
      shows: entry.shows,
      source: 'schedule',
    });
  }

  // Fetch showinfo (prices + availability) for each upcoming show.
  const allShows = nowFilms.flatMap((f) => f.shows);
  console.log(`[snapshot] upcoming shows=${allShows.length}, fetching showinfo...`);
  const CONCURRENCY = 4;
  for (let i = 0; i < allShows.length; i += CONCURRENCY) {
    const batch = allShows.slice(i, i + CONCURRENCY);
    const infos = await Promise.all(batch.map((s) => fetchShowInfo(s, 30)));
    batch.forEach((s, j) => {
      s.available = infos[j].available;
      s.ticketTypes = infos[j].ticketTypes;
      s.fees = infos[j].fees;
    });
  }
  for (const f of nowFilms) {
    for (const s of f.shows) {
      delete s._ms;
      if (!s.available) s.ticketUrl = null;
    }
  }

  const comingSoon = comingSoonWpMovies.map((mv) => ({
    id: uniqueId(slugify(mv.title)),
    title: mv.title,
    rating: normalizeRating(mv.rating || ''),
    runtimeMinutes: mv.runtimeMinutes || null,
    genres: mv.genres || [],
    synopsis: mv.synopsis || '',
    imdb: mv.imdb || null,
    imdbId: mv.imdbId || null,
    releaseDate: mv.release ? mv.release.date : null,
    releasePrecision: mv.release ? mv.release.precision : null,
    _posterSources: mv.posterSources || null,
    shows: [],
    saleOpen: false,
  }));

  // IMDb ratings and vote counts come from IMDb's public title ratings dataset
  // (datasets.imdbws.com), which IMDb updates once a day. The dataset is fetched
  // on the first run of each UTC day; later runs reuse the dated values already
  // in the previous snapshot. If a new title appears or the day changes, it is
  // fetched again.
  const allFilms = [...nowFilms, ...comingSoon];
  const rated = await attachImdbRatings(allFilms);
  console.log(`[snapshot] IMDb ratings: matched=${rated.matched}/${rated.wanted}, asOf=${rated.asOf || 'none'}`);

  // Cache posters for every film.
  await resolvePosters(allFilms);

  // Sort shows again after decoration and strip internal fields.
  const cleanShows = (shows) =>
    shows
      .slice()
      .sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0))
      .map((s) => ({
        id: s.id,
        placeId: s.placeId,
        auditorium: s.auditorium,
        time: s.time,
        date: s.date,
        soldOut: s.soldOut,
        available: s.available,
        ticketUrl: s.ticketUrl,
        ticketTypes: s.ticketTypes || [],
        fees: s.fees || [],
      }));

  const stripFilm = (f) => {
    const { _posterSources, _posterSourcesAlt, ...rest } = f;
    return { ...rest, shows: cleanShows(f.shows || []) };
  };

  const feed = {
    generatedAt: startedAt.toISOString(),
    timeZone: CINEMA.timeZone,
    cinema: {
      name: CINEMA.name,
      site: CINEMA.site,
      phone: CINEMA.phone,
      address: CINEMA.address,
      ticketHome: CINEMA.ticketHome,
    },
    rangeText: nowPlayingWp.rangeText || null,
    imdbRatingsAsOf: rated.asOf || null,
    nowPlaying: nowFilms.map(stripFilm),
    comingSoon: comingSoon.map(stripFilm),
  };

  if (!feed.nowPlaying.length && !feed.comingSoon.length) {
    throw new Error('Both lists are empty; refusing to replace the snapshot with an empty feed');
  }

  await mkdir(DATA_DIR, { recursive: true });
  const json = JSON.stringify(feed, null, 2) + '\n';
  const tmp = path.join(DATA_DIR, 'feed.json.tmp');
  await writeFile(tmp, json, 'utf8');
  await rename(tmp, path.join(DATA_DIR, 'feed.json'));
  console.log(
    `[snapshot] wrote public/data/feed.json: nowPlaying=${feed.nowPlaying.length}, comingSoon=${feed.comingSoon.length}, shows=${allShows.length}, bytes=${json.length}`
  );

  // Build every additional covered theater with its own adapter. A failure in
  // one adapter keeps its previous feed and does not block the others.
  const adapterDir = path.join(ROOT, 'scripts', 'adapters');
  let adapterFiles = [];
  try {
    adapterFiles = (await readdir(adapterDir)).filter((f) => f.endsWith('.mjs') && !f.startsWith('_')).sort();
  } catch {
    adapterFiles = [];
  }
  for (const file of adapterFiles) {
    try {
      const mod = await import(pathToFileURL(path.join(adapterDir, file)).href);
      if (typeof mod.build !== 'function') continue;
      const res = await mod.build();
      console.log(`[snapshot] ${file}: ${typeof res === 'string' ? res : 'ok'}`);
    } catch (err) {
      console.error(`[snapshot] ${file} FAILED: ${err && err.message ? err.message : err}`);
    }
  }
}

main().catch((err) => {
  console.error(`[snapshot] FAILED: ${err && err.stack ? err.stack : err}`);
  process.exit(1);
});
