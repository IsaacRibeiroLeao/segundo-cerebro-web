import { supabase } from "./supabase";

export { inviteOAuthMarker } from "./invite-oauth";
type SignupResult = { handled: boolean; linked?: boolean; inviteUnavailable?: boolean; error?: string; session?: { access_token: string; refresh_token: string } | null };

export async function inviteEmailSignup(email: string, password: string): Promise<SignupResult> {
  if (!await inviteSignupActive()) return { handled: false };
  const response = await fetch("/api/invites/signup", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }), cache: "no-store",
  });
  if (!response.ok) throw new Error("Signup unavailable");
  const result: SignupResult = await response.json();
  if (result.session) {
    const { error } = await supabase.auth.setSession(result.session);
    if (error) throw error;
  }
  return result;
}

// Only a positive server-side flag/cookie activates the special signup path.
export async function inviteSignupActive(): Promise<boolean> {
  try {
    const status=await fetch("/api/invites/signup",{cache:"no-store"});
    return status.ok && (await status.json()).active===true;
  } catch { return false; }
}
