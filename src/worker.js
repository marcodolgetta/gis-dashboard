// Cloudflare Worker for the GIS dashboard.
// Serves the page from ./public and answers two helper routes the page uses:
//   GET /proxy/ping       -> "ok" (tells the page the helper is available)
//   GET /proxy?url=<url>  -> fetches whitelisted live-data feeds that browsers can't fetch directly
// Keys are never stored here: /proxy/config is deliberately not provided (it only exists in serve.py).
const ALLOWED = new Set([
  "api.adsb.lol", "opendata.adsb.fi", "api.airplanes.live", "opensky-network.org",
  "celestrak.org", "api.rainviewer.com", "earthquake.usgs.gov", "api.weather.gov",
  "services.swpc.noaa.gov", "firms.modaps.eosdis.nasa.gov",
  "api.windy.com", "epic.gsfc.nasa.gov", "firms2.modaps.eosdis.nasa.gov",
]);

const text = (body, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });

async function proxy(request) {
  const params = new URL(request.url).searchParams;
  const target = params.get("url") || "";
  const windyKey = params.get("wk") || "";
  let u;
  try { u = new URL(target); } catch { return text("bad url", 400); }
  if (u.protocol !== "https:" || !ALLOWED.has(u.hostname)) return text("host not allowed", 403);
  try {
    const headers = { "User-Agent": "SharedGISDashboard/1.0 (personal, non-commercial)", "Accept": "*/*" };
    if (windyKey && u.hostname === "api.windy.com") headers["x-windy-api-key"] = windyKey; // per-viewer key, never cached
    const r = await fetch(u.toString(), {
      headers,
      // everyone viewing the page shares one cached copy for a few seconds
      cf: windyKey ? { cacheTtl: 0 } : { cacheTtl: 8, cacheEverything: true },
    });
    return new Response(r.body, {
      status: r.status,
      headers: { "Content-Type": r.headers.get("Content-Type") || "application/octet-stream", "Cache-Control": "no-store" },
    });
  } catch (e) {
    return text("upstream error: " + e.message, 502);
  }
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/proxy/ping") return text("ok");
    if (path === "/proxy" || path === "/proxy/") {
      return request.method === "GET" ? proxy(request) : text("method not allowed", 405);
    }
    if (path.startsWith("/proxy/")) return text("not found", 404);
    return env.ASSETS.fetch(request);
  },
};
