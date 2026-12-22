import { describe, expect, it } from "vitest";
import { isSubscriptionFilter, isSubscriptionPage } from "../lib/admin-subscriptions";

const now = "2026-12-21T12:00:00Z";
const row = {
  email: "fixture@example.invalid", stage: "waiting_method", subscription_status: "pending",
  pro_active: false, attempts: 2, initiated_at: now, subscription_updated_at: now,
  payment_status: null, payment_updated_at: null, paid_until: null,
};
const page = { as_of: now, filter: "follow_up", page: 1, page_size: 20, total: 1, rows: [row] };

describe("admin subscription response", () => {
  it("accepts pending and active rows", () => {
    expect(isSubscriptionPage(page)).toBe(true);
    expect(isSubscriptionPage({ ...page, rows: [{ ...row, stage: "active", pro_active: true, payment_status: "approved", paid_until: now }] })).toBe(true);
    expect(isSubscriptionPage({ ...page, page: 2, rows: [] })).toBe(true);
  });
  it("rejects excessive fields, invalid stages and inconsistent pages", () => {
    for (const extra of [{ checkout_url: "secret" }, { user_id: "secret" }, { card: "secret" }]) {
      expect(isSubscriptionPage({ ...page, rows: [{ ...row, ...extra }] })).toBe(false);
    }
    expect(isSubscriptionPage({ ...page, rows: [{ ...row, pro_active: true }] })).toBe(false);
    expect(isSubscriptionPage({ ...page, rows: [{ ...row, attempts: 0 }] })).toBe(false);
    expect(isSubscriptionPage({ ...page, total: 2 })).toBe(false);
    expect(isSubscriptionPage({ ...page, page: -1 })).toBe(false);
    expect(isSubscriptionPage({ ...page, rows: [{ ...row, stage: "unrecognized" }] })).toBe(false);
    expect(isSubscriptionPage({ ...page, rows: [null] })).toBe(false);
    expect(isSubscriptionPage({ ...page, rows: [{ ...row, email: null }] })).toBe(true);
  });
  it("only allows recognized filters", () => {
    expect(isSubscriptionFilter("follow_up")).toBe(true);
    expect(isSubscriptionFilter("all")).toBe(true);
    expect(isSubscriptionFilter("anything_else")).toBe(false);
  });
});

it("validates the versioned annual billing details without accepting extra data",()=>{
  const annual={...row,billing_cycle:"annual",amount_cents:14900};
  expect(isSubscriptionPage({...page,rows:[annual]},2)).toBe(true);
  expect(isSubscriptionPage({...page,rows:[{...annual,amount_cents:1490}]},2)).toBe(false);
  expect(isSubscriptionPage({...page,rows:[{...annual,provider_id:"secret"}]},2)).toBe(false);
  expect(isSubscriptionPage({...page,rows:[annual]})).toBe(false);
});
