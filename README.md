# Live GIS dashboard

Live maps in your browser: flights, satellites, weather radar, alerts, earthquakes,
wildfires, aurora, plus a Live cams tab (city, nature and space feeds).

- `public/index.html`: the whole dashboard (Leaflet, plain JavaScript).
- `src/worker.js`: a Cloudflare Worker that serves the page and fetches live data feeds
  which browsers can't fetch directly (flight trackers, FIRMS, Windy) at `/proxy`.
- `wrangler.jsonc`: the Worker's settings (only `public/` is published).

## Deploy (Cloudflare Workers, free)
Workers & Pages → Create → Import a repository → pick this repository.
Leave the build settings as detected (deploy command `npx wrangler deploy`).

Every push to `main` redeploys the site.

## Keys
Each visitor enters their own optional keys in Settings (NASA FIRMS, Windy Webcams,
OpenWeatherMap). Keys stay in that visitor's browser; none are stored in this repository.
