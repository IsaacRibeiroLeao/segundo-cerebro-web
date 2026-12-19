// A same-origin browser request with no visitor data, fields or session ID.
// Next may normalize request.url to its listener hostname; compare the actual
// host routed by Vercel (e.g. the public production domain) instead.
export function isLoginVisitRequest(request: Request): boolean {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const scheme = request.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1);
  return request.method === "POST" &&
    (scheme === "https" || scheme === "http") &&
    request.headers.get("origin") === scheme + "://" + host &&
    request.headers.get("sec-fetch-site") === "same-origin" &&
    request.headers.get("x-sc-login-visit") === "1" &&
    !request.headers.has("content-type") &&
    !request.headers.has("transfer-encoding") &&
    (request.headers.get("content-length") ?? "0") === "0" &&
    !url.search;
}
