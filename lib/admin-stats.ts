import {journeyDetailEvents} from "./journey";
export {journeyDetailEvents};
export type JourneyDetailEvent = typeof journeyDetailEvents[number];
export type JourneyDetailStats = { since:string; terms_accepted:number } & Record<JourneyDetailEvent,number>;
export type JourneyStats = {
  since: string;
  start: string;
  landing_view: number;
  demo_open: number;
  demo_result: number;
  signup_open: number;
  signup_submit: number;
  registered: number;
  first_note: number;
  detail?: JourneyDetailStats;
};
export type InviteStats = { referrals: number; qualified: number; paid: number; tokens_issued: number };
export function isInviteStats(value: unknown): value is InviteStats {
  if (!value || typeof value !== "object") return false;
  const s = value as InviteStats;
  return [s.referrals,s.qualified,s.paid,s.tokens_issued].every(n => Number.isSafeInteger(n) && n >= 0)
    && s.qualified <= s.referrals && s.paid <= s.referrals;
}
export type AdminStats = {
  invites?: InviteStats;
  as_of: string;
  today: string;
  days: number;
  total_users: number;
  new_today: number;
  new_period: number;
  legacy_users: number;
  users_with_notes: number;
  pro_active: number;
  renewing: number;
  pro_monthly?: number;
  pro_annual?: number;
  renewing_monthly?: number;
  renewing_launch?: number;
  renewing_annual?: number;
  started: number;
  pending: number;
  paused: number;
  cancelled: number;
  failed: number;
  first_approved_period: number;
  activity?: DailyActivity;
  journey?: JourneyStats;
  login_visits: {
    since: string;
    total: number;
    today: number;
    period: number;
    series: { date: string; visits: number }[];
  };
  series: { date: string; registrations: number; first_approved: number }[];
};

const totalKeys = [
  "total_users", "new_today", "new_period", "legacy_users", "users_with_notes",
  "pro_active", "renewing", "started", "pending", "paused", "cancelled", "failed",
  "first_approved_period",
] as const;
const count = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const date = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v));

export function isJourneyStats(v: unknown): v is JourneyStats {
  if (!v || typeof v !== "object") return false;
  const j = v as JourneyStats;
  return date(j.since) && date(j.start) && j.start >= j.since &&
    [j.landing_view, j.demo_open, j.demo_result, j.signup_open, j.signup_submit, j.registered, j.first_note].every(count) &&
    (j.detail===undefined || (j.detail!==null && typeof j.detail==="object" && date(j.detail.since) && j.detail.since>=j.since && count(j.detail.terms_accepted) && j.detail.terms_accepted<=j.registered && journeyDetailEvents.every(key=>count(j.detail?.[key]))));
}

export function isAdminStats(value: unknown): value is AdminStats {
  if (!value || typeof value !== "object") return false;
  const s = value as AdminStats;
  const visits = s.login_visits;
  // Older deployments may omit the breakdown; if provided, require all four
  // counts and reconcile them with the original aggregate fields.
  const split=[s.pro_monthly,s.pro_annual,s.renewing_monthly,s.renewing_annual];
  const validSplit=split.every(n=>n===undefined) ||
    (split.every(count) && (s.pro_monthly ?? 0)+(s.pro_annual ?? 0)===s.pro_active &&
    (s.renewing_monthly ?? 0)+(s.renewing_annual ?? 0)===s.renewing);
  return (s.invites===undefined || isInviteStats(s.invites)) && validSplit && (s.renewing_launch===undefined || (count(s.renewing_launch) && s.renewing_launch<=(s.renewing_monthly??0))) && typeof s.as_of === "string" && Number.isFinite(Date.parse(s.as_of)) &&
    date(s.today) && [7, 30, 90].includes(s.days) &&
    totalKeys.every(key => count(s[key])) &&
    (s.activity === undefined || isDailyActivity(s.activity, s.today)) &&
    (s.journey === undefined || isJourneyStats(s.journey)) &&
    s.pro_active <= s.total_users && s.renewing <= s.pro_active &&
    s.users_with_notes <= s.total_users && s.started <= s.total_users &&
    !!visits && date(visits.since) && count(visits.total) && count(visits.today) &&
    count(visits.period) && visits.today <= visits.period && visits.period <= visits.total &&
    Array.isArray(visits.series) && visits.series.length <= s.days &&
    visits.series.every(row => row && date(row.date) && row.date >= visits.since && count(row.visits)) &&
    visits.series.reduce((sum, row) => sum + row.visits, 0) === visits.period &&
    Array.isArray(s.series) && s.series.length === s.days &&
    s.series.every(row => row && date(row.date) && count(row.registrations) && count(row.first_approved));
}

export function rate(numerator: number, denominator: number) {
  return denominator > 0 ? Math.min(100, Math.max(0, numerator / denominator * 100)) : 0;
}

export type DailyActivity = {
  date: string;
  active: number;
  previous: number;
  notes: number;
  chapters: number;
  highlights: number;
  hours: number[];
};

export function isDailyActivity(value: unknown, today: string): value is DailyActivity {
  if (!value || typeof value !== "object") return false;
  const a = value as DailyActivity;
  if (a.date !== today || ![a.active, a.previous, a.notes, a.chapters, a.highlights].every(count)) return false;
  const total = a.notes + a.chapters + a.highlights;
  return a.active <= total && (a.active === 0) === (total === 0) &&
    Array.isArray(a.hours) && a.hours.length > 0 && a.hours.length <= 24 &&
    a.hours.every(count) && a.hours.reduce((sum, n) => sum + n, 0) === total;
}
