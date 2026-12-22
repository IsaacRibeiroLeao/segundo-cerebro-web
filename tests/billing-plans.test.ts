import { describe, expect, it } from "vitest";
import { annualSavingsCents, BILLING_PLANS, isBillingCycle, isRequestKey, matchesAmount, monthlyRevenue, providerCycle } from "../lib/billing-plans";

describe("approved recurring products",()=>{
  it("keeps the monthly price and gives exactly two months free annually",()=>{
    expect(BILLING_PLANS.monthly).toMatchObject({amountCents:1490,months:1});
    expect(BILLING_PLANS.annual).toMatchObject({amountCents:14900,months:12});
    expect(annualSavingsCents()).toBe(2980);
    expect(monthlyRevenue(1,1)).toBeCloseTo(14.90+149/12);
  });
  it("requires both the exact price and interval, in BRL",()=>{
    expect(providerCycle({frequency:12,frequency_type:"months",transaction_amount:"149.00",currency_id:"BRL"})).toBe("annual");
    expect(providerCycle({frequency:1,frequency_type:"months",transaction_amount:14.9,currency_id:"BRL"})).toBe("monthly");
    expect(providerCycle({frequency:12,frequency_type:"months",transaction_amount:14.9,currency_id:"BRL"})).toBeNull();
    expect(providerCycle({frequency:1,frequency_type:"months",transaction_amount:149,currency_id:"BRL"})).toBeNull();
    expect(providerCycle({frequency:12,frequency_type:"days",transaction_amount:149,currency_id:"BRL"})).toBeNull();
    expect(matchesAmount(149,"USD","annual")).toBe(false);
    expect(matchesAmount(148.999,"BRL","annual")).toBe(false);
    expect(matchesAmount("149.000","BRL","annual")).toBe(false);
    expect(isBillingCycle("yearly")).toBe(false);
  });
  it("rejects malformed idempotency keys",()=>{
    expect(isRequestKey("aaaabbbb-cccc-4ddd-8eee-123456789abc")).toBe(true);
    expect(isRequestKey("not-a-uuid")).toBe(false);
    expect(isRequestKey(null)).toBe(false);
  });
});
