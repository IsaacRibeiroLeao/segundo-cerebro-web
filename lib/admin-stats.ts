export type AdminStats = {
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
  started: number;
  pending: number;
  paused: number;
  cancelled: number;
  failed: number;
  first_approved_period: number;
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

export function isAdminStats(value: unknown): value is AdminStats {
  if (!value || typeof value !== "object") return false;
  const s = value as AdminStats;
  const visits = s.login_visits;
  return typeof s.as_of === "string" && Number.isFinite(Date.parse(s.as_of)) &&
    date(s.today) && [7, 30, 90].includes(s.days) &&
    totalKeys.every(key => count(s[key])) &&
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
