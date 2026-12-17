# star4cinemas.com — Data Audit for star4FEED

Audit date: 2026-12-17 (UTC). Tested with `curl` from a Linux cloud VM against the live site.
Theater: **Star Theatre of St. Johnsbury** (Independent Cinemas group, main office in Red Hook, NY).
Address: 17 Eastern Ave., St. Johnsbury, VT 05819. Phone (802) 748-9511. Office phone (845) 758-3322.

This file describes where the movie, showtime and ticket data comes from and how a wrapper app
can read it. No app code was written.

---

## 1. Short answer

There are **two separate data sources**, and they do not hold the same data.

| Need | Source | Type | Reliable? |
|---|---|---|---|
| Playing now + showtime text (e.g. `Daily 3:00 4:15 6:00 7:15`) | WordPress page `/now-playing/` | Server-rendered HTML, hand-edited in Beaver Builder | Manual, but updated often (hours before this audit) |
| Coming soon titles, date, genre, rating, runtime, director, writers, stars, synopsis, IMDb link, poster | WordPress page `/coming-soon/` | Server-rendered HTML, hand-edited | Manual |
| Exact showtimes per date, auditorium, format flags, prices, seat counts, "now sold out" | Formovietickets / RTS older "schedule" JSON | Public static JSON file | Automatic, updated by the ticketing system |
| Ticket purchase deep link | Formovietickets app (`app.formovietickets.com`) | Query params `rtn`, `showId`, `placeId`, `page` | Automatic |
| Poster images | Formovietickets graphics CDN (hash files) **and** WordPress media uploads | Static image files | Both work |

Key facts:

- The site is a **WordPress site** (Beaver Builder, WP Rocket page cache, Yoast SEO) behind **Cloudflare**.
- Ticketing provider is **Formovietickets / RTS** (RTS version `18015|7.1.14206.20020`, build 2026-11-23).
  The booking app is "RTN Showtimes" (`app.formovietickets.com`, an SPA, Microsoft IIS backend).
  This is not Veezi, Fandango, Ticketmaster or MBO.
- **No API keys or tokens are needed** for the read-only data described here.
- **CORS blocks direct browser fetches.** A browser-free client fetch and a small server proxy are both
  blocked from a browser page. A **server-side proxy/worker or scheduled static snapshots** is needed.
  (Details in section 7.)

---

## 2. WordPress site: Now Playing

URL: `https://star4cinemas.com/now-playing/`
Also reachable as `https://star4cinemas.com/?p=23`.
Response: HTTP 200, `text/html`, ~546 KB (full page with theme + inline CSS), `server: cloudflare`,
`cf-cache-status: HIT`, `cache-control: public, max-age=2678400` (31 days, because of WP Rocket).
Page `modified_gmt`: `2026-12-17T13:04:47` (about 7 hours before this audit).

The showtime content is **hand-typed text inside Beaver Builder heading modules**, not a feed.
The real page HTML contains the data, but `wp-json/wp/v2/pages/23` **does not** contain the
showtime modules (it only returns a small 3 KB subset with the images and the "ADVANCE TICKETS" link).
**So you must parse the HTML page, not the WP REST `content.rendered` field.**

### 2.1 Structure of `/now-playing/` (tested 2026-12-17)

1. Module `fl-module-pp-smart-button` — link `https://18015.formovietickets.com:2235/` ("ADVANCE TICKETS CLICK HERE").
2. Module `fl-module-pp-heading` — date range:
   `Thursday 12/17 thru Monday 12/21` and note `Please refresh your page if you're not seeing correct dates.`
3. For each movie: one `fl-module-pp-image` (poster `<img>`) and one or two `fl-module-pp-heading`
   modules (desktop + mobile copies, class `fl-visible-mobile`). The second copy is a duplicate.
   Movie title is an `<a href="https://www.imdb.com/title/...">` link.
4. Footer modules.

### 2.2 Movies currently listed (2026-12-17)

| Title | Showtimes text | Rating | Runtime | IMDb |
|---|---|---|---|---|
| Avengers: Doomsday | Daily 3:00 4:15 6:00 7:15 / Fri & Sat Late Show 9:00 / Sat & Sun Early Matinees 12:00 1:15 | PG13 | 150 mins | tt21357150 |
| Dune: Part Three | Daily 3:15 6:15 / Fri & Sat Late Show 9:15 / Sat & Sun Early Matinee 12:15 | PG13 | 150 mins | tt31378509 |
| Violent Night 2 | Daily 4:15 / Fri & Sat Late Show 9:15 | R | 110 mins | tt32432428 |
| Focker In-Law | Daily 7:00 / Sat & Sun Early Matinee 1:30 | PG13 | 105 mins | tt34966140 |

