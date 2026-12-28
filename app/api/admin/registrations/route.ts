import { authenticatedDb, ServerAuthError } from "@/lib/server/supabase";
import { bearerToken, BodyError, privateJson as reply, readJsonObject } from "@/lib/server/http";
import { isRegistrationPage, validRegistrationQuery } from "@/lib/admin-registrations";

// Search terms may contain email addresses. Keep them out of URLs and logs.
export async function POST(request: Request) {
  if (!bearerToken(request)) return reply({ access: "denied" }, 401);
  try {
    const input = await readJsonObject(request, 2048);
    if (!validRegistrationQuery(input)) return reply({ error: "invalid_search" }, 400);
    const { db } = await authenticatedDb(request);
    const { data, error } = await db.rpc("sc_admin_registrations", {
      p_search: input.search, p_page: input.page, p_days: input.days,
    });
    if (error?.code === "42501") return reply({ access: "denied" }, 403);
    if (error || !isRegistrationPage(data)) return reply({ error: "unavailable" }, 503);
    return reply(data);
  } catch (error) {
    if (error instanceof BodyError) return reply({ error: "invalid_search" }, error.status);
    if (error instanceof ServerAuthError && error.status === 401) return reply({ access: "denied" }, 401);
    return reply({ error: "unavailable" }, 503);
  }
}
