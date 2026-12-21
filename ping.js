// GET /proxy/ping — lets the page know the helper is available
export function onRequestGet() {
  return new Response("ok", { headers: { "Content-Type": "text/plain" } });
}
