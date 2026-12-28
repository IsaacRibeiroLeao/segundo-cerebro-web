import { timingSafeEqual } from "node:crypto";
import { privateJson, bearerToken } from "@/lib/server/http";
import { createServerDb } from "@/lib/server/supabase";
import { reminderMessage, validReminderToken } from "@/lib/reminder-message";

export const maxDuration = 60;

// Vercel Cron uses GET. Retain POST for protected manual runs.
export const GET = POST;
export async function POST(request: Request) {
  const expected = process.env.CRON_SECRET;
  const actual = bearerToken(request);
  if (!expected || !actual || Buffer.byteLength(expected) !== Buffer.byteLength(actual) ||
      !timingSafeEqual(Buffer.from(expected), Buffer.from(actual))) return privateJson({}, 401);
  const key = process.env.SC_REMINDER_DATABASE_KEY;
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.SC_REMINDER_FROM;
  if (!key || !apiKey || !from) return privateJson({ error: "Reminder email configuration is incomplete." }, 503);
  const db = createServerDb(undefined, 5000);
  let sent = 0;
  let failed = 0;
  try {
    for (let i = 0; i < 3; i++) {
      // The existing database worker selects only explicitly opted-in,
      // confirmed addresses whose stored address hash still matches.
      const claim = await db.rpc("sc_email_worker", { p_key: key, p_action: "claim" });
      if (claim.error) return privateJson({ sent, failed, error: "Could not claim reminder." }, 503);
      if (claim.data === null) break;
      const job = claim.data as {id?: unknown; recipient?: unknown; token?: unknown; locale?: unknown};
      if (!validReminderToken(job.id) || !validReminderToken(job.token) || typeof job.recipient !== "string" ||
          !["pt-BR", "en-US"].includes(String(job.locale))) return privateJson({ sent, failed, error: "Invalid reminder job." }, 503);
      let accepted = false;
      try {
        const message = reminderMessage(job.locale === "pt-BR" ? "pt-BR" : "en-US", job.token);
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json", "Idempotency-Key": "sc-reminder/" + job.id },
          body: JSON.stringify({ from, to: [job.recipient], ...message }),
          signal: AbortSignal.timeout(7000),
        });
        accepted = response.ok;
      } catch { /* Do not retry an ambiguous provider result or log addresses/tokens. */ }
      if (accepted) sent++; else failed++;
      const result = await db.rpc("sc_email_worker", { p_key: key, p_action: accepted ? "sent" : "failed", p_job: job.id });
      if (result.error || result.data !== true) return privateJson({ sent, failed, error: "Could not record reminder outcome." }, 503);
      // Stop on provider failure to avoid exhausting quota or causing bounces.
      if (!accepted) break;
    }
    return privateJson({ sent, failed }, failed ? 502 : 200);
  } catch { return privateJson({ sent, failed, error: "Reminder service unavailable." }, 503); }
}
