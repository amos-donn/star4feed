# star4FEED — Design Brief

A design brief for **star4FEED**, a small web app that shows what is playing at Star Theatre of St. Johnsbury (star4cinemas.com), when it plays, and where to buy tickets.

This document covers the experience and the look only. It does not depend on endpoints, field names, or storage. The build chat maps its real data to the words used here: title, poster, synopsis, runtime, rating, genres, trailer, showtimes by day, ticket link, release date, and sale status.

---

## 1. The one job

**Answer "What can I see, and when?" in under ten seconds, then send the person to the cinema's own ticket page.**

Every screen serves that job. If an element does not help someone find a film, a time, or the ticket link, it is not in the app.

### Who it is for

- **The owner (amos-donn).** Opens it on a phone or laptop to see the current slate at a glance: which films are on, which are coming, what plays today, and whether ticket links are live. He cares that it is always right and never looks stale.
- **Students and locals.** People in and around St. Johnsbury who want to know what is on tonight or this weekend. They are on a phone, often in a hurry, sometimes on a weak connection. They do not want an account, a pop-up, or a cookie banner.

### Principles

1. **One question per screen.** Now showing answers "what is on". Coming soon answers "what is next". A movie page answers "tell me more and let me buy".
2. **Truth over polish.** Show only what the cinema's data says. No invented times, no filled-in fields, no "N/A".
3. **Quiet by default.** One accent color, one type family for reading, hairline dividers, no decoration that does not carry meaning.
4. **Fast on a bad phone.** The list is usable before images finish loading. Nothing blocks on a poster, a trailer, or a third-party script.
5. **No tracking.** No analytics, no pixels, no embedded players that set cookies, no ads.

---

## 2. Pages and flow

Three views. No more.

| Route | View | Purpose |
| --- | --- | --- |
| `/` | Now showing | Films with showtimes, today's times first. This is the home page. |
| `/coming-soon` | Coming soon | Announced films with no sale yet. |
| `/movie/:id` | Movie detail | Poster, facts, synopsis, trailer link, all showtimes by day, buy button. |

Plus one fallback: an unknown `/movie/:id` shows a short "not listed" message and a link home.

### 2.1 The frame (every page)

- **Top bar.** Wordmark on the left. Two text tabs: "Now showing" and "Coming soon". Theme toggle on the right. A single hairline under the bar.
- **Content.** One centered column, max 720px wide. Nothing lives outside it except the top bar hairline and the phone sticky buy bar.
- **Footer.** One hairline above it. Contains:
  - "Showtimes from Star Theatre of St. Johnsbury. Times can change." with a link to star4cinemas.com that opens in a new tab.
  - The cinema's phone number, only if the data provides one.
  - **Data stamp:** "Updated today at 7:42 PM" (or "Updated Dec 16, 7:42 PM" when it is not today). This is the time of the last successful data load.
- No sidebars, no breadcrumbs, no search field, no floating buttons.

### 2.2 Now showing (home)

A single vertical list of films, one row per film, separated by hairlines. Films with a showtime today come before films with none. Inside each group, keep the order the cinema gives.

**Row anatomy** (desktop and phone share the same structure):

```
┌─────────┐  Dune: Part Three                          PG-13 · 2h 30m
│ poster  │  Action · Sci-Fi
│ 2:3     │  Today   3:15 pm   6:15 pm   +1 more
│         │  Buy tickets ↗
└─────────┘
```

- **Poster** (left), 2:3, flat, 4px corners.
- **Title** in serif. This is the link to the movie detail.
- **Meta line:** rating badge and runtime, then genres in secondary text. Omit any part that is missing. Do not leave a separator hanging.
- **Times line:** a quiet label ("Today", "Tomorrow", "Sat") and up to **three upcoming times for that day**. If there are more, add a plain "+N more" text. If nothing is on today, show "No shows today" and the next day with its first time, for example "Next: tomorrow, 3:15 pm".
- **Buy tickets ↗** as a small secondary text link. It goes straight to the cinema's purchase page in a new tab. It appears only when sale is open (see section 5.6).
- **Whole row is one tap target** for the detail page. The Buy link is the only other target and must sit above the row link so taps on it never open the detail page. Use one real link for the title and a stretched hit area, not nested links.

Rules:

- **Today's times only on the list.** Other days live on the detail page. This keeps rows short and makes the list a "what can I see today" board.
- A showtime that has already started is not shown. When all of today's times for a film have passed, that film moves to the "No shows today" group and shows its next day.
- If the cinema's data has no times at all for a film in the now showing list, still list it, with "No shows listed" and no buy link. Do not hide a film the cinema says is playing.
- Target: 4–8 rows. If the list is longer, it is still one list. No pagination, no "load more".

### 2.3 Coming soon

