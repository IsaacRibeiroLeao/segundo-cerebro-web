import { LAUNCH_CENTS, BILLING_PLANS, isBillingCycle, type BillingCycle } from "./billing-plans";
export const subscriptionFilters = ["follow_up", "all", "pending", "authorized", "active", "paused", "cancelled", "failed", "creating"] as const;
export type SubscriptionFilter = typeof subscriptionFilters[number];
export const subscriptionStages = ["active", "preparing", "failed", "waiting_method", "awaiting_payment", "payment_pending", "payment_problem", "expired", "paused", "cancelled", "unknown"] as const;
export type SubscriptionStage = typeof subscriptionStages[number];
export const subscriptionStatuses = ["creating", "creation_failed", "pending", "authorized", "paused", "cancelled"] as const;
export type SubscriptionStatus = typeof subscriptionStatuses[number];

export type SubscriptionDetail = {
  email: string | null;
  stage: SubscriptionStage;
  subscription_status: SubscriptionStatus;
  pro_active: boolean;
  billing_cycle?: BillingCycle;
  amount_cents?: number;
  attempts: number;
  initiated_at: string;
  subscription_updated_at: string | null;
  payment_status: string | null;
  payment_updated_at: string | null;
  paid_until: string | null;
};

export type SubscriptionPage = {
  as_of: string;
  filter: SubscriptionFilter;
  page: number;
  page_size: number;
  total: number;
  rows: SubscriptionDetail[];
};

const count = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const instant = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));
const nullableInstant = (v: unknown) => v === null || instant(v);
const optionalText = (v: unknown, max: number) => v === null || (typeof v === "string" && v.length <= max);
export function isSubscriptionFilter(v: unknown): v is SubscriptionFilter {
  return typeof v === "string" && (subscriptionFilters as readonly string[]).includes(v);
}
const pageKeys = ["as_of", "filter", "page", "page_size", "total", "rows"];
const rowKeys = ["email", "stage", "subscription_status", "pro_active", "attempts", "initiated_at", "subscription_updated_at", "payment_status", "payment_updated_at", "paid_until"];
const exactKeys = (v: unknown, keys: string[]) => !!v && typeof v === "object" && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
export function isSubscriptionPage(value: unknown,version:1|2=1): value is SubscriptionPage {
  if (!exactKeys(value, pageKeys)) return false;
  const s = value as SubscriptionPage;
  return instant(s.as_of) && isSubscriptionFilter(s.filter) &&
    count(s.page) && s.page >= 1 && s.page <= 50_000 && s.page_size === 20 &&
    count(s.total) && Array.isArray(s.rows) && s.rows.length <= s.page_size &&
    s.rows.length === Math.min(s.page_size, Math.max(0, s.total - (s.page - 1) * s.page_size)) && s.rows.every(r => exactKeys(r, version===2?[...rowKeys,"billing_cycle","amount_cents"]:rowKeys) &&
      (version===1 || (isBillingCycle(r.billing_cycle) && (r.amount_cents===BILLING_PLANS[r.billing_cycle].amountCents || (r.billing_cycle==="monthly" && r.amount_cents===LAUNCH_CENTS)))) &&
      optionalText(r.email, 320) && subscriptionStages.includes(r.stage) &&
      subscriptionStatuses.includes(r.subscription_status) && typeof r.pro_active === "boolean" &&
      (r.stage === "active") === r.pro_active && count(r.attempts) && r.attempts >= 1 &&
      instant(r.initiated_at) && nullableInstant(r.subscription_updated_at) &&
      optionalText(r.payment_status, 128) && nullableInstant(r.payment_updated_at) && nullableInstant(r.paid_until));
}