Each movie block also has: Genre, Rating, Running Time, Director(s), Writers, Stars, Synopsis.
Poster `src`: `https://star4cinemas.com/wp-content/uploads/2026/11/avengers-doomsday.jpg` (and similar
under `/wp-content/uploads/YYYY/MM/`). `srcset` sizes are included in the HTML.

Showtimes are **prose text** ("Daily 3:00 4:15 6:00 7:15"), not per-day records. Date logic
("Daily", "Fri & Sat", "Sat & Sun") must be parsed by the wrapper. Prices are **not** on this page.

### 2.3 Home page

`https://star4cinemas.com/` has no movie list or showtimes. It has prices:

```
OUR LOW PRICES
Adults $8
Children $5
Sr. Citizens $6
Tuesday Bargain Price $5
Matinées $6
3-D Film Presentation +$1
```

Also "Advertise Here (845) 758-3322". Home page was last modified `2026-12-17T12:56:45Z`.
The home page links the same advance-ticket URL `https://18015.formovietickets.com:2235/`.

---

## 3. WordPress site: Coming Soon

URL: `https://star4cinemas.com/coming-soon/` (or `?p=25`).
HTTP 200, `text/html`, ~497 KB, `cf-cache-status: HIT`. Page `modified_gmt`: `2026-12-17T13:08:55`.

Again hand-edited Beaver Builder HTML. `wp-json/wp/v2/pages/25` contains only the image **without**
the text blocks, so parse the HTML page.

Structure per title: poster `<img>`, `<h2><a href="imdb">Title</a></h2>`, `<h3>December 22</h3>`,
then `<p>` with `<strong>Genre:</strong>`, `Rating:`, `Running Time:` (mins), `Director:`,
`Writer:`/`Writers:`, `Stars:`, `Synopsis:`.

### Titles currently listed (2026-12-17)

| Title | Date | Genre | Rating | Runtime | Director | Writers | Stars | Synopsis |
|---|---|---|---|---|---|---|---|---|
| The Angry Birds Movie 3 | December 22 | Animation – Family | PG | 98 mins | John Rice | Thurop Van Orman | Sam Richardson, Lily James, Jason Sudeikis | Red faces his greatest challenge yet, which is being a dad – and also saving the world. |
| Jumanji: Open World | December 24 | Comedy – Fantasy – Jungle Adventure | PG13 | 126 mins | Jake Kasdan | Jake Kasdan, Jeff Pinkner, Scott Rosenberg | Karen Gillan, Dwayne Johnson, Jack Black | The players have escaped the ever-changing jungles of Jumanji, but this time the game breaks free of its console, unleashing chaos into our world. |

Poster URLs:
`https://star4cinemas.com/wp-content/uploads/2026/11/angry-birds-3.jpg`,
`https://star4cinemas.com/wp-content/uploads/2026/12/jumanji-open-world.jpg`.
Coming Soon dates are **month + day only**, no year. IMDb links: `tt32557122`, `tt26735127`.

There are **no showtimes and no prices** for coming-soon titles. There are **no trailers**.
No cast data beyond the "Stars" line.

---

## 4. Formovietickets / RTS endpoints (the real showtime system)

The WordPress "ADVANCE TICKETS" button points to
`https://18015.formovietickets.com:2235/`, which redirects to the SPA:

```
GET https://18015.formovietickets.com/   (port 443)
HTTP/1.1 303
Location: https://app.formovietickets.com/index.html?chain=independent&rtn=18015&page=pickShow
```

Note: port **2235 was not reachable** from the test VM (`curl: Failed to connect ... port 2235`),
for both `http` and `https`. Port 443 on the same host works and returns the same redirect.
So the link on star4cinemas.com may fail for some users/networks; the port-443 URL works.

The SPA is `app.formovietickets.com` (IIS 10, `cache-control: max-age=60` on data files).
Its JS bundle: `https://app.formovietickets.com/assets/index-CSE1tfUK.js` (~951 KB).
All endpoint URLs below were read from that bundle and then called with `curl`.

RTS numbers used by this theater:

- `rtn` = **18015** (theater id)
- `chain` = **independent** (chain config id; chainId `360`, chainInfo id `Independent_Cinemas`)
- `place` / auditorium ids: **8 = AUD 1, 9 = AUD 2, 10 = AUD 3, 11 = AUD 4**
- Time zone offset: **-5 hours** (`timeZoneOffset: -5`, `timeZoneOffsetMinutes: -300`); show times are
  local wall-clock times **without** a timezone suffix (e.g. `2026-12-17T19:00:00`).

### 4.1 Schedule JSON — the main machine-readable feed

```
GET https://app.formovietickets.com/schedules/scheduleV1/L18015.json
```

