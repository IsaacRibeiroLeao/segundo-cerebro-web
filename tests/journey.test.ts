import { describe, expect, it } from "vitest";
import { journeyEvents, journeyRequest } from "../lib/journey";
import { isJourneyStats } from "../lib/admin-stats";

const url = "https://second-brain.example/api/journey-event";
const headers = { "sec-fetch-site": "same-origin", "x-sc-login-visit": "1", origin: "https://second-brain.example" };
const event = (name: string, extra = {}) => new Request(url, { method: "POST", headers: { ...headers, "x-sc-journey-event": name, ...extra } });

describe("public journey", () => {
  it("accepts only known events without personal data", () => {
    for (const name of journeyEvents) expect(journeyRequest(event(name))).toBe(name);
    expect(journeyRequest(event("unknown"))).toBeNull();
    expect(journeyRequest(event("email@example.invalid"))).toBeNull();
    expect(journeyRequest(event("signup_open", { "sec-fetch-site": "cross-site" }))).toBeNull();
    expect(journeyRequest(event("signup_open", { "content-type": "application/json" }))).toBeNull();
    expect(journeyRequest(new Request(url + "?user=x", { method: "POST", headers: { ...headers, "x-sc-journey-event": "demo_open" } }))).toBeNull();
  });
  it("validates aggregate milestones", () => {
    const data = { since: "2026-12-21", start: "2026-12-21", landing_view: 30, demo_open: 10, demo_result: 4, signup_open: 5, signup_submit: 2, registered: 3, first_note: 1 };
    expect(isJourneyStats(data)).toBe(true);
    expect(isJourneyStats({ ...data, landing_view: -1 })).toBe(false);
    expect(isJourneyStats({ ...data, start: "2026-12-20" })).toBe(false);
    expect(isJourneyStats({ ...data, first_note: null })).toBe(false);
  });
});
