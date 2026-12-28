import { connection } from "next/server";
import { cookies } from "next/headers";
import { createServerDb } from "@/lib/server/supabase";
import { privateJson, readJsonObject, BodyError } from "@/lib/server/http";
import { bindAttempt, currentIntent, inviteCookie, inviteCookieOptions, sameOrigin, startAttempt } from "@/lib/server/invites";
import { senhaValida } from "@/lib/senha";

export async function GET() {
  await connection();
  return privateJson({ active: !!await currentIntent() });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return privateJson({}, 403);
  if (!await currentIntent()) return privateJson({ handled: false });
  try {
    const { email, password } = await readJsonObject(request, 8192);
    if (typeof email !== "string" || typeof password !== "string" || email.length > 320 || password.length > 1024 || !senhaValida(password))
      return privateJson({}, 400);
    const attempt = await startAttempt("email");
    if (!attempt) return privateJson({ handled: false });
    // This is the actual email signup, not a post-login claim. Supabase sends
    // its normal confirmation email. No password or session is persisted here.
    const { data, error } = await createServerDb().auth.signUp({
      email, password, options: { emailRedirectTo: new URL("/", request.url).href },
    });
    if (error) return privateJson({ handled: true, error: error.code ?? "signup_failed" });
    let linked = false;
    let inviteUnavailable = false;
    if (data.user) {
      try { linked = await bindAttempt(attempt.intent, attempt.attempt, data.user.id); }
      catch { inviteUnavailable = true; }
    }
    if (linked) (await cookies()).set(inviteCookie, "", { ...inviteCookieOptions(request), maxAge: 0 });
    return privateJson({ handled: true, linked, inviteUnavailable, session: data.session && {
      access_token: data.session.access_token, refresh_token: data.session.refresh_token,
    } });
  } catch (e) {
    return privateJson({ error: "signup_unavailable" }, e instanceof BodyError ? e.status : 503);
  }
}
