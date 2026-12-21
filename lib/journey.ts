import { isLoginVisitRequest } from "./login-visit";

export const journeyEvents = ["landing_view", "demo_open", "demo_result", "signup_open", "signup_submit"] as const;
export type JourneyEvent = typeof journeyEvents[number];
export function isJourneyEvent(value: unknown): value is JourneyEvent {
  return typeof value === "string" && (journeyEvents as readonly string[]).includes(value);
}

export function journeyRequest(request: Request): JourneyEvent | null {
  const event = request.headers.get("x-sc-journey-event");
  // Reuse the existing empty, same-origin request restriction. Never accept
  // arbitrary event names, identifying data, request bodies or query strings.
  if (!isLoginVisitRequest(request) || !isJourneyEvent(event)) return null;
  return event;
}

export function recordJourney(event: JourneyEvent) {
  void fetch("/api/journey-event", {
    method: "POST", headers: { "X-SC-Login-Visit": "1", "X-SC-Journey-Event": event },
    credentials: "omit", cache: "no-store", keepalive: true, referrerPolicy: "no-referrer",
  }).catch(() => undefined);
}
