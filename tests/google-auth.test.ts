import { describe, expect, it } from "vitest";
import { googleLinkPath, googleLinkResult, googleSettingsReady, googleRedirect, isGoogleStart, googleAuthPath } from "../lib/google-auth";

describe("google login readiness", () => {
  it("fails closed until enabled, verified emails required and registrations allowed", () => {
    const settings = { external: { google: true }, mailer_autoconfirm: false, disable_signup: false };
    expect(googleSettingsReady(settings)).toBe(true);
    expect(googleSettingsReady({ ...settings, mailer_autoconfirm: true })).toBe(false);
    expect(googleSettingsReady({ ...settings, disable_signup: true })).toBe(false);
    expect(googleSettingsReady({ ...settings, external: { google: false } })).toBe(false);
    expect(googleSettingsReady({ external: { google: true } })).toBe(false);
    expect(googleSettingsReady(null)).toBe(false);
  });
  it("uses only the fixed callback and never restarts a returned code/error", () => {
    const base = "https://second-brain.example";
    expect(googleRedirect(base)).toBe(base + googleAuthPath);
    expect(isGoogleStart(base + googleAuthPath + "?start=1")).toBe(true);
    expect(isGoogleStart(base + googleAuthPath + "?start=1&code=sample")).toBe(false);
    expect(isGoogleStart(base + googleAuthPath + "?start=1#error=access_denied")).toBe(false);
    expect(isGoogleStart(base + googleAuthPath + "?start=1#access_token=fixture")).toBe(false);
    expect(isGoogleStart(base + googleAuthPath)).toBe(false);
    expect(isGoogleStart(base + "/?start=1")).toBe(false);
  });
});

describe("Google account linking", () => {
  const email = { id: "original", identities: [{ provider: "email" }] };
  const linked = { ...email, identities: [...email.identities, { provider: "google" }] };
  it("never starts a normal login from a link request", () => {
    expect(isGoogleStart("https://example.com" + googleLinkPath)).toBe(false);
  });
  it("requires both the original user and a Google identity", () => {
    expect(googleLinkResult(email.id, linked)).toBe("linked");
    expect(googleLinkResult(email.id, email)).toBe("incomplete");
    expect(googleLinkResult("other", linked)).toBe("changed");
    expect(googleLinkResult(email.id, null)).toBe("changed");
  });
  it("distinguishes cancellation, conflict and disabled linking", () => {
    expect(googleLinkResult(email.id, email, "access_denied")).toBe("incomplete");
    expect(googleLinkResult(email.id, email, "identity_already_exists")).toBe("conflict");
    expect(googleLinkResult(email.id, email, "manual_linking_disabled")).toBe("unavailable");
  });
});
