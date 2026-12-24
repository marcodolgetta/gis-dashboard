# Live GIS dashboard

Live maps in your browser: flights, satellites, weather radar, alerts, earthquakes,
wildfires, aurora, plus a Live cams tab (city, nature and space feeds).

- `public/index.html`: the whole dashboard (Leaflet, plain JavaScript).
- `public/keys.html`: the "Get your own keys" page for visitors.
- `public/static-heat.json`: known industrial heat sites (built by `tools/build_static_heat.py`).
- `src/worker.js`: a Cloudflare Worker that serves the page and fetches live data feeds
  which browsers can't fetch directly (flight trackers, FIRMS, Windy) at `/proxy`.
- `wrangler.jsonc`: the Worker's settings (only `public/` is published).

## Deploy (Cloudflare Workers, free)
Workers & Pages → Create → Import a repository → pick this repository.
Leave the build settings as detected (deploy command `npx wrangler deploy`).

Every push to `main` redeploys the site.

## Keys
Each visitor can enter their own free keys in Settings (NASA FIRMS, Windy Webcams, OpenWeatherMap).
They stay in that visitor's browser; none are stored in this repository or on the server.
`keys.html` explains how to get them.

### Shared keys (optional)
The site can lend visitors its own keys, so the wildfire, webcam and OpenWeatherMap layers work
without any setup. The keys are Worker secrets and never reach a browser: the page sends the
placeholder `__SHARED__` and the Worker swaps the real key in, only for requests from the site's
own page. A visitor's own key always takes priority.

Add them in Cloudflare: Workers & Pages → gis-dashboard → Settings → Variables and Secrets →
Add → type **Secret**:

| Secret | Key |
|---|---|
| `FIRMS_KEY` | NASA FIRMS map key |
| `OWM_KEY` | OpenWeatherMap API key |
| `WINDY_KEY` | Windy Webcams API key |

Leave any of them out to not share that key. Never put keys in this repository.

Who may use them is set by `SHARED_ACCESS` in `wrangler.jsonc` (change it, commit, push):
- `"open"`: everyone (default)
- `"codes"`: only visitors who enter an access code in Settings that is listed in the
  `LEGACY_CODES` secret (comma-separated, e.g. `river-42, maple-17`)
- `"off"`: nobody; everyone uses their own keys

FIRMS allows 5000 requests per 10 minutes per key, shared by everyone using it.

### Industrial heat list
`public/static-heat.json` lists the spots NASA FIRMS marks as constant, non-fire heat
(steel mills, refineries, gas flares). The wildfire layers hide them and the "Industrial heat
sites" layer draws them, without any visitor querying FIRMS for it. Refresh it every few months:

    FIRMS_KEY=<your key> python tools/build_static_heat.py     (SAMPLES=30 for more coverage)

Then commit `public/static-heat.json`.
