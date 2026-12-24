// Shared helpers for per-theater snapshot adapters.
// Each adapter owns one theater's public site, writes its own feed file, and
// keeps its own poster files (prefixed with "<theater-id>--").

import { mkdir, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';

export const UA = 'star4FEED-snapshot/1.0 (+https://github.com/amos-donn/star4feed)';

export function decodeEntities(s) {
  return String(s || '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

export function cleanText(html) {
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

export function oneLine(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

export function normTitle(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function slugify(s) {
  return normTitle(s).replace(/\s+/g, '-') || 'movie';
}

export async function fetchWithTimeout(url, headers = {}, timeoutMs = 30000) {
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

export async function fetchText(url) {
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`GET ${url} -> HTTP ${res.status}`);
  return res.text();
}

export async function downloadImage(url, dest) {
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

const tzFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

// Cinema wall-clock time stored as naively comparable UTC milliseconds.
export function nowCinema(date = new Date()) {
  const p = {};
  for (const part of tzFormatter.formatToParts(date)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  const pad = (n) => String(n).padStart(2, '0');
  return {
    date: `${p.year}-${pad(p.month)}-${pad(p.day)}`,
    ms: Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second),
  };
}

export function naiveMs(dateStr, timeStr) {
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr || '');
  const t = /^(\d{2}):(\d{2})/.exec(timeStr || '00:00');
  if (!d) return NaN;
  return Date.UTC(+d[1], +d[2] - 1, +d[3], +(t ? t[1] : 0), +(t ? t[2] : 0));
}

export async function writeJsonAtomic(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  const json = JSON.stringify(data, null, 2) + '\n';
  const tmp = file + '.tmp';
  await writeFile(tmp, json, 'utf8');
  await rename(tmp, file);
  return json.length;
}
