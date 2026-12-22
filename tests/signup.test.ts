import {describe,expect,it} from "vitest";
import {signupIssue,signupErrorMessage} from "../lib/signup";
import {isEmbeddedSocialBrowser} from "../lib/google-auth";
import {journeyEvents} from "../lib/journey";
import {isJourneyStats,journeyDetailEvents} from "../lib/admin-stats";

describe("registration flow",()=>{
  it("accepts valid input without requiring repeat password, without weakening password rules",()=>{
    expect(signupIssue(true,"ExAmple!2026")).toBeNull();
    expect(signupIssue(true,"short")).toBe("password");
    expect(signupIssue(false,"ExAmple!2026")).toBe("email");
  });
  it("avoids disclosing existing accounts and provides actionable rate-limit feedback",()=>{
    expect(signupErrorMessage("email_exists")).toBe(signupErrorMessage("unexpected_failure"));
    expect(signupErrorMessage("over_request_rate_limit")).toContain("wait");
  });
  it("identifies embedded social browsers locally and leaves regular browsers enabled",()=>{
    expect(isEmbeddedSocialBrowser("Mozilla/5.0 Instagram 300.1")).toBe(true);
    expect(isEmbeddedSocialBrowser("Mozilla/5.0 Chrome/120.0 Mobile Safari/537.36")).toBe(false);
  });
  it("accepts optional detailed aggregates while rejecting missing, invalid and inconsistent counts",()=>{
    const base={since:"2026-12-21",start:"2026-12-21",landing_view:38,demo_open:4,demo_result:3,signup_open:9,signup_submit:0,registered:1,first_note:1};
    const detail={since:"2026-12-22",terms_accepted:1,...Object.fromEntries(journeyDetailEvents.map(k=>[k,0]))};
    expect(journeyDetailEvents.every(k=>journeyEvents.includes(k))).toBe(true);
    expect(isJourneyStats(base)).toBe(true);
    expect(isJourneyStats({...base,detail})).toBe(true);
    expect(isJourneyStats({...base,detail:{...detail,signup_attempt:-1}})).toBe(false);
    expect(isJourneyStats({...base,detail:{...detail,terms_accepted:2}})).toBe(false);
    expect(isJourneyStats({...base,detail:{...detail,google_auth_failed:undefined}})).toBe(false);
  });
});