- Public, no key, no cookie needed. Works with default `curl` and with a browser user agent.
- 19,569 bytes on 2026-12-17. HTTP 200, `content-type: application/json`, `last-modified: Thu, 17 Dec 2026 10:10:03 GMT`,
  `cache-control: max-age=60`, `etag: "735190c8e8edd1:0"`, `server: Microsoft-IIS/10.0`.
- **It changes** (it is not keyed by date; query strings like `?date=` are ignored — same 19,569 bytes).
- React app loads it on every launch (via `fetch`).
- 10 quick requests in a row all returned 200 (no rate limit seen).
- **CORS:** a request **with an `Origin` header gets HTTP 403** (IIS "403 - Forbidden: Access is denied.").
  A request without `Origin` gets 200. So a browser `fetch()` from another origin cannot read it.
  (A server-side fetch that sends no `Origin` works.)

Sample (start of file):

```json
{
  "nounce": "1yj01mUamsTmJQ9XHZPH1aSqFLg",
  "location": {
    "rtn": "18015",
    "name": "Star Cinemas of St Johnsbury",
    "address": "17 Eastern Ave.",
    "city": "St.. Johnsbury",
    "state": "VT",
    "postal": "05819",
    "lat": 44.41777,
    "lon": -72.01643,
    "timeZoneOffset": -5,
    "salesAfterShowtimeMinutes": 0,
    "Amenitys": [{ "text": "3D", "desc": "ThreeD", "settingIndex": 1, "bitIndex": 12 }],
    "places": [
      { "name": "AUD 3", "localPlaceID": 10 },
      { "name": "AUD 2", "localPlaceID": 9 },
      { "name": "AUD 1", "localPlaceID": 8 },
      { "name": "AUD 4", "localPlaceID": 11 }
    ],
    "Titles": [
      {
        "title": "FOCKER IN-LAW",
        "rating": "PG13",
        "lengthsecs": 6900,
        "storyCode": null,
        "startDateLocation": "2026-11-27T00:00:00",
        "sortOrder": 0,
        "synopsis": null,
        "youTubeId": null,
        "webSite": null,
        "Graphics": [0, 1, 2, 3],
        "Info": [1, 0, 0],
        "Shows": [
          { "time": "2026-12-17T19:00:00", "Id": 54039, "place": 10, "info": [7, 7, 33], "so": false }
        ]
      }
    ],
    "Graphics": [
      { "type": 4, "hash": "09324E9E...F6257F", "id": 0 },
      { "type": 3, "hash": "ADD97A00...9A8B", "id": 1 },
      { "type": 5, "hash": "22C9AB09...3D85", "id": 2 },
      { "type": 1, "hash": "F9B2CC7A...6D7C", "id": 3 }
    ]
  }
}
```

Full field meaning:

| Path | Meaning |
|---|---|
| `location` | Theater info (name, address, lat/lon, timezone offset). |
| `location.Amenitys[]` | Amenities, e.g. 3D at bit 12, `text`, `desc`. |
| `location.places[]` | Auditoriums: `name` ("AUD 1".."AUD 4"), `localPlaceID` (8..11). |
| `location.Titles[]` | Films with shows in this schedule. |
| `Titles[].title`, `rating`, `lengthsecs` | Title, MPAA rating, runtime in seconds (6900 = 115 min? note: site says 105; see risks). |
| `Titles[].startDateLocation` | "Start date at location". The RTS app uses this (plus `ReleaseUS` / `ComingSoonDate`) to decide what is **Upcoming** on its `/comingSoon` page. |
| `Titles[].synopsis`, `youTubeId`, `webSite`, `storyCode` | All `null` for this theater right now. |
| `Titles[].Info` | Bit flags; used by app to show/hide e.g. "no poster" (`info[0] & 1`, bit 0). |
| `Titles[].Graphics` | Ids into `location.Graphics`. |
| `Titles[].Shows[]` | Showtimes. |
| `Shows[].time` | Local time `YYYY-MM-DDTHH:MM:SS`, no timezone (offset -5). |
| `Shows[].Id` | Performance id — **the key for ticket deep links and showinfo**. |
| `Shows[].place` | Auditorium id (8–11), matches `places[].localPlaceID`. |
| `Shows[].info` | Integer bit-flag array (format/attribute flags; all `[7,7,33]` today). |
| `Shows[].so` | Boolean ("sold out"? all `false` at audit time; confirm by watching). |
| `location.Graphics[]` | Image list: `id`, `type`, `hash`. `type: 1` is the poster (used by app). Other types (3,4,5) are wider/banner art; their URL pattern was not found (see 4.4). |

Current data in the schedule (12/17–12/21, 4 titles, 54 shows):

