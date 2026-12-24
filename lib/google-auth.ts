// A server-side readiness check and a single, fixed OAuth return route.
// Never use an arbitrary redirect target or place an OAuth secret in the app.
export const googleAuthPath = "/auth/google";
export const googleStartPath = googleAuthPath + "?start=1";
export function googleSettingsReady(settings: unknown): boolean {
  if (!settings || typeof settings !== "object") return false;
  const s = settings as { external?: { google?: unknown }; mailer_autoconfirm?: unknown; disable_signup?: unknown };
  // Auth is shared with another application. Don't advertise social sign-in
  // while email addresses are automatically considered confirmed.
  return s.external?.google === true && s.mailer_autoconfirm === false && s.disable_signup === false;
}
export function googleRedirect(origin: string) {
  return new URL(googleAuthPath, origin).href;
}
export function isGoogleAuthPage(pathname: string) {
  return pathname === googleAuthPath || pathname === googleAuthPath + "/";
}
export function isGoogleStart(href: string) {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.slice(1));
  return isGoogleAuthPage(url.pathname) && url.searchParams.get("start") === "1" &&
    !url.searchParams.has("code") && !url.searchParams.has("error") && !url.searchParams.has("error_code") &&
    !url.searchParams.has("error_description") && !hash.has("error") && !hash.has("error_code") &&
    !hash.has("error_description") && !hash.has("access_token") && !hash.has("refresh_token");
}

export async function googleAvailable(signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch("/api/auth/providers", { cache: "no-store", signal });
    if (!response.ok) return false;
    const data = await response.json();
    return data?.google === true;
  } catch { return false; }
}

// Google OAuth may reject embedded WebViews. Keep the email flow available
// and advise the visitor to use their regular browser without user-agent telemetry.
export function isEmbeddedSocialBrowser(userAgent: string) {
  return /Instagram|FBAN|FBAV|FB_IAB|TikTok|BytedanceWebview|Line\//i.test(userAgent);
}

// Keep the initiating account in this tab only, never in the redirect URL.
export const googleLinkKey = "sc_google_link";
export const googleLinkPath = googleAuthPath + "?link=1";

type GoogleUser = { id: string; identities?: { provider: string }[] };

export function hasGoogle(user: GoogleUser) {
  return user.identities?.some(identity => identity.provider === "google") === true;
}

export function googleLinkResult(account: string, user: GoogleUser | null, code?: string | null) {
  if (!user || user.id !== account) return "changed";
  if (hasGoogle(user)) return "linked";
  if (code === "identity_already_exists" || code === "email_exists") return "conflict";
  if (code === "manual_linking_disabled") return "unavailable";
  return "incomplete";
}
