import { createServerDb } from "@/lib/server/supabase";
import { privateHeaders } from "@/lib/server/http";
import { validReminderToken, SECOND_BRAIN_ORIGIN } from "@/lib/reminder-message";

function html(pt: boolean, content: string, status=200) {
  return new Response(`<!doctype html><html lang="${pt ? "pt-BR" : "en"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Second Brain</title><body style="font-family:system-ui;padding:2rem;max-width:34rem;margin:auto;color:#222"><h1>Second Brain</h1>${content}<p><a href="${SECOND_BRAIN_ORIGIN}">${pt ? "Voltar ao aplicativo" : "Return to the app"}</a></p></body></html>`, {
    status, headers: { ...privateHeaders, "Content-Type": "text/html; charset=utf-8", "Referrer-Policy": "no-referrer" },
  });
}

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const pt = params.get("lang") !== "en-US";
  if (!validReminderToken(params.get("token"))) return html(pt, pt ? "<p>Link inválido.</p>" : "<p>Invalid link.</p>", 400);
  // GET does not alter preferences: security scanners and previews may open links.
  return html(pt, pt ? '<p>Deseja desativar os lembretes por e-mail?</p><form method="POST"><button type="submit">Desativar lembretes</button></form>' : '<p>Would you like to unsubscribe from email reminders?</p><form method="POST"><button type="submit">Unsubscribe</button></form>');
}

export async function POST(request: Request) {
  const params = new URL(request.url).searchParams;
  const pt = params.get("lang") !== "en-US";
  const token = params.get("token");
  if (!validReminderToken(token)) return html(pt, pt ? "<p>Link inválido.</p>" : "<p>Invalid link.</p>", 400);
  try {
    const result = await createServerDb().rpc("sc_email_stop", { p_token: token });
    if (result.error) throw new Error();
    // An already-disabled or expired token exposes no account information.
    return html(pt, pt ? "<p>Se o link ainda era válido, os lembretes foram desativados. Você também pode alterar essa opção em Perfil → Privacidade.</p>" : "<p>If the link was still valid, reminders have been disabled. You can also change this preference in Profile → Privacy.</p>");
  } catch {
    return html(pt, pt ? "<p>Não foi possível salvar sua escolha. Tente novamente ou use Perfil → Privacidade.</p>" : "<p>Could not save your choice. Try again or use Profile → Privacy.</p>", 503);
  }
}
