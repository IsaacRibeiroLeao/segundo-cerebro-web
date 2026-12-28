import { connection, NextResponse } from "next/server";
import { currentIntent, inviteBackend, inviteCookie, inviteCookieOptions, inviteEnabled, isUuid } from "@/lib/server/invites";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  await connection();
  const { code } = await params;
  const target = new URL("/cadastro", request.url);
  const response = NextResponse.redirect(target, 303);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  if (!inviteEnabled() || !isUuid(code)) return response;
  try {
    const result = await inviteBackend<{ intent: string; code: string; expires_at: string } | null>("click", { code, intent: await currentIntent() });
    if (isUuid(result?.intent)) {
      response.cookies.set(inviteCookie, result.intent, { ...inviteCookieOptions(request), expires: new Date(result.expires_at) });
      // Public code only; lets an embedded WhatsApp browser copy the original
      // invitation to Chrome/Safari. The server cookie, not this hint, binds.
      if (isUuid(result.code)) target.searchParams.set("convite", result.code);
      response.headers.set("Location", target.href);
    }
  } catch { /* Normal signup remains available when the invite service is down. */ }
  return response;
}
