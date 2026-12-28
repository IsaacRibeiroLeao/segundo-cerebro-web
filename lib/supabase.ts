import { createClient } from "@supabase/supabase-js";
import { inviteOAuthCallback } from "./invite-oauth";
import { isGoogleAuthPage } from "./google-auth";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

if ((!url || !key) && process.env.NODE_ENV !== "production") {
  // Sem isso o cliente apontaria para um endereço falso e o erro seria só "Failed to fetch".
  throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.");
}

// Only the isolated Google flow uses PKCE. Email/password and recovery links
// retain their current behavior on the rest of the site. Both routes share
// the same SDK session storage; the Google redirect makes a full navigation.
const googleFlow = typeof window !== "undefined" && isGoogleAuthPage(window.location.pathname);
export const supabase = createClient(url || "http://localhost", key || "missing-key", {
  auth: { flowType: googleFlow ? "pkce" : "implicit", ...(googleFlow && inviteOAuthCallback() ? { detectSessionInUrl: false } : {}) },
});
