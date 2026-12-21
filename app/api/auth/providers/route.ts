import { googleSettingsReady } from "@/lib/google-auth";

const reply = (google: boolean) => Response.json({ google }, {
  headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
});

export async function GET(request: Request) {
  if (new URL(request.url).search) return reply(false);
  // Explicit operator opt-in after OAuth configuration and account review.
  // A missing flag or failed upstream check always hides the button.
  if (process.env.SC_GOOGLE_LOGIN_ENABLED !== "true") return reply(false);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return reply(false);
  try {
    const response = await fetch(new URL("/auth/v1/settings", url), {
      headers: { apikey: key, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return reply(false);
    return reply(googleSettingsReady(await response.json()));
  } catch {
    return reply(false);
  }
}
