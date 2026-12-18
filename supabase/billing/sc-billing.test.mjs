import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {ABACATE_PUBLIC_KEY, verifyWebhook, parseExternalId, checkoutExternalId, hasAccess, validProviderUrl, paidStatus, validDate} from "../functions/_shared/sc-billing.ts";

const secret = "test-secret-only-not-real-012345678901234567890";
const raw = new TextEncoder().encode('{"event":"subscription.completed"}');
const signature = createHmac("sha256", ABACATE_PUBLIC_KEY).update(raw).digest("base64");
test("webhook authenticates both secret and original body", () => {
  assert.equal(verifyWebhook(raw,secret,signature,secret),true);
  assert.equal(verifyWebhook(raw,"invalid",signature,secret),false);
  assert.equal(verifyWebhook(new TextEncoder().encode('{}'),secret,signature,secret),false);
  assert.equal(verifyWebhook(raw,secret,"",secret),false);
  assert.equal(verifyWebhook(raw,"short",signature,"short"),false);
});
test("only app-generated external references are accepted", () => {
  const id = "4ee22f09-cd39-4d5a-afde-848d3b1708f2";
  assert.equal(parseExternalId(checkoutExternalId(id)),id);
  assert.equal(parseExternalId("other:"+id),null);
  assert.equal(parseExternalId("sc:invalid"),null);
});
test("active state alone cannot grant access; next-cycle cancellation respects paid date", () => {
  const now = Date.parse("2027-01-01T00:00:00Z");
  const future = "2027-02-01T00:00:00Z";
  assert.equal(hasAccess({status:"ACTIVE",access_until:null},now),false);
  assert.equal(hasAccess({status:"ACTIVE",access_until:future},now),true);
  assert.equal(hasAccess({status:"CANCELLED",access_until:future},now),true);
  assert.equal(hasAccess({status:"PENDING",access_until:future},now),false);
  assert.equal(hasAccess({status:"ACTIVE",access_until:"2027-01-01T00:00:00Z"},now),false);
});
test("provider redirect allowlist and payment status", () => {
  assert.equal(validProviderUrl("https://app.abacatepay.com/pay/test"),"https://app.abacatepay.com/pay/test");
  assert.throws(()=>validProviderUrl("https://app.abacatepay.com.evil.test/pay/test"));
  assert.throws(()=>validProviderUrl("http://app.abacatepay.com/pay/test"));
  assert.throws(()=>validProviderUrl("https://someone@app.abacatepay.com/pay/test"));
  assert.equal(paidStatus("APPROVED"),true);
  assert.equal(paidStatus("PAID"),true);
  assert.equal(paidStatus("PENDING"),false);
  assert.throws(()=>validDate(undefined));
});
