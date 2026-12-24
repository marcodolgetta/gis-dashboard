// Cloudflare Worker for the GIS dashboard.
// Serves the page from ./public and answers the helper routes the page uses:
//   GET /proxy/ping       -> "ok" (tells the page the helper is available)
//   GET /proxy/shared     -> which shared keys this visitor may use, e.g. {"firms":true,"owm":false,...} (never the keys)
//   GET /proxy?url=<url>  -> fetches whitelisted live-data feeds that browsers can't fetch directly
//   GET /shared/owm/<layer>/<z>/<x>/<y>.png  -> OpenWeatherMap map image, using the site's key
//   GET /shared/firms-wms?<WMS params>        -> NASA FIRMS fire map image, using the site's key
//
// Shared keys are Worker secrets (FIRMS_KEY, OWM_KEY, WINDY_KEY), set in the Cloudflare dashboard, never in this
// repository. The page sends the placeholder "__SHARED__" where a key would go and the real key is swapped in
// here, so it never reaches a browser. SHARED_ACCESS (wrangler.jsonc) decides who may use them:
//   "open"  - anyone using the site (default)
//   "codes" - only visitors whose Settings hold an access code listed in the LEGACY_CODES secret (comma-separated)
//   "off"   - nobody; everyone needs their own keys
// Keys are never stored for visitors: /proxy/config deliberately doesn't exist here (it only exists in serve.py).
const ALLOWED = new Set([
  "api.adsb.lol", "opendata.adsb.fi", "api.airplanes.live", "opensky-network.org",
  "celestrak.org", "api.rainviewer.com", "earthquake.usgs.gov", "api.weather.gov",
  "services.swpc.noaa.gov", "firms.modaps.eosdis.nasa.gov",
  "api.windy.com", "epic.gsfc.nasa.gov", "firms2.modaps.eosdis.nasa.gov",
]);
const FIRMS_HOSTS = new Set(["firms.modaps.eosdis.nasa.gov", "firms2.modaps.eosdis.nasa.gov"]);
const OWM_LAYERS = new Set(["clouds_new", "precipitation_new", "wind_new", "temp_new"]);
const SHARED = "__SHARED__";

const text = (body, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });

/* Only the site's own page may spend the shared keys (stops other sites embedding our map images).
   Browsers send Sec-Fetch-Site; older ones fall back to Referer/Origin. Scripts can fake these, which is
   why SHARED_ACCESS can be narrowed to "codes" or "off" if the keys get used up. */
function fromOwnPage(request) {
  const site = request.headers.get("Sec-Fetch-Site");
  if (site) return site === "same-origin";
  const from = request.headers.get("Origin") || request.headers.get("Referer");
  try { return !!from && new URL(from).host === new URL(request.url).host; } catch { return false; }
}
function cookie(request, name) {
  const m = (request.headers.get("Cookie") || "").match(new RegExp("(?:^|;\\s*)" + name + "=([^;]*)"));
  try { return m ? decodeURIComponent(m[1]) : ""; } catch { return ""; }
}
function mayShare(request, env) {
  const mode = (env.SHARED_ACCESS || "open").toLowerCase();
  if (mode === "off" || !fromOwnPage(request)) return false;
  if (mode === "codes") {
    const codes = (env.LEGACY_CODES || "").split(",").map(s => s.trim()).filter(Boolean);
    return codes.includes(cookie(request, "gd_access"));
  }
  return true;
}
const sharedKey = (request, env, name) => (mayShare(request, env) && env[name]) || "";

async function proxy(request, env) {
  const params = new URL(request.url).searchParams;
  let target = params.get("url") || "";
  let windyKey = params.get("wk") || "";
  let u;
  try { u = new URL(target); } catch { return text("bad url", 400); }
  if (u.protocol !== "https:" || !ALLOWED.has(u.hostname)) return text("host not allowed", 403);
  if (target.includes(SHARED)) {
    const k = FIRMS_HOSTS.has(u.hostname) ? sharedKey(request, env, "FIRMS_KEY") : "";
    if (!k) return text("shared key not available: add your own key in Settings", 403);
    target = target.split(SHARED).join(k);
  }
  if (windyKey === SHARED) {
    windyKey = sharedKey(request, env, "WINDY_KEY");
    if (!windyKey) return text("shared key not available: add your own key in Settings", 403);
  }
  try {
    const headers = { "User-Agent": "SharedGISDashboard/1.0 (personal, non-commercial)", "Accept": "*/*" };
    if (windyKey && u.hostname === "api.windy.com") headers["x-windy-api-key"] = windyKey; // per-viewer key, never cached
    const r = await fetch(target, {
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

/* map images fetched with a shared key; cached at Cloudflare and in the browser so each image costs the key once */
async function image(url, seconds) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "SharedGISDashboard/1.0" }, cf: { cacheTtl: seconds, cacheEverything: true } });
    if (!r.ok) return text("upstream HTTP " + r.status, r.status);
    return new Response(r.body, {
      headers: { "Content-Type": r.headers.get("Content-Type") || "image/png", "Cache-Control": `public, max-age=${seconds}` },
    });
  } catch (e) {
    return text("upstream error: " + e.message, 502);
  }
}
function owmTile(path, request, env) {
  const m = path.match(/^\/shared\/owm\/([a-z_]+)\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.png$/);
  if (!m || !OWM_LAYERS.has(m[1])) return text("not found", 404);
  const k = sharedKey(request, env, "OWM_KEY");
  if (!k) return text("shared key not available", 403);
  return image(`https://tile.openweathermap.org/map/${m[1]}/${m[2]}/${m[3]}/${m[4]}.png?appid=${encodeURIComponent(k)}`, 600);
}
function firmsWms(request, env) {
  const q = new URL(request.url).searchParams;
  q.delete("_t"); // the page's refresh counter; leaving it out lets Cloudflare cache one copy for everyone
  if (!/^fires_(viirs|modis)_[a-z0-9_]+$/i.test(q.get("layers") || "")) return text("bad layer", 400);
  const k = sharedKey(request, env, "FIRMS_KEY");
  if (!k) return text("shared key not available", 403);
  return image(`https://firms.modaps.eosdis.nasa.gov/mapserver/wms/fires/${encodeURIComponent(k)}/?${q}`, 900);
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const get = request.method === "GET";
    if (path === "/proxy/ping") return text("ok");
    if (path === "/proxy/shared") {
      const ok = n => !!sharedKey(request, env, n);
      return new Response(JSON.stringify({ firms: ok("FIRMS_KEY"), owm: ok("OWM_KEY"), windy: ok("WINDY_KEY") }),
        { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    }
    if (path === "/proxy" || path === "/proxy/") return get ? proxy(request, env) : text("method not allowed", 405);
    if (path.startsWith("/shared/owm/")) return get ? owmTile(path, request, env) : text("method not allowed", 405);
    if (path === "/shared/firms-wms") return get ? firmsWms(request, env) : text("method not allowed", 405);
    if (path.startsWith("/proxy/") || path.startsWith("/shared/")) return text("not found", 404);
    return env.ASSETS.fetch(request);
  },
};