A single vertical list, same row grid as Now showing, with these differences:

- No showtimes line. In its place, a quiet date line **only if the data gives a date**: "Opens Dec 25" or "Opens Jan 2027" when the month is known but not the day. If no date exists, show nothing in that line.
- Two-line synopsis clamp in secondary text, desktop only (hidden on phones to keep rows short).
- A "Buy tickets ↗" link only if the data says advance sale is open for that film. Otherwise the row has no action besides opening the detail.
- Footer of the list: "More films are added as the cinema announces them."

### 2.4 Movie detail

The detail is a **real page**, not an overlay. It has its own URL, so it can be shared and the browser Back button behaves as people expect. Back returns to the list at the same scroll position.

**Order of content (phone and desktop):**

1. **Back link:** "← Now showing" or "← Coming soon", depending on where the user came from. One line, secondary text, 44px tap height.
2. **Hero.**
   - Poster, 2:3.
   - Right of the poster: title (serif), meta line (rating badge, runtime, genres), then the primary **Buy tickets ↗** button when sale is open.
   - If sale is not open: a quiet line instead of the button, "Tickets not on sale yet" or "Off sale" (see 5.6).
3. **Synopsis.** Full text as the cinema gives it, no truncation. Max ~70 characters per line on desktop; the column width handles this.
4. **Trailer.** Only when the data has a trailer link. A text link with a small play icon: "Watch trailer ↗", opens in a new tab. **No embedded player** on page load. This keeps the page fast and avoids third-party cookies.
5. **Showtimes.** Present only for films in Now showing.
   - Heading: "Showtimes".
   - Groups by day, in date order, starting today. Group heading: **"Today · Thu, Dec 17"**, then "Tomorrow · Fri, Dec 18", then "Sat, Dec 19". If the data only supports a range ("Daily", "Fri & Sat"), do not invent individual days. Show the range as the group label, with the cinema's own words and the times it gives.
   - Times in a wrapped row, 12-hour clock, tabular figures: `3:15 pm`, `6:15 pm`, `9:00 pm`. A quiet tag may follow a time only when the data carries it, for example "Late" or "Matinee". No tag when the data has none.
   - A day whose times have all passed is not shown. If no upcoming times remain, show "No more shows today." and, when known, the next day.
   - After the last group: a quiet note, "Times are set by the cinema and can change."
   - If the film is on the now showing list but has no listed times at all: "No showtimes listed yet. Check back soon."
6. **Details footer.** Rating, runtime and genres are not repeated. The page footer carries the data stamp.

**Coming soon detail:** the same page, but section 5 is replaced by "Showtimes not announced yet." The hero shows the release date line under the meta line when known. The buy button follows the same rule as 2.3: only when advance sale is open.

### 2.5 Buy tickets

- The button links out to the cinema's own purchase page, in a new tab (`rel="noopener"`).
- Label: **"Buy tickets"** with a small external-link arrow icon. On the list it is a text link; on the detail page it is the one accent button.
- Under the hero button on the detail page, a quiet note: "Ticket sales are handled by the cinema." No modal, no seat picker, no basket.
- If the data gives a film-specific purchase link, use it. If it gives only one general purchase page, every Buy button points there. Never build a ticket URL yourself.

### 2.6 Flow summary

```
Now showing ──(tap row)──▶ Movie detail ──(Buy tickets)──▶ cinema purchase page (new tab)
     │                              ▲
     └──(tab: Coming soon)──▶ Coming soon ──(tap row)──┘
```

One thing to do at each step. No dead ends: every empty or error state has a link home or to the cinema.

---

## 3. Layout

The breakpoints are few. Do not add more.

| Name | Width | Gutter | Content width |
| --- | --- | --- | --- |
| Phone | < 640px, test at 320px | 16px | full width minus gutters |
| Tablet | 640–959px | 24px | 720px max |
| Desktop | ≥ 960px | 32px | 720px max, centered |

### 3.1 Top bar

- **Desktop and tablet:** one row, 64px tall, inner width 720px centered. Wordmark left, tabs next to it with 24px gap, theme toggle pushed to the right.
- **Phone:** two rows. Row one: wordmark left, theme toggle right, 48px tall. Row two: the two tabs, 40px tall, with the hairline under the row. This fits 320px without crowding.
- Tabs: 14px sans, 500 weight, secondary color. Active tab: primary color and a 2px accent underline that sits on the hairline. Inactive tabs have no underline.
- Theme toggle: a 44×44 icon button with a 20px sun or moon line icon. It flips light and dark and stores the choice. On first visit, follow the device setting.
- Wordmark: `star` in serif regular followed by `4FEED` in sans, 500 weight, one unbroken word: **star4FEED**. 18px on phone, 20px on desktop, no space, no icon, no image file.