- FOCKER IN-LAW — 7 shows — all AUD 3 (place 10) — e.g. 12/17 19:00, 12/19 13:30, 12/20 13:30.
- VIOLENT NIGHT 2 — 7 shows — all AUD 3 (place 10) — 16:15, and 21:15 on 12/18 and 12/19.
- AVENGERS: DOOMSDAY — 26 shows — AUD 1 (place 8) and AUD 2 (place 9).
- DUNE: PART THREE — 14 shows — AUD 4 (place 11).

This matches the text on `/now-playing/` (Daily, Fri & Sat Late Show, Sat & Sun Early Matinee),
and adds exact dates, per-show ids, auditorium and format flags. The schedule JSON is the
**best source for showtimes**. It has **no** cast, director, genre or description text.

### 4.2 Show info + prices + seats

```
GET https://18015.formovietickets.com/app/rtsappdata/showinfo.json?scheduleId=<Show.Id>&placeId=<Show.place>
```

- Public, no key. Works on **port 443** (the app's default is port 2235, which was unreachable here;
  port 443 returned 200 for the same request).
- Example: `https://18015.formovietickets.com/app/rtsappdata/showinfo.json?scheduleId=54039&placeId=10`
  → 38,121 bytes JSON. `cache-control: no-store`, `RTSVersion: RTS/7.1.14206.20020/20261123110720`.
- Invalid id: `{"type":"error","errorCode":404,"errorMessage":"This performance is no longer available"}`.
- **CORS:** a request with `Origin: https://example.com` returned 200 but **no** `Access-Control-Allow-Origin`
  header. A browser cannot read the body cross-origin.

Fields returned:

| Field | Example / meaning |
|---|---|
| `type` | `"reserved"` (seat map is available) |
| `onlineSeatsRemaining` | `85` (for show 54039) |
| `Ticket[]` | Ticket types and prices. `{ID, Name, Desc, Currency:"USD", PriceWOTax100, Tax100}`. Values are **cents**; `PriceWOTax100 + Tax100` = total. |
| `Settings` | Max online quantity (`10`), fees, processor info, currency (§), policy flags, `salesAfterShowtimeMinutes`, etc. |
| `Group[].Seats[]` | Seat map: `ID`, `row`, `seat`, `x,y,w,h`, `assetID`, `sold`, `isSeat`, etc. |
| `Settings.fees` | `Ticket Fee` `amountx100: 100` (= $1.00 per ticket, online), Transaction Fee $0. |

Price examples (audit date):

| Show | Ticket types (total, incl. tax) |
|---|---|
| 54039 Focker In-Law Thu 12/17 19:00, AUD 3 | Adult $8.00 (base 7.55 + tax 0.45), Member $6.00, Senior $6.00, Child/Senior $5.00 |
| 53940 Dune Sat 12/19 12:15, AUD 4 (matinee) | Matinee $6.00, Member $6.00, Child/Senior $5.00 |

These totals match the home page price list in section 2.3. The $1.00 "Ticket Fee" is listed in
`Settings.fees` (displayed at checkout, probably per online ticket). There are **no ticket prices in the
schedule JSON** — you must call `showinfo.json` per show (use `showinfo` to show prices, or at least
once per price tier). Price rule observed: evening = Adult $8 / Senior $6 / Child $5; matinee = $6 / $6 / $5.

Auditoriums come from `location.places` in the schedule. There is **no reserved-seat UI on the site**
today, but `showinfo` still returns a seat map of ~76–91 seats per auditorium (1 sold at audit time).

### 4.3 Chain config

```
GET https://app.formovietickets.com/appconfig/independent.json
```
Public JSON (2,364 bytes), `cache-control: max-age=600`. Lists `chainInfo.locations[]` for all
Independent Cinemas venues (18015 Star St. Johnsbury, 19691 Roosevelt Hyde Park, 48576 Bennington,
68473 New Paltz, ...), capability flags (`turnstilev2: true`, `prefillv2: true`), theme and logos.
Chain icon: `https://app.formovietickets.com/appconfig/independent/Icon-192.png`.

`https://app.formovietickets.com/appconfig/18015.json` is **404** — the config is per chain, not per rtn.

### 4.4 Poster and image URLs

Poster file pattern (read from JS, tested):

```
https://app.formovietickets.com/schedules/graphics/{HASH}_200_300_85.jpg   (large, 200x300)  → 200 image/jpeg
https://app.formovietickets.com/schedules/graphics/{HASH}_100_150_85.jpg   (small, 100x150)  → 200 image/jpeg
```

`{HASH}` is the hash of the `location.Graphics` entry with **`type: 1`** whose `id` is inside
`Titles[].Graphics`. For Focker In-Law: `F9B2CC7A96A806A97D920AD2569921218E13675588EABBE49F8A5F076A196D7C`.
Other sizes (`200_100_85`, `300_450_85`) and the non-poster graphic types hash returned 404 at the
paths tried, so treat type 1 as the poster and ignore the rest.

