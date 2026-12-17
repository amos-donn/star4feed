# star4FEED

A clean, flat wrapper for Star Theatre of St. Johnsbury (star4cinemas.com): what is playing now, what is coming soon, showtimes by day, and links to buy tickets on the cinema's own Formovietickets page.

- Live site: https://amos-donn.github.io/star4feed/
- Data audit: [docs/DATA-AUDIT.md](docs/DATA-AUDIT.md)
- Design brief: [docs/DESIGN-BRIEF.md](docs/DESIGN-BRIEF.md)

No accounts, no API keys, no tracking. The page loads system fonts only and makes no third-party requests except poster images served from this repo.

## How it works

- `scripts/build-feed.mjs` fetches the cinema's public sources: WordPress `/now-playing/` and `/coming-soon/` pages, the Formovietickets schedule JSON, and `showinfo.json` for each upcoming show. It merges them, drops shows that have already started, caches posters in `public/posters/`, and writes one static file: `public/data/feed.json`.
- `public/` is a static site (no build step). `app.js` reads `data/feed.json` and renders Now showing, Coming soon, and movie detail pages. It also hides showtimes that pass while a page is open.
- `.github/workflows/deploy.yml` runs every 30 minutes (and on pushes to `main`). It rebuilds the snapshot, commits it, and deploys `public/` to GitHub Pages. It also runs on manual dispatch.

## Local development

```sh
node scripts/build-feed.mjs   # writes public/data/feed.json and public/posters/
node scripts/serve.mjs        # http://localhost:3001 with SPA fallback
```

Requires Node 20 or newer. No dependencies.

## Notes

- Showtimes are local wall-clock times at the cinema (America/New_York). The snapshot drops passed shows and the frontend filters again on load, focus and visibility change.
- Ticket deep links use `https://app.formovietickets.com/?chain=independent&rtn=18015&showId=...&placeId=...&page=pickTicket`, which opens the cinema's own purchase page for that exact showtime. Ticket sales stay on the cinema's site.
- GitHub pauses scheduled workflows after 60 days without repository activity. Push a commit or run the workflow manually to resume.
