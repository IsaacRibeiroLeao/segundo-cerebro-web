import { expect, it } from "vitest";
import { isAdminStats, rate, type AdminStats } from "../lib/admin-stats";

const sample: AdminStats = {
  as_of: "2026-12-18T20:00:00Z", today: "2026-12-18", days: 7,
  total_users: 2, new_today: 1, new_period: 2, legacy_users: 1, users_with_notes: 1,
  pro_active: 0, renewing: 0, started: 2, pending: 2, paused: 0, cancelled: 0, failed: 0,
  first_approved_period: 0,
  login_visits: {since:"2026-12-18",total:3,today:3,period:3,series:[{date:"2026-12-18",visits:3}]},
  series: Array.from({length: 7}, (_, i) => ({ date: "2026-12-" + (12+i), registrations: i === 6 ? 1 : 0, first_approved: 0 })),
};

it("accepts only valid bounded aggregate admin statistics", () => {
  expect(isAdminStats(sample)).toBe(true);
  expect(isAdminStats({ ...sample, total_users: -1 })).toBe(false);
  expect(isAdminStats({ ...sample, days: 91 })).toBe(false);
  expect(isAdminStats({ ...sample, series: [] })).toBe(false);
  expect(isAdminStats({ ...sample, pro_active: 3 })).toBe(false);
  expect(isAdminStats({ ...sample, renewing: 1 })).toBe(false);
  expect(isAdminStats(null)).toBe(false);
});

it("handles zero denominators and bounds percentages", () => {
  expect(rate(0, 0)).toBe(0);
  expect(rate(1, 2)).toBe(50);
  expect(rate(3, 2)).toBe(100);
  expect(rate(-1, 2)).toBe(0);
});

it("validates aggregate login visits and rejects inconsistent counts", () => {
  expect(isAdminStats({...sample, login_visits: undefined})).toBe(false);
  expect(isAdminStats({...sample, login_visits: {...sample.login_visits, today: 4}})).toBe(false);
  expect(isAdminStats({...sample, login_visits: {...sample.login_visits, period: 2}})).toBe(false);
  expect(isAdminStats({...sample, login_visits: {...sample.login_visits, series: [{date:"2026-12-17",visits:3}]}})).toBe(false);
});

it("reconciles monthly and annual subscribers with the totals",()=>{
  const yearly={...sample,total_users:2,pro_active:2,renewing:2,pro_monthly:1,pro_annual:1,renewing_monthly:1,renewing_annual:1};
  expect(isAdminStats(yearly)).toBe(true);
  expect(isAdminStats({...yearly,pro_annual:2})).toBe(false);
  expect(isAdminStats({...yearly,renewing_annual:undefined})).toBe(false);
});

it("checks daily activity against the report date and hourly totals", () => {
  const activity = { date: sample.today, active: 1, previous: 2, notes: 1, chapters: 2, highlights: 0, hours: [0, 3] };
  const valid = (patch: Partial<typeof activity>) => isAdminStats({ ...sample, activity: { ...activity, ...patch } });
  expect(valid({})).toBe(true);
  expect(valid({ active: 0, notes: 0, chapters: 0, hours: [0] })).toBe(true);
  for (const patch of [{ active: 0 }, { active: 4 }, { previous: -1 }, { date: "2026-12-17" },
    { hours: [1] }, { hours: [-1, 4] }, { hours: [...Array(24).fill(0), 3] }]) {
    expect(valid(patch)).toBe(false);
  }
});