The same posters exist as WordPress uploads (`star4cinemas.com/wp-content/uploads/YYYY/MM/<slug>.jpg`,
e.g. `2026/11/avengers-doomsday.jpg`). WordPress media library is public through
`https://star4cinemas.com/wp-json/wp/v2/media?per_page=100` (100 per page, newest first).

### 4.5 Ticket purchase deep link

The SPA reads these query params from its `index.html` URL (from the JS bundle):

`chain` (or `id`), `rtn`, `showId`, `placeId`, `showTitle`, `page`.

`page` maps to routes (lowercased): `pickShow`→`/shows`, `pickTicket`→`/pickTicket`,
`pickSeats`→`/shows/pickSeats`, `title`→`/title`, `movies`→`/movies`, `comingSoon`→`/comingSoon`.

Deep link to a **specific showtime** (derived from the bundle's `[DeepLink]` logic; **not clicked in a
real browser during this audit** — verify once before relying on it):

```
https://app.formovietickets.com/?chain=independent&rtn=18015&showId=54039&placeId=10&page=pickTicket
```

What the app does with it: loads `scheduleV1/L18015.json`, finds the show with `Id === showId` and
`place === placeId`, checks it has not passed, loads `showinfo.json`, then opens the ticket picker
(`/pickTicket?showId=...&placeId=...`) or seat picker (`/shows/pickSeats`) with the show preselected.
If the show is past or not found, it falls back to the movie page or `/shows`.

Other useful links (older, simpler):