### 3.2 Now showing and Coming soon lists

- Page title above the list: "Now showing" or "Coming soon", serif, 28px phone / 32px desktop. Under it, one secondary line that is always true:
  - Now showing: "At Star Theatre of St. Johnsbury." followed by the current date range from the data when the data gives one, for example "Thu, Dec 17 – Mon, Dec 21".
  - Coming soon: "Announced, not on sale yet." — only if no film in the list has sale open. If any has sale open, use "Announced films. Some are on sale now."
- 24px below the page header, then the first row. Start each row with 20px top and bottom padding. Hairline between rows, none above the first row and none after the last.
- Row grid, desktop/tablet: poster 96×144, 24px gap, text column fills, actions inside the text column.
- Row grid, phone: poster 72×108, 16px gap. Text column takes the rest. The times line wraps. "Buy tickets ↗" sits on its own line under the times, left-aligned, with a 44px tap height.
- At 320px the text column is 184px wide with a 72px poster. If that feels tight, drop the poster to 64×96 below 360px. Never stack the poster above the text in a row.
- Buy link on desktop is right-aligned in the text column on the same line as the times when space allows; otherwise it wraps under the times. It never floats over the poster.
- There are no boxes, cards, or shadows around rows. The hairline is the only separator.

### 3.3 Movie detail

- **Desktop/tablet hero:** poster 200×300 on the left, 32px gap, text column on the right. Title 40px serif, up to 3 lines. Meta line under it, 20px below the title. Button 24px below the meta.
- **Phone hero:** poster 120×180 on the left, 16px gap, text column on the right. Title 30px serif, wraps without a line limit. Meta line below. Button goes under the hero at full width, 16px below. At 320px the poster drops to 96×144.
- **Sections** (synopsis, trailer, showtimes) are separated by 32px top padding and a hairline. Section labels are 12px sans, 500 weight, secondary color, sentence case ("Showtimes", "Synopsis"). No letter-spaced all-caps.
- **Showtimes block:** each day group has a heading line (14px sans, 500, primary; the date part in secondary) and a wrapped row of time chips 8px below. 20px between day groups.
- **Time chips (detail only):** flat neutral fill, 36px tall, 12px horizontal padding, 3px radius, 14px sans with tabular figures. These are labels, not links. They are not accent-colored, so the only accent on the page stays the Buy button.
- **Sticky buy bar (phone only):** a bar fixed to the bottom with a hairline on top and the page background, holding one full-width "Buy tickets ↗" button and 12px of padding. It appears only after the hero button has scrolled out of view, and only when sale is open. If this is costly to build, the hero button alone is acceptable.
- **No tabs, no accordions, no image gallery.** The page scrolls in one direction.

### 3.4 How the detail opens

A normal page navigation. No sheet, no drawer, no modal, no zoom-from-poster animation. On a phone it simply fills the screen, and the browser's own Back gesture works. On desktop it replaces the list at the same 720px column, which makes the app feel like one continuous document. Keep the top bar identical on every page so the frame never jumps.

---

## 4. Visual direction

**Clean, flat, calm.** Warm paper-white in light mode, warm charcoal in dark mode, one muted brick red for action. No gradients, no glass blur, no drop shadows, no large rounded cards, no illustrations, no stock photos except film posters.

The reference mood is a well-printed cinema programme: serif titles, small sans labels, thin rules, lots of air.

### 4.1 Color

Semantic tokens. Components use tokens, never raw hex. Every text pair below meets WCAG AA for normal text; ratios are measured.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `bg` | `#FBFAF8` | `#121211` | Page background |
| `surface` | `#FFFFFF` | `#1B1A18` | Poster fallback, small fills |
| `text` | `#171614` | `#F2EFE9` | Titles, primary text |
| `text-secondary` | `#57534D` | `#B5B0A6` | Meta, synopsis, footer, inactive tabs |
| `text-tertiary` | `#6F6A61` | `#8C877E` | Timestamps, small labels, quiet notes |
| `accent` | `#A32B22` | `#E06A5E` | Active tab underline, text links, focus ring |
| `accent-solid` | `#A32B22` | `#C9483C` | Primary button fill |
| `accent-solid-hover` | `#8A231B` | `#B23E33` | Primary button hover |
| `on-accent` | `#FFFFFF` | `#FFFFFF` | Text on primary button |
| `hairline` | `#E5E1DA` | `#2C2A26` | Row dividers, header and footer rules |
| `hairline-strong` | `#C9C4BA` | `#403D37` | Badge outline, chip outline where needed |
| `fill` | `#F2EFEA` | `#23221F` | Time chips, badges, poster fallback |
| `text-disabled` | `#A8A39A` | `#6B665E` | Disabled labels only (exempt from AA) |

