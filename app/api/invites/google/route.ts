import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { BodyError, privateJson, readJsonObject } from "@/lib/server/http";
import { bindAttempt, currentIntent, inviteCookie, inviteCookieOptions, isUuid, oauthCookie, sameOrigin, startAttempt } from "@/lib/server/invites";
import { googleRedirect, googleSettingsReady } from "@/lib/google-auth";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return privateJson({}, 403);
  if (!await currentIntent()) return privateJson({ handled: false });
  if (process.env.SC_GOOGLE_LOGIN_ENABLED !== "true") return privateJson({ handled: false });
  try {
    const { action, code } = await readJsonObject(request, 4096);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return privateJson({}, 503);
    const jar = await cookies();
    const options = inviteCookieOptions(request);
    const intent = await currentIntent();
    let state: { attempt: string; verifier?: string } | null = null;
    if (action === "start") {
      const settings = await fetch(new URL("/auth/v1/settings", url), { headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (!settings.ok || !googleSettingsReady(await settings.json())) return privateJson({}, 503);
      state = await startAttempt("google");
      if (!state) return privateJson({ handled: false });
    } else if (action === "finish" && typeof code === "string" && code.length <= 2048) {
      const raw = jar.get(oauthCookie)?.value;
      if (!raw) return privateJson({}, 400);
      state = JSON.parse(raw) as typeof state;
    } else return privateJson({}, 400);
    if (!state || !isUuid(state.attempt) || !intent) return privateJson({}, 400);
    const attempt = state.attempt;
    let verifier = state.verifier ?? "";
    const memory = new Map<string, string>();
    // OAuth verifier lives only in a short-lived HttpOnly cookie. The callback
    // exchanges the code here, proving the session originated in this flow.
    const db = createClient(url, key, { auth: {
      flowType: "pkce", persistSession: true, autoRefreshToken: false, detectSessionInUrl: false,
      storage: {
        getItem: (k) => k.endsWith("-code-verifier") ? verifier || null : memory.get(k) ?? null,
        setItem: (k, v) => { if (k.endsWith("-code-verifier")) verifier = v; else memory.set(k, v); },
        removeItem: (k) => { if (k.endsWith("-code-verifier")) verifier = ""; else memory.delete(k); },
      },
    }, global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(10000) }) } });
    if (action === "start") {
      const { data, error } = await db.auth.signInWithOAuth({ provider: "google", options: {
        scopes: "openid email profile", redirectTo: googleRedirect(new URL(request.url).origin),
        queryParams: { prompt: "select_account" }, skipBrowserRedirect: true,
      } });
      if (error || !data.url || !verifier) return privateJson({}, 503);
      jar.set(oauthCookie, JSON.stringify({ attempt, verifier }), { ...options, maxAge: 1800 });
      return privateJson({ handled: true, url: data.url });
    }
    if (!verifier || typeof code !== "string") return privateJson({}, 400);
    jar.set(oauthCookie, "", { ...options, maxAge: 0 });
    const { data, error } = await db.auth.exchangeCodeForSession(code);
    if (error || !data.user || !data.session) return privateJson({}, 400);
    let linked = false;
    let inviteUnavailable = false;
    try { linked = await bindAttempt(intent, attempt, data.user.id); } catch { inviteUnavailable = true; }
    if (linked) jar.set(inviteCookie, "", { ...options, maxAge: 0 });
    return privateJson({ handled: true, linked, inviteUnavailable, session: {
      access_token: data.session.access_token, refresh_token: data.session.refresh_token,
    } });
  } catch (e) {
    return privateJson({}, e instanceof BodyError ? e.status : 503);
  }
}
