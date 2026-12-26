export type ReminderAction = "read" | "enable" | "disable" | "visit";
export type ReminderLocale = "pt-BR" | "en-US";
export const REMINDER_LABEL = "I want to receive occasional email reminders to return to Second Brain.";
export const REMINDER_DETAIL = "Optional. You can turn reminders off at any time in Profile → Privacy or using the unsubscribe link in an email.";

export function invitationKey(account: string) {
  return "sc_account:" + account + ":email_reminders_invitation_v1";
}
export function invitationDismissed(account: string) {
  try { return Boolean(account && localStorage.getItem(invitationKey(account))); }
  catch { return false; }
}
export function dismissInvitation(account: string) {
  try { if (account) localStorage.setItem(invitationKey(account), "1"); }
  catch { /* Dismissal is a presentation preference, never consent. */ }
}