- Theater show list: `https://app.formovietickets.com/?chain=independent&rtn=18015`
  (or the site's own `https://18015.formovietickets.com/` which 303-redirects to the same thing).
- Movie page: `https://app.formovietickets.com/?chain=independent&rtn=18015&page=movie&showTitle=...`
  is not documented; the app's in-app route is `/title?showTitle=<encoded title>`.
- `showTitle` (in query) and `page` (any mapped value) are accepted.

There is **no per-showtime purchase URL on the WordPress site** today — only the one generic
"ADVANCE TICKETS" button. Deep links must be built by the wrapper from `Show.Id` and `Show.place`.

### 4.6 "Upcoming" in the Formovietickets app

The app has a `/comingSoon` route. Its code filters `location.Titles[]` from the **same** schedule JSON
by `ComingSoonDate || startDateLocation || ReleaseUS > now`. Today all four titles have a past start
date, so the app's "Coming Soon" list is empty. The theater's real "coming soon" list is the manually
edited WordPress `/coming-soon/` page (section 3). Use that page for coming soon.

### 4.7 Other endpoints seen in the bundle (not needed for read-only)

`POST https://18015-api2.formovietickets.com/app/api/v2/<name>` with JSON body, for example
`shows` (returns "should use POST" on GET; a POST without gzip encoding returns "you must support gzip"),
`creditCard`, `purchase`, `checkSeats`, `seatLock`, `giftConfig`, etc. These are payment/cart calls.
The chain config has `turnstilev2: true`, and the SPA calls a Cloudflare Turnstile challenge on 403.
**Do not call these.** They are not needed to show movies, showtimes or buy links, and they are
protected. `18015-api2.formovietickets.com:2235` was not reachable from here (port 2235), but the
same host on port 443 responded.

Also seen but not useful: `https://18015.formovietickets.com/app/rtsappdata/GRAPHICS.JSON` returns 204
empty; `GETMENU.JSON` (concessions), `PREFILLPICKUP_LOOKUP`, `COMINGSOON.JSON` are not movie data.
`https://18015.formovietickets.com/app/rtsappdata/*.JSON` returns an RTS Digital Signage page for
unknown names — do not scrape.

---

## 5. Full field list available to star4FEED

From **schedule JSON** (automatic, per show):

- Theater: name, address, city, state, postal, lat, lon, timezone offset.
- Auditoriums: id, name (AUD 1–4).
- Film: title, rating, `lengthsecs`, `startDateLocation`, `sortOrder`, `Info` flags, poster (from
  `Graphics` + hash URL), `synopsis` (null), `youTubeId` (null), `webSite` (null), `storyCode` (null).
- Show: local date-time, `Id`, `place` (auditorium), `info` flags, `so`.

From **showinfo.json** (automatic, per show):

- Ticket types, base price, tax, total, currency, price tier name ("Adult", "Matinee", "Senior", "Child/Senior", "Member").
- Fees (`Ticket Fee` $1.00 per ticket), max quantity, PayPal on/off, currency symbol.
- Seats available/sold and `onlineSeatsRemaining`; seat map (row, number, x/y).
- Sales policy: `salesAfterShowtimeMinutes`, `requireAccountTicketSales`, etc.

From **WordPress `/now-playing/`** (manual):

- Title, showtime text (daily/late/matinee), genre, rating, runtime (mins), directors, writers, stars,
  synopsis, IMDb link, poster URL in `wp-content/uploads`.

From **WordPress `/coming-soon/`** (manual):

- Title, month/day, genre, rating, runtime (mins), director, writer(s), stars, synopsis, IMDb link,
  poster URL.

From **home page / contact** (static): price list, phone numbers, address, group office address/email.

**Not available anywhere:** trailers (`youTubeId` is null on every title), cast beyond "Stars",
official synopsis in RTS data (null), reserved-seat links per format, showtime format names
(3D/Dolby etc. — only bit flags; the only amenity configured is 3D and no show appears to be 3D today),
per-day showtime rows in HTML, a data feed for coming soon, a 3D ticket price, per-seat prices.

---

## 6. Hosting, robots, terms, protection

| Check | Result |
|---|---|
| robots.txt | `User-Agent: *` / `Disallow:` — **everything allowed**. `https://star4cinemas.com/robots.txt` (HTTP 200). |
| Sitemap | `https://star4cinemas.com/sitemap_index.xml` → `page-sitemap.xml` (only pages). |
| Cloudflare / bot wall | star4cinemas.com is behind Cloudflare (`server: cloudflare`, `cf-ray`, `__cf_bm` cookie) but served HTTP 200 to plain `curl` with no browser. No JS challenge on pages or `wp-json`. |
| WP REST | Public: `wp-json/wp/v2/pages`, `media`, `users` all 200. `wp-json/wp/v2/pages` sends CORS `access-control-allow-origin: <request origin>` and `allow-credentials: true` (but its `content` field lacks the showtime modules). |
| Ticketing CORS | `scheduleV1` → **403** when `Origin` header is present; `showinfo.json` → 200 but **no** `Access-Control-Allow-Origin`; `18015.formovietickets.com:443` has no CORS for these. Browser fetch from another site fails. |
| Keys / tokens | None needed for schedule, showinfo, appconfig, WP pages, WP media. |
| Turnstile | Present in the booking SPA for POST payment/cart calls only (`turnstilev2: true`). Schedule/showinfo GETs did not trigger it. |
| Rate limits | None observed. 10 rapid schedule GETs all 200. Data file has `cache-control: max-age=60` and `last-modified`; be polite: at most a few requests per hour, use `ETag`/`If-Modified-Since`. |
| Terms / privacy | **No terms-of-service or privacy page found** on star4cinemas.com (`/privacy-policy/`, `/terms/`, `/terms-of-service/`, `/privacy/` all 404). No explicit API terms. Treat data as public facts, credit the theater, do not copy the whole page design, do not hammer endpoints. The theater belongs to the Independent Cinemas group (Red Hook, NY). |
| Site type | WordPress (Beaver Builder + WP Rocket + Yoast), page cache `max-age=2678400` (31 days) with `last-modified` on pages. Not a static generator, but pages are cache HITs. Updated manually by staff; `now-playing` last edited ~4 h before audit, `coming-soon` ~5 h before. |

No tracking, no paid services, no evasion was used. All tests were plain GET requests with curl
(plus one 403-causing `Origin` header test).

---

## 7. How to get the data (recommended approach)

Because browser `fetch()` cannot read either source (CORS 403 / missing ACAO) and because WordPress
pages are hand-edited HTML, the wrapper should **not** call the sources from the browser and should
not rely on a live proxy at request time if it can avoid it.

**Recommended: scheduled static snapshots** (free, no keys, no bot risk, fast, offline-friendly):

1. A scheduled job (e.g. a GitHub Actions cron workflow, or a Cloudflare Worker Cron Trigger) every
   30–60 minutes does:
   - `GET https://star4cinemas.com/now-playing/` and `/coming-soon/` (and `/` for prices) with a plain
     HTTP client; parse the Beaver Builder modules (selectors in section 2).
   - Read `Last-Modified` / `If-Modified-Since` first; pages change only when staff edit them, so skip
     parsing when unchanged.
   - `GET https://app.formovietickets.com/schedules/scheduleV1/L18015.json` (no `Origin` header!).
   - For each show (54 today) or at least one show per price tier/auditorium, `GET showinfo.json` only
     if you need prices or seats. Cache by `Show.Id`; show ids are stable. Even 54 requests per run
     is light, but hourly is enough; prices per tier can be derived with 2–3 calls.
   - Resolve posters: schedule `type: 1` hash → `schedules/graphics/{hash}_200_300_85.jpg`; download
     or hotlink (the CDN allowed plain GET; hotlinking from a browser is a normal `<img>`, not CORS,
     so it works, but snapshots are safer). WordPress posters: use `wp-content/uploads/...` URLs.
   - Merge: schedule JSON (authoritative showtimes, auditoriums, prices, ids) + WordPress pages
     (synopsis, cast, genre, coming soon, human showtime text). Join titles by normalized title
     (strip punctuation/case, e.g. "FOCKER IN-LAW" ↔ "Focker In-Law"). No shared id exists between
     the two sources.
   - Write one `public/data/feed.json` + poster files into the repo / Pages build.
2. Host the built site on a free static host: **GitHub Pages, Cloudflare Pages, Netlify or Vercel
   free tier** (all support a scheduled rebuild via Actions/Cron; no credit card needed for GitHub
   Pages / Cloudflare Pages). If a cron trigger is easier, **Cloudflare Workers free tier** (100k
   requests/day) can run the fetch and serve JSON from KV, or GitHub Actions can commit the JSON.

**Alternative: small server proxy / worker.** If the app must be live, put a tiny serverless function
(Cloudflare Worker, Vercel/Netlify function) in front of the two endpoints, with a 15–60 minute cache
in memory/KV. It fetches without an `Origin` header and returns the JSON to the browser from its own
origin. This also lets you merge and normalize server-side. It needs no key, no paid plan, no browser.

**Not recommended:** calling the endpoints directly from browser JS (fails: CORS), headless browser
scraping (heavier, slower, can trip Turnstile on the booking app, and needs a paid/bigger host),
calling the booking POST API (payment flow, Turnstile protected), or scraping every WordPress page
per visitor.

A practical pattern: static build (snapshot every 30–60 min) + a tiny worker only for on-demand
`showinfo.json` price lookups. But static snapshots alone are enough for movies, coming soon,
showtimes, auditorium, prices and buy links.

---

## 8. Risks and caveats

1. **Two sources, no shared IDs.** Schedule JSON titles are uppercase ("AVENGERS: DOOMSDAY"); WordPress
   titles are not ("Avengers: Doomsday"). Match on a normalized title. If staff add/remove a film in
   WordPress before the ticketing system, joined data will be incomplete for that window.
2. **WordPress data is hand-typed and can contain typos.** Example: `city` in the RTS schedule is
   `"St.. Johnsbury"` (double dot). Focker In-Law runtime: schedule `lengthsecs: 6900` = 115 min,
   while the site says 105 mins. Trust the site text for display, or pick one and note it.
3. **Showtime text on `/now-playing/` is prose**, not structured. "Daily", "Fri & Sat Late Show",
   "Sat & Sun Early Matinees" must be parsed or duplicated from the schedule JSON. The schedule JSON
   covers only the current booking week (12/17–12/21 at audit time) and its `last-modified` was
   10:10 UTC while the WordPress page was edited at 13:04 UTC; the schedule file is the automatic
   source and should win for exact dates/times.
4. **Schedule JSON has no prices.** Prices are only in `showinfo.json` per show. `showinfo` can change
   when sold out (the performance "is no longer available" after sales cut off, and `salesAfterShowtimeMinutes`
   is 0, so a show can vanish right at start time). Cache and handle 404/error gracefully.
5. **CORS / `Origin` header trap.** Any proxy or script must not forward a browser `Origin` header to
   `scheduleV1`, or it gets 403. A server-side fetch with no `Origin` works. `showinfo.json` returns
   200 with an `Origin` but no ACAO, so the browser still blocks it.
6. **Port 2235 is dead from this VM.** The "ADVANCE TICKETS" button and the SPA's default schedule
   port both use 2235. Use the port-443 hosts (`https://18015.formovietickets.com/`,
   `https://app.formovietickets.com/...`, `https://18015-api2.formovietickets.com/...`) and do not
   depend on `:2235`. If the theater fixes/changes its link, re-check.
7. **Deep link needs a real-browser check.** The per-showtime URL pattern in 4.5 is taken from the
   SPA's own deep-link code, but it was not clicked in a browser in this audit. Test one link and one
   past-show link before shipping. Keep the fallback generic link `https://app.formovietickets.com/?chain=independent&rtn=18015`.
8. **Booking app uses Cloudflare Turnstile** on payment/cart POST calls and has a Firebase-based
   sign-in path. Do not automate purchases, seats, or login. Only GET data and hand the user off to
   the real booking page.
9. **No terms or robots restrictions found**, but no written permission either. Be a good citizen:
   low request rate, cache aggressively, keep a visible credit/link to Star 4 Cinemas and
   Formovietickets for tickets, do not mirror their site design, and respect a request to stop.
   Posters and stills are copyrighted by studios; hotlinking/caching them for a listings wrapper is
   the usual practice but carries a small legal risk.
10. **Format data is a bit mask** (`Shows[].info`, `Amenitys[].bitIndex`). Only 3D is configured and
    no current show is flagged 3D. The home page says "3-D Film Presentation +$1", so keep the field
    but do not guess labels beyond what is set.
11. **Turnstile/prefill and the newer app** could change endpoints without notice. The `L18015.json`
    and `appconfig/independent.json` patterns are chain-wide (`L<rtn>.json`), so other Independent
    Cinemas venues (Roosevelt, Bennington, New Paltz) can reuse the same code by changing `rtn`.
12. **Site caching:** Cloudflare + WP Rocket can serve a 31-day-cached page; check `last-modified` or
    `wp-json/wp/v2/pages?fields=modified` to detect edits. If a page update is needed fast, the WP
    cache is refreshed on edit (observed), so polls see changes within minutes.

---

## 9. Raw examples used in this audit

```bash
# 1. WordPress pages (HTML is the real source)
curl -sS https://star4cinemas.com/now-playing/
curl -sS https://star4cinemas.com/coming-soon/
curl -sS 'https://star4cinemas.com/wp-json/wp/v2/pages?per_page=100&_fields=id,slug,modified,modified_gmt'
curl -sS 'https://star4cinemas.com/wp-json/wp/v2/media?per_page=100&_fields=id,slug,source_url,date'

# 2. Schedule JSON (public, NO Origin header, no key)
curl -sS https://app.formovietickets.com/schedules/scheduleV1/L18015.json

# 3. Show info / prices / seats (use port 443, not 2235)
curl -sS 'https://18015.formovietickets.com/app/rtsappdata/showinfo.json?scheduleId=54039&placeId=10'
curl -sS 'https://18015.formovietickets.com/app/rtsappdata/showinfo.json?scheduleId=53940&placeId=11'

# 4. Chain config
curl -sS https://app.formovietickets.com/appconfig/independent.json

# 5. Poster (type-1 hash from schedule)
curl -sS -o focker-poster.jpg \
  'https://app.formovietickets.com/schedules/graphics/F9B2CC7A96A806A97D920AD2569921218E13675588EABBE49F8A5F076A196D7C_200_300_85.jpg'

# 6. Old site link -> redirect to SPA (port 443 works, 2235 fails here)
curl -sSI https://18015.formovietickets.com/
# HTTP/1.1 303
# Location: https://app.formovietickets.com/index.html?chain=independent&rtn=18015&page=pickShow

# 7. CORS checks
curl -sS -o /dev/null -w '%{http_code}\n' -H 'Origin: https://example.com' \
  https://app.formovietickets.com/schedules/scheduleV1/L18015.json   # -> 403
curl -sS -D - -o /dev/null -H 'Origin: https://example.com' \
  'https://18015.formovietickets.com/app/rtsappdata/showinfo.json?scheduleId=54039&placeId=10' | grep -i access-control  # -> none
```

### Sample schedule show (verbatim)

```json
{ "time": "2026-12-17T19:00:00", "Id": 54039, "place": 10, "info": [7, 7, 33], "so": false }
```

### Sample show info ticket list (verbatim, show 54039)

```json
[
  { "ID": 1,  "Name": "Adult",        "Desc": "", "Currency": "USD", "PriceWOTax100": 755, "Tax100": 45, "LinkExtraPrice": 0, "LinkAmount": 0, "IsBonus": false, "LinkId": -1 },
  { "ID": 11, "Name": "Member",       "Desc": "", "Currency": "USD", "PriceWOTax100": 566, "Tax100": 34, "LinkExtraPrice": 0, "LinkAmount": 0, "IsBonus": false, "LinkId": -1 },
  { "ID": 3,  "Name": "Senior",       "Desc": "", "Currency": "USD", "PriceWOTax100": 566, "Tax100": 34, "LinkExtraPrice": 0, "LinkAmount": 0, "IsBonus": false, "LinkId": -1 },
  { "ID": 2,  "Name": "Child/Senior", "Desc": "", "Currency": "USD", "PriceWOTax100": 472, "Tax100": 28, "LinkExtraPrice": 0, "LinkAmount": 0, "IsBonus": false, "LinkId": -1 }
]
```

### What could not be accessed or verified

- `18015.formovietickets.com:2235` and `18015-api2.formovietickets.com:2235` — port closed from the
  test VM. Port 443 of both hosts works for GETs (the `-api2` host refuses GET with "should use POST").
- No browser was available, so the SPA deep link (`...&showId=54039&placeId=10&page=pickTicket`) was
  not clicked end-to-end; it is derived from the live JS bundle. Confirm in a browser before launch.
- `graphics` URLs for non-poster graphic types (3, 4, 5) and size `200_100_85` returned 404; only the
  type-1 poster sizes `200_300_85` and `100_150_85` were confirmed.
- Trailer IDs, real synopses in RTS, and any structured coming-soon feed do not exist in the sources
  tested. The RTS app's own "Coming Soon" list is empty today; the WordPress page is the only source.
- No terms/privacy page exists on the site, so there are no written API terms to quote.
