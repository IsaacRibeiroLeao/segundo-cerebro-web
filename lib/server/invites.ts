import "server-only";
import { cookies } from "next/headers";
import { createServerDb } from "./supabase";

export const inviteCookie = "sc_invite_intent";
export const oauthCookie = "sc_invite_oauth";
export const inviteEnabled = () => process.env.SC_INVITES_ENABLED === "true";
export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export const sameOrigin = (request: Request) => request.headers.get("origin") === new URL(request.url).origin;

export async function inviteBackend<T>(action: string, data: Record<string, unknown> = {}): Promise<T> {
  const key = process.env.SC_INVITES_SERVER_KEY;
  if (!inviteEnabled() || !key || !/^[0-9a-f]{64}$/i.test(key)) throw new Error("Invites unavailable");
  const { data: result, error } = await createServerDb().rpc("sc_invites_backend", {
    p_key: key, p_action: action, p_data: data,
  });
  if (error) throw new Error("Invites unavailable");
  return result as T;
}

export async function currentIntent() {
  if (!inviteEnabled()) return null;
  const value = (await cookies()).get(inviteCookie)?.value;
  return isUuid(value) ? value : null;
}

export async function startAttempt(method: "email" | "google") {
  const intent = await currentIntent();
  if (!intent) return null;
  const result = await inviteBackend<{ attempt: string } | null>("begin", { intent, method });
  return isUuid(result?.attempt) ? { intent, attempt: result.attempt } : null;
}

export async function bindAttempt(intent: string, attempt: string, userId: string) {
  // The ID comes from our own signup/code exchange response, never request JSON.
  const params = { intent, attempt, user_id: userId };
  try { return await inviteBackend<boolean>("bind", params); }
  catch { return await inviteBackend<boolean>("bind", params); } // an ambiguous response is safe to retry
}

export function inviteCookieOptions(request: Request) {
  return { httpOnly: true, secure: new URL(request.url).protocol === "https:", sameSite: "lax" as const, path: "/" };
}
