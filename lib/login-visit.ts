// A same-origin browser request with no visitor data, fields or session ID.
// Next may normalize request.url to its listener hostname; compare the actual
// host routed by Vercel (e.g. the public production domain) instead.
export function isLoginVisitRequest(request: Request): boolean {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const scheme = request.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1);
  const origin = request.headers.get("origin");
  // Browsers may omit Origin on same-origin POSTs with no-referrer. Fetch
  // Metadata cannot be set by web scripts, and the custom header also prevents
  // simple cross-origin POSTs; reject an explicitly different origin.
  const sameOrigin = origin === null || origin === "null" || origin === scheme + "://" + host;
  return request.method === "POST" &&
    (scheme === "https" || scheme === "http") &&
    sameOrigin &&
    request.headers.get("sec-fetch-site") === "same-origin" &&
    request.headers.get("x-sc-login-visit") === "1" &&
    !request.headers.has("content-type") &&
    !request.headers.has("transfer-encoding") &&
    (request.headers.get("content-length") ?? "0") === "0" &&
    !url.search;
}
