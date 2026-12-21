import { createClient } from "@supabase/supabase-js";
import { journeyRequest } from "@/lib/journey";

const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
export async function POST(request: Request) {
  const event = journeyRequest(request);
  if (!event) return reply(403);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = process.env.SC_LOGIN_METRIC_KEY;
  if (!url || !anon || !key) return reply(503);
  try {
    const db = createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(5000) }) },
    });
    const { error } = await db.rpc("sc_record_journey_event", { p_key: key, p_event: event });
    return reply(error ? 503 : 204);
  } catch { return reply(503); }
}
