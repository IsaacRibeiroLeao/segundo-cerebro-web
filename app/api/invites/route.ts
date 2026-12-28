import { connection } from "next/server";
import { authenticatedDb, ServerAuthError } from "@/lib/server/supabase";
import { privateJson } from "@/lib/server/http";
import { inviteBackend, inviteEnabled } from "@/lib/server/invites";

export async function GET(request: Request) {
  // Cache Components: do not prerender a disabled feature response.
  await connection();
  if (!inviteEnabled()) return privateJson({ enabled: false });
  try {
    const { user } = await authenticatedDb(request);
    const profile = await inviteBackend("profile", { user_id: user.id });
    return privateJson({ enabled: true, profile });
  } catch (e) {
    return privateJson({ error: "Invites unavailable" }, e instanceof ServerAuthError ? e.status : 503);
  }
}
