export const kinds = ["suggestion", "bug", "support", "privacy", "billing"] as const;
export const statuses = ["new", "reviewing", "resolved"] as const;
export type FeedbackKind = typeof kinds[number];
export type FeedbackStatus = typeof statuses[number];
export const kindLabel: Record<FeedbackKind, string> = {
  suggestion: "Suggestion", bug: "Report a bug", support: "Help with the app",
  privacy: "Privacy request", billing: "Billing or refund request",
};
export const statusLabel: Record<FeedbackStatus, string> = {
  new: "Received", reviewing: "In review", resolved: "Resolved",
};
export type FeedbackSummary = {
  id: string; kind: FeedbackKind; subject: string; status: FeedbackStatus;
  created_at: string; updated_at: string;
};
export type FeedbackReport = FeedbackSummary & { message: string; allow_contact: boolean; email: string | null };
export function validFeedback(subject: string, message: string): boolean {
  const s = subject.trim().length, m = message.trim().length;
  return s >= 3 && s <= 100 && m >= 10 && m <= 2000;
}
