// Cloudflare Pages Function: GET /proxy?url=<https url>
// Fetches whitelisted live-data feeds for the dashboard (they block direct browser requests).
const ALLOWED = new Set([
  "api.adsb.lol", "opendata.adsb.fi", "api.airplanes.live", "opensky-network.org",
  "celestrak.org", "api.rainviewer.com", "earthquake.usgs.gov", "api.weather.gov",
  "services.swpc.noaa.gov", "firms.modaps.eosdis.nasa.gov",
  "api.windy.com", "epic.gsfc.nasa.gov", "firms2.modaps.eosdis.nasa.gov",
]);

export async function onRequestGet({ request }) {
  const params = new URL(request.url).searchParams;
  const target = params.get("url") || "";
  const windyKey = params.get("wk") || "";
  let u;
  try { u = new URL(target); } catch { return new Response("bad url", { status: 400 }); }
  if (u.protocol !== "https:" || !ALLOWED.has(u.hostname)) {
    return new Response("host not allowed", { status: 403 });
  }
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
    return new Response("upstream error: " + e.message, { status: 502 });
  }
}
