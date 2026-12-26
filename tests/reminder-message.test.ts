import { describe, expect, it } from "vitest";
import { reminderMessage, validReminderToken, SECOND_BRAIN_ORIGIN } from "../lib/reminder-message";
import { invitationKey } from "../lib/email-preference";
const token = "12345678-1234-1234-1234-123456789abc";
describe("email reminders", () => {
  it("keeps invitation presentation scoped to the account", () => {
    expect(invitationKey("alice")).not.toEqual(invitationKey("bob"));
  });
  it("requires a valid unsubscribe token", () => {
    expect(validReminderToken(token)).toBe(true);
    expect(validReminderToken("bad?redirect=evil")).toBe(false);
    expect(() => reminderMessage("pt-BR", "invalid")).toThrow();
  });
  it("provides localized copy, reason and one-click unsubscribe", () => {
    for (const lang of ["pt-BR", "en-US"] as const) {
      const reminder = reminderMessage(lang, token);
      expect(reminder.text).toContain(SECOND_BRAIN_ORIGIN);
      expect(reminder.text).toContain(token);
      expect(reminder.headers["List-Unsubscribe"]).toContain("/api/reminders/unsubscribe");
      expect(reminder.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    }
    expect(reminderMessage("pt-BR", token).text).toContain("autorizou");
    expect(reminderMessage("en-US", token).text).toContain("opted in");
  });
});
