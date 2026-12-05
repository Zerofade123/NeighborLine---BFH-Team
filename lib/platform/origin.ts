// Where a request really came in. Behind a proxy (Vercel) or a local server bound to another
// name, `request.url` can carry an internal host, so the forwarded host and the Host header
// (both set by the browser or the trusted proxy, never by a cross-site page) are used instead.

function host(request: Request): string {
  return (request.headers.get("x-forwarded-host") || request.headers.get("host") || "").split(",")[0].trim().toLowerCase();
}

/** The public origin of this request, for example https://ayllo.vercel.app. */
export function requestOrigin(request: Request): string {
  const url = new URL(request.url), name = host(request);
  if (!name) return url.origin;
  const forwarded = (request.headers.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
  const protocol = forwarded === "https" || forwarded === "http" ? forwarded + ":" : url.protocol;
  try { return new URL(protocol + "//" + name).origin; } catch { return url.origin; }
}

/**
 * True when the Origin header names this app. Every mutating request must pass: a page on
 * another site cannot forge the Origin header, so it cannot act for a signed-in person.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  let sent: URL;
  try { sent = new URL(origin); } catch { return false; }
  if (sent.origin === new URL(request.url).origin) return true;
  const name = host(request);
  return !!name && sent.host.toLowerCase() === name;
}
