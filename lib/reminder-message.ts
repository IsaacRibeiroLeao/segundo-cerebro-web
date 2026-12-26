import { LEGAL_LOCATION, LEGAL_OPERATOR } from "./legal";
import type { ReminderLocale } from "./email-preference";

export const SECOND_BRAIN_ORIGIN = "https://segundo-cerebro-web-psi.vercel.app";
export function validReminderToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
export function reminderMessage(locale: ReminderLocale, token: string) {
  if (!validReminderToken(token)) throw new Error("Invalid reminder token");
  const url = new URL("/api/reminders/unsubscribe", SECOND_BRAIN_ORIGIN);
  url.searchParams.set("token", token);
  url.searchParams.set("lang", locale);
  const unsubscribe = url.toString();
  const pt = locale === "pt-BR";
  const subject = pt ? "Que tal retomar seu estudo hoje?" : "Ready to return to your study?";
  const text = pt
    ? `Olá!\n\nUm pequeno momento de reflexão pode fazer diferença no seu dia. Volte ao Second Brain, registre uma nova reflexão ou revisite seus estudos no seu próprio ritmo.\n\nAcesse: ${SECOND_BRAIN_ORIGIN}\n\nVocê recebe este e-mail porque autorizou os lembretes do Second Brain. Para deixar de recebê-los: ${unsubscribe}\n\n${LEGAL_OPERATOR} · Second Brain\n${LEGAL_LOCATION}`
    : `Hello!\n\nA small moment of reflection can make a difference in your day. Return to Second Brain to write a new reflection or revisit your study at your own pace.\n\nOpen Second Brain: ${SECOND_BRAIN_ORIGIN}\n\nYou received this email because you opted in to Second Brain reminders. Unsubscribe: ${unsubscribe}\n\n${LEGAL_OPERATOR} · Second Brain\n${LEGAL_LOCATION}`;
  return { subject, text, headers: { "List-Unsubscribe": `<${unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } };
}