Measured contrast (light): text on bg 17.3:1, secondary 7.3:1, tertiary 5.1:1, accent text 6.9:1, white on accent 7.2:1, white on hover 9.0:1.
Measured contrast (dark): text on bg 16.3:1, secondary 8.7:1, tertiary 5.3:1, accent text 5.7:1, white on accent-solid 4.7:1, white on hover 5.8:1.

Rules:

- **One accent per screen.** On Now showing and Coming soon that is the active tab underline and the small Buy links. On a detail page it is the Buy button (and the trailer link's icon). Never fill a badge, chip, or header with accent.
- Hairlines are decorative lines, so low contrast is intended. Never use a hairline as the only boundary of an interactive control.
- Badges and chips use `fill` plus `text` or `text-secondary`. No colored status badges, no green/red/amber.
- Set `color-scheme: light dark` so form controls and scrollbars match. Put the theme on the root element before first paint to avoid a white flash in dark mode.
- No gradients anywhere, including button hover, skeletons, and image overlays. Posters are shown unmodified, with no scrim over them.

### 4.2 Typography

Two families, both system fonts. **No web fonts are downloaded.**

- **Display and titles (serif):** `"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Times New Roman", serif`. Weight 400 only. Tighten to -0.01em. Used for: wordmark "star" part, page titles, movie titles (list and detail).
- **Everything else (sans):** `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`. Weights 400 and 500 only. Never 700 or heavier. Used for: body, labels, buttons, badges, tabs, times, footer.

| Role | Family | Size / line-height (phone → desktop) | Weight | Color |
| --- | --- | --- | --- | --- |
| Wordmark | serif + sans | 18 → 20 | 400 / 500 | text |
| Page title | serif | 28/34 → 32/38 | 400 | text |
| Detail title | serif | 30/36 → 40/46 | 400 | text |
| List movie title | serif | 19/25 → 21/27 | 400 | text |
| Section label | sans | 12/16 | 500 | text-secondary |
| Body / synopsis | sans | 16/26 | 400 | text-secondary (synopsis), text (lead lines) |
| Meta, times, buttons | sans | 14/20 | 400 / 500 | secondary / text |
| Badges | sans | 12/16 | 500 | text |
| Footer, stamps, notes | sans | 12/18 | 400 | text-tertiary |

- Times always use `font-variant-numeric: tabular-nums`.
- No uppercase transforms except short badges where the data itself is uppercase (for example a rating code). Never letter-space body text.
- Max ~70 characters per line. The 720px column already enforces this for body text at 16px.

### 4.3 Spacing

A 4px scale only: `4, 8, 12, 16, 20, 24, 32, 48, 64`.

- Inside a row: 8px between title and meta, 8px between meta and times, 12px between times and Buy link.
- Between rows: 20px top and bottom padding, hairline between.
- Between page header and list: 24px.
- Between detail sections: 32px.
- Below the last content block and above the footer hairline: 48px.
- At 320px nothing is tighter than 12px except icon-to-label gaps (6–8px).

### 4.4 Dividers, radii, elevation

- **Dividers:** 1px solid `hairline`. They run the width of the content column, not the viewport. On rows they separate films; in the detail they separate sections. That is all.
- **Radii:** posters and images 4px. Buttons 4px. Time chips and badges 3px. Nothing else is rounded. No pills, no 12px+ corners, no circles except the icon-only toggle's tap area, which stays visually square or borderless.
- **Elevation:** none. No box-shadows anywhere, including sticky bars and focus states. The sticky buy bar uses only a top hairline.
- **Borders:** hairlines only. Controls that need an outline (secondary button, badge) use 1px `hairline-strong`.

### 4.5 Buttons and links

| Kind | Look | Use |
| --- | --- | --- |
| Primary button | Fill `accent-solid`, text `on-accent`, 14px/500 sans, 44px tall, 20px side padding, 4px radius. Hover: `accent-solid-hover` (140ms). Active: same as hover. Label + 16px external-link icon, 8px gap. | "Buy tickets ↗" on the detail page |
| Secondary button | Transparent fill, 1px `hairline-strong`, text `text`, same size as primary. Hover: `fill` background. | "Try again" in error states |
| Text link (in content) | Sans 14px/500, `text-secondary`, underline offset 3px on hover in `accent`. External links get the small arrow icon. | Row "Buy tickets ↗", "Watch trailer", footer cinema link |
| Inline link (in prose) | Inherit size, `accent` color, underline with 3px offset, hover darker/brighter. | Links inside synopsis or notes, rarely |
| Tab | 14px/500 sans; active has `text` color plus a 2px `accent` underline; inactive `text-secondary`. 44px tap height. | Top bar navigation |

- Full-width on phone for the hero Buy button and the sticky bar button. Content-width on desktop, left-aligned.
- Disabled is not used for links. If buying is not possible, the button is not rendered. Replace it with quiet text.
- Minimum tap target: 44×44px for every control, including the theme toggle and the row Buy link (the visible text can be smaller than the target).
- Focus: 2px solid `accent` outline with 2px offset, on `:focus-visible` only. Never remove it.
- Hover is a color change only. No lift, no scale, no shadow.

### 4.6 Badges and tags

- **Rating badge:** the cinema's rating text exactly as given ("PG-13", "R", "PG"). 12px/500 sans, `fill` background, 1px `hairline-strong` outline, 3px radius, 20px tall, 6px side padding. Sits first in the meta line.
- **Runtime:** plain text in the meta line, not a badge: "2h 30m" (convert minutes to `Xh Ym`; use "1h 45m", and "2h" when minutes are zero). Runtimes under an hour read "55m".
- **Genres:** plain text, secondary color, joined with " · ". Show at most three, in the cinema's order.
- **Showtime tags** ("Late", "Matinee"): optional tiny text after the time, 11px/500, `text-tertiary`, no fill. Only when the data names them. This is a quiet caption, not a colored badge.
- **Status tags** ("Off sale", "Not on sale yet"): no badge. Plain quiet text in `text-tertiary`, optionally with a 16px info icon.

### 4.7 Posters and images

- Posters are 2:3, `object-fit: cover`, `background: fill`, 4px radius. Request a source size close to the display size (72–200px wide) where the source allows it; never load a full-size poster for a list row.
- `alt` text: "Poster for {title}". Decorative duplicates get empty alt.
- Reserve the 2:3 box before the image loads so the row does not jump.
- No image filters, overlays, hover zooms, or carousels.

### 4.8 Icons

- Inline SVG, 1.5px stroke, round caps and joins, `currentColor`, 16px or 20px. No icon fonts, no filled icons, no emoji.
- The whole set: arrow-left (back), arrow-up-right (external link / buy), arrow-right (row chevron, optional in list), play (trailer), sun, moon, clock (optional for runtime), alert-circle (error), info (quiet notes). About eight icons. Anything else is not needed.
- Icons sit on the text baseline optically, 6–8px from a label. Never icon-only except the theme toggle (which needs an accessible label that includes the current state, for example "Switch to dark theme").

### 4.9 Wordmark and browser chrome

- Wordmark is typography only, no image: `star` serif 400 + `4FEED` sans 500. One color (`text`). No accent on the "4", no dot, no star glyph.
- Page titles: "Now showing · star4FEED", "Coming soon · star4FEED", "{Movie title} · star4FEED". A one-sentence meta description. A single SVG favicon: "4" in white on `accent-solid`, 32×32, no other detail. No social cards, no manifest prompt.

### 4.10 Motion

- 140ms ease-out on background-color, color, border-color, and opacity only. Nothing slides, scales, or bounces. Pages appear instantly.
- Exception: a skeleton placeholder may fade in after 150ms with opacity only. No shimmer, no pulse.
- Respect `prefers-reduced-motion: reduce` by removing all transitions.
- The sticky buy bar appears by state change only, with no slide animation, or a 140ms opacity fade.

---

## 5. States

Every state uses plain language and leaves the user with a next step. State copy is sentence case, no exclamation marks. Empty, error, and loading blocks sit in the content column at the same left edge as content, never centered in a big empty card.

### 5.1 Loading

- **First load of a list:** page title and a static skeleton of 4 rows. Each row has a `fill` poster block at 2:3 and three bars (title 60%, meta 40%, times 50%) in `fill`. No animation, no shimmer. A visually hidden "Loading showtimes" for screen readers. Fade in at 150ms so fast loads do not flash.
- **First load of a detail:** skeleton with poster block, title bar, two text bars, and a 36px button block. Same rules.
- **Refreshing with data already on screen:** keep the content. Show "Updating…" beside the data stamp in the footer. Never clear a list to show a spinner.
- **No full-page spinner, no progress bar, no logo animation.**

### 5.2 Empty

| Situation | Block |
| --- | --- |
| Now showing has no films | Serif line "Nothing is listed right now." Then body: "The cinema has not posted showtimes yet. Check coming soon, or visit star4cinemas.com." Actions: secondary button "See coming soon" (internal) and a text link "star4cinemas.com ↗". Data stamp stays in the footer. |
| Coming soon has no films | "Nothing announced yet." Body: "New films are posted here when the cinema announces them." A text link to star4cinemas.com. |
| A film has no synopsis / trailer / genres / runtime / rating | Omit that piece silently. No placeholder, no "Not available". |

### 5.3 Error

- **No data and the load failed (lists):** heading in serif, "Showtimes could not load." Body: "This is usually a short connection problem." Actions: secondary button "Try again", text link "Open star4cinemas.com ↗", and the cinema phone number as a `tel:` link when known. Keep the top bar and footer. The data stamp is not shown because there is no successful load.
- **No data and the load failed (detail):** same block, with "← Back to now showing".
- **Load failed but cached data exists:** show the cached list or detail above, with a `hairline`-bordered note at the top of the content: "Showing the last saved showtimes from Dec 16, 7:42 PM. New showtimes could not load." plus a "Try again" text link. If that saved data is from a previous day, do **not** show it as current: use the no-data error block instead.
- **Image fails to load:** swap in the missing-poster block (5.5). Never show a broken-image icon.
- **Unknown movie URL:** "That movie is not listed." Body: "It may have left the schedule." Action: text link "See what is showing →" to `/`.

### 5.4 No showtimes today / no upcoming showtimes

- **Film plays other days:** Today's group is absent. At the top of the showtimes section: "No shows today." followed by the next day and first time, for example "Next: tomorrow, 3:15 pm". Remaining day groups follow normally under a 20px gap. On the list row: "No shows today · Next: tomorrow, 3:15 pm".
- **All times have passed today:** same as above, with "No more shows today." when there is no next day, or "No more shows today. Next: Sat, 3:15 pm." when there is. No "today" group with greyed-out times.
- **Film is listed but has zero times across all days:** "No showtimes listed yet." No Buy button, because there is nothing to buy.

### 5.5 Missing poster, long titles, long words

- **Missing poster:** a 2:3 `fill` block with 4px radius. Inside: a 1.5px film-frame icon (20px, `text-tertiary`) above the film title in serif, `text-secondary`, 12px on list posters and 16px on the detail poster, centered, up to 3 lines, 8px padding, wrapped with `overflow-wrap: anywhere`. Same block when the poster URL fails. It carries `role="img"` and `aria-label="No poster for {title}"`.
- **Long titles (list):** wrap to a maximum of 2 lines with normal word wrap. No ellipsis: cutting a title can hide which film it is. If a title is cut off at 2 lines, that is acceptable only on the list row; the detail shows the full title with no line limit and no clipping. At 320px a 60-character title should wrap to 3–4 lines in the detail without pushing the poster or overflowing.
- **Long unbroken words** (a URL-like title, a long hyphenated name): `overflow-wrap: anywhere; hyphens: auto` on titles and synopsis. Nothing may cause horizontal scrolling at 320px. Test with a title like "The Extraordinarily Long-Lasting Saga of Supercalifragilistic Adventures: Part Two".
- **Long synopsis / long lists:** the synopsis is never clamped on detail. Genres wrap; show up to three. Cast and crew lists are not shown (see section 6), so they cannot overflow.
- **Long time rows:** chips wrap to as many rows as needed, 8px gap. No horizontal scroll.

### 5.6 Sale status

Sale state comes from the data, never guessed. Four cases:

| Case | Detail page | List row |
| --- | --- | --- |
| Sale open, film-level link known | Primary "Buy tickets ↗" button + "Ticket sales are handled by the cinema." | "Buy tickets ↗" text link |
| Sale open, only a general purchase page known | Same as above, pointing at the general page | Same |
| Sale not open yet (coming soon, or not announced) | Quiet line: "Tickets not on sale yet." No button. | No Buy link; date line only |
| Off sale (the cinema marks it, or the link is gone for a film that was on sale) | Quiet line: "Off sale." Keep showtimes visible so people can still plan, and add: "Call the cinema to confirm." when the phone is known. | No Buy link |

- If any single showing is marked off sale while the film is otherwise on sale, show the off-sale showing as a normal time chip and do **not** offer the film-level Buy button for that day. Other days keep the button. (Only applies if the data supports per-showing status; otherwise ignore this rule.)
- The Buy button is never rendered as a disabled grey button. Quiet text replaces it.
- If the cinema's purchase URL is missing or malformed, treat the film as "Tickets not on sale yet" rather than linking anywhere else.

### 5.7 Freshness

- The data stamp shows the time of the last successful load. It is always present on lists and detail pages, including empty states.
- Relative labels ("Today", "Tomorrow") are computed from the viewer's local clock and the date in the data, never hardcoded.
- Showtimes earlier than "now" are not rendered, per 5.4. Recompute on page focus and when the tab becomes visible again, so a page left open all evening does not keep showing passed times.
- If the newest data is older than 3 hours, or its date is not today, add a quiet note beside the stamp: "Last checked 4:10 PM." If the data is from a previous day, do not display it as today's schedule (see 5.3).

---

## 6. What to leave out, and what not to do

### Leave out (out of scope)

- Search, filters, sort controls, and genre browse.
- Accounts, sign-in, favourites, watchlists, notifications, emails.
- Seat selection, seat maps, checkout, payments, baskets, promo codes.
- Showtime counts ("only 8 seats left"), popularity, star ratings, review scores, "trending", "recommended for you".
- Cast, crew, writers, studio, or a separate IMDb link. Not needed to decide what to see. Keep the trailer link and the cinema's buy link only.
- Ticket prices, matinee pricing, bargain day promos, discount books, cafe menu, ads, advertising enquiries, mailing lists, "win free passes" forms.
- Embedded video players, maps, social feeds, share buttons, comments.
- Onboarding, tips, tooltips, toasts, modals, cookie banners, newsletter pop-ups.
- Analytics, trackers, heatmaps, third-party scripts, custom fonts, icon packs.
- Multi-cinema switching, location picker, languages, currencies, time zones.
- PWA install prompts, offline mode, push notifications.

### Do not do

- **Do not invent or infer showtimes.** No "Daily" unless the data says so. No generated times. No merged showtimes across days the data does not connect. Show the days the cinema gives, in its own terms.
- **Do not show passed times, yesterday's data, or a cached previous-day schedule as current.** See 5.7.
- **Do not show a Buy button without a real ticket link from the data.** Never construct a ticket URL.
- **Do not show "N/A", "Unknown", "0", or placeholder dashes for missing fields.** Omit the field.
- **Do not use fake numbers anywhere.** No "1,200 showtimes", no "updated 2 minutes ago" unless that is the real load time, no star ratings, no "4.8/5".
- **Do not use gradients, glass blur, shadows, glows, large rounded cards, or pill badges.**
- **Do not use emoji in headings, buttons, or badges.** Icons only from the approved set.
- **Do not use more than one accent color,** and do not use accent for decoration. If everything glows red, the Buy button stops being obvious.
- **Do not animate on scroll, fade content in per section, parallax, or count up numbers.** No skeleton shimmer.
- **Do not add hero banners, sliders, carousels, or featured-film spotlights.** Every film gets the same weight.
- **Do not truncate titles with ellipsis in the detail, and do not clip the synopsis.**
- **Do not open the ticket page in the same tab.**
- **Do not require JavaScript for the Buy links and movie links to be real links.** They must be ordinary anchors so they can be opened in a new tab, copied, and read by a screen reader.
- **Do not center long body text, and do not justify text.**
- **Do not add a second column on desktop "to use the space".** The whitespace is the design.
- **Do not use words like "Experience", "Discover", "Unleash", "Your next movie adventure".** Labels are literal: "Now showing", "Coming soon", "Showtimes", "Buy tickets", "Synopsis", "Watch trailer".

---

## 7. Accessibility

- Semantic HTML: one `h1` per page, `nav` for tabs, `main` for content, `footer` for the footer, `ul`/`li` for the lists, headings in order.
- Contrast: use only the measured pairs in 4.1. Re-check if a color changes.
- Keyboard: visible 2px `accent` focus ring on every link and button; logical tab order (top bar → back link → Buy → trailer → footer). No keyboard traps, no custom widgets.
- Tap targets: at least 44×44px.
- Times are readable by screen readers: "3:15 PM", not "3:15p" or "3:15". Day headings include the full weekday and date.
- The external-link icon has `aria-hidden="true"`; the link text says where it goes ("Buy tickets", "Watch trailer") and the accessible name adds "(opens the cinema's ticket page in a new tab)" via `aria-describedby` or a hidden span, not in the visible label.
- Skeleton blocks use `aria-hidden="true"`; the live region says "Loading showtimes".
- The theme toggle exposes its state with `aria-pressed` and a label that names the action.
- Respect `prefers-reduced-motion` and `prefers-color-scheme`.
- Zoom to 200% at 320px must not lose content or cause horizontal scroll.

---

## 8. Component list

Small set, built once, used everywhere. Props in plain terms; the build chat names them as it likes.

| Component | What it does | Notes |
| --- | --- | --- |
| `AppShell` | Top bar, content column, footer, theme, routes. | Sets theme before first paint. Renders `DataStamp` in the footer. |
| `TopBar` | Wordmark, `TabNav`, `ThemeToggle`, hairline. | Two rows below 640px, one row above. |
| `TabNav` | "Now showing" / "Coming soon" links with active underline. | Real links; active from the route. |
| `ThemeToggle` | 44px icon button. Flips light/dark, stores choice. | Starts from system setting. |
| `PageHeader` | Serif page title plus one secondary line. | Used by both lists. |
| `Footer` | Source credit, cinema link, phone (if known), `DataStamp`. | No social links. |
| `DataStamp` | "Updated today at 7:42 PM" + optional quiet freshness note. | Input: last successful load time, data date. |
| `MovieList` | Hairline-separated list of `MovieRow`. | Handles loading, empty, error slots. |
| `MovieRow` | One film in a list. Poster, title, meta, a context line (times or date), optional Buy link. | Whole row links to detail; Buy link sits above it. `variant="now"` or `"soon"`. |
| `Poster` | 2:3 image with reserved space; falls back to `PosterFallback` on missing or failed image. | Sizes: `sm` 64/72×96/108, `md` 96×144, `lg` 120×180, `xl` 200×300. |
| `PosterFallback` | `fill` block with film icon and centered serif title. | `role="img"` with a clear label. |
| `MetaLine` | `RatingBadge` + runtime + up to three genres. | Drops missing parts and their separators. |
| `RatingBadge` | Small outlined badge with the rating text. | Not colored by rating. |
| `Button` | Primary and secondary styles; renders as `<a>` or `<button>`. 44px tall. | Primary only for Buy and full-width phone actions. |
| `TextLink` | Secondary-color link with optional external arrow icon. | Used for row Buy link, trailer, footer link, notes. |
| `TimeChip` | Flat neutral label for one showtime, optional quiet tag. | Not interactive. Tabular figures. |
| `ShowtimesByDay` | Day groups with sticky-free headings and wrapped `TimeChip`s. | Input: days with times and labels. Drops passed groups. Handles "no shows today". |
| `DayGroup` | One day heading ("Today · Thu, Dec 17") plus its chips. | |
| `QuietNote` | Small tertiary text with optional info icon. | Used for "No shows today", "Tickets not on sale yet", freshness notes. |
| `DetailHero` | Poster, serif title, `MetaLine`, release line (coming soon), Buy button or quiet sale note. | |
| `Synopsis` | Label plus body paragraphs. | Omitted when empty. |
| `TrailerLink` | Text link with play icon; opens in a new tab. | Omitted when no link. |
| `StickyBuyBar` | Phone-only bottom bar with one full-width Buy button. | Shown only when sale is open and the hero button is off-screen. |
| `SkeletonList` / `SkeletonDetail` | Static `fill` blocks matching the final layout. | No animation; fade in at 150ms. |
| `EmptyState` | Serif heading, one or two body lines, optional actions. | Variants: now showing, coming soon, not listed. |
| `ErrorState` | Serif heading, body, "Try again" button, cinema link, phone. | Variants: list, detail, stale-note banner. |
| `Icon` | Inline SVG set: arrow-left, arrow-up-right, play, sun, moon, clock, alert-circle, info, film. | 1.5px stroke, 16 or 20px, `currentColor`. |

Design tokens (colors, spacing, type, radii) live in one place and are the only source of those values. No component defines its own hex value.

---

## 9. Acceptance checklist

Use this to review the build. A screen is done when all of these are true.

- [ ] At 320px and at 1280px, nothing scrolls sideways on any page or state.
- [ ] The home page answers "what can I see today" without scrolling on a 390×844 phone for up to four films (or clearly shows where to scroll).
- [ ] Every film title on a list opens the detail; the Buy link opens the cinema's purchase page in a new tab and does not open the detail.
- [ ] The active tab, every Buy button, and every link have a visible keyboard focus ring.
- [ ] Light and dark both use only tokens from 4.1. No gradients, shadows, or blur exist in the stylesheet.
- [ ] No emoji appear in headings, buttons, or badges.
- [ ] No missing field shows "N/A" or a dash; no poster shows a broken-image icon.
- [ ] A passed showtime never appears. A previous-day schedule never appears as today's.
- [ ] Turning off the network after a load shows either cached current data with a note, or the error block. Never a blank page.
- [ ] The page loads with system fonts only, and the list is readable before posters arrive.
- [ ] No analytics, no cookies beyond the theme choice, and no third-party requests except poster images and explicit outbound clicks.
- [ ] Screen reader order matches visual order; day headings announce the full date.

---

## 10. Open questions for the build chat

These depend on the data audit (handled in a separate chat). Design has a safe default for each.

1. **Day grouping.** Does the source give individual dated showtimes, or patterns like "Daily" and "Fri & Sat"? Default if patterns: show the source's own group label and times, never split it into invented days.
2. **Film-level or showing-level ticket links.** Default if only one link exists: every Buy button uses it.
3. **Per-showing sale status.** Default if absent: treat sale as film-level, open when a ticket link exists and the film is on sale.
4. **Release date precision for coming soon.** Default if only a month is known: "Opens Jan 2027". If nothing is known: show no date line.
5. **Trailer source.** Default: link out in a new tab. Embed only if the owner explicitly accepts third-party cookies, and then click-to-load only.
6. **Poster sizes and fallback chain.** Default: request the smallest usable size for list rows, fall back to the missing-poster block on any failure.
7. **Cinema phone and credit line.** Default: read them from one config value, not hardcoded in components, so a change takes one edit.
