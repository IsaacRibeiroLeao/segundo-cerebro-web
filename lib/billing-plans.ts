// The only approved Pro products. Never trust amounts or durations from a client.
export const BILLING_PLANS = {
  monthly: { amountCents: 1490, months: 1, name: "Monthly" },
  annual: { amountCents: 14900, months: 12, name: "Annual" },
} as const;
export const LAUNCH_CENTS = 990;
export type BillingCycle = keyof typeof BILLING_PLANS;

export function isBillingCycle(value: unknown): value is BillingCycle {
  return value === "monthly" || value === "annual";
}

// Provider amounts may be numeric strings, but never round an invalid amount.
export function matchesAmount(value: unknown, currency: unknown, cycle: BillingCycle, launch = false) {
  if (currency !== "BRL" || (typeof value !== "number" && typeof value !== "string")) return false;
  if (typeof value === "string" && !/^\d+(\.\d{1,2})?$/.test(value)) return false;
  return Number(value) === (launch && cycle === "monthly" ? LAUNCH_CENTS : BILLING_PLANS[cycle].amountCents) / 100;
}
type ProviderTerms = { frequency: unknown; frequency_type: unknown; transaction_amount: unknown; currency_id: unknown };
export function providerCycle(terms: ProviderTerms | null | undefined): BillingCycle | null {
  if (!terms || terms.frequency_type !== "months") return null;
  return (["monthly", "annual"] as const).find(cycle =>
    Number(terms.frequency) === BILLING_PLANS[cycle].months &&
    matchesAmount(terms.transaction_amount, terms.currency_id, cycle)
  ) ?? null;
}

export function annualSavingsCents() {
  return BILLING_PLANS.monthly.amountCents * 12 - BILLING_PLANS.annual.amountCents;
}
export function monthlyRevenue(monthly: number, annual: number, launch = 0) {
  return ((monthly - launch) * BILLING_PLANS.monthly.amountCents + launch * LAUNCH_CENTS + annual * BILLING_PLANS.annual.amountCents / 12) / 100;
}

export function isRequestKey(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
