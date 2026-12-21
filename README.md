# Live GIS dashboard

Live maps in your browser: flights, satellites, weather radar, alerts, earthquakes,
wildfires, aurora, plus a Live cams tab (city, nature and space feeds).

- `index.html`: the whole dashboard (Leaflet, plain JavaScript).
- `functions/proxy/`: a Cloudflare Pages Function that fetches live data feeds
  which browsers can't fetch directly (flight trackers, FIRMS, Windy).

## Deploy (Cloudflare Pages, free)
Workers & Pages → Create → Pages → Connect to Git → pick this repository.
Framework preset: **None** · Build command: *(empty)* · Build output directory: `/`

Every push to `main` redeploys the site.

## Keys
Each visitor enters their own optional keys in Settings (NASA FIRMS, Windy Webcams,
OpenWeatherMap). Keys stay in that visitor's browser; none are stored in this repository.
