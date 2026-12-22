"use client";

import { useEffect, useRef, useState } from "react";
import { Mark } from "@/components/Mark";
import { useLanguage } from "@/components/Language";
import { googleAvailable, googleAuthPath, googleRedirect, googleStartPath, isGoogleStart } from "@/lib/google-auth";
import { supabase } from "@/lib/supabase";
import {recordJourney} from "@/lib/journey";

type State = "connecting" | "unavailable" | "failed";

export default function GoogleAuth() {
  const { tr } = useLanguage();
  const [state, setState] = useState<State>("connecting");
  const initiating = useRef(false);
  const failureRecorded = useRef(false);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const start = isGoogleStart(window.location.href);

    function failure(next: State) {
      if (!alive) return;
      if (next === "failed" && !failureRecorded.current && (start || window.location.search || window.location.hash)) {
        failureRecorded.current = true;
        recordJourney("google_auth_failed");
      }
      // No codes, tokens or provider errors are printed or left on the screen.
      // Keep the path stable and discard failed callback parameters.
      window.history.replaceState(null, "", googleAuthPath);
      setState(next);
    }

    async function proceed() {
      try {
        // The main SDK on this route uses PKCE. getSession waits for the
        // SDK's initialization and code exchange before we leave this page.
        const { data, error } = await supabase.auth.getSession();
        if (!alive) return;
        if (data.session && !error) {
          window.location.replace("/");
          return;
        }
        if (!start) {
          failure("failed");
          return;
        }
        if (!await googleAvailable(controller.signal)) {
          failure("unavailable");
          return;
        }
        if (!alive || initiating.current) return;
        initiating.current = true;
        // SDK stores the verifier locally. No custom identity linking,
        // provider refresh token request, arbitrary scopes or redirect URLs.
        const result = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            scopes: "openid email profile",
            redirectTo: googleRedirect(window.location.origin),
            queryParams: { prompt: "select_account" },
          },
        });
        if (result.error || !result.data.url) failure("failed");
      } catch { failure("failed"); }
    }
    void proceed();
    return () => { alive = false; controller.abort(); };
  }, []);

  return <main className="min-h-screen grid place-items-center p-5">
    <section className="panel w-full max-w-sm p-7 text-center space-y-5">
      <div className="flex justify-center"><Mark /></div>
      <h1 className="font-serif text-3xl text-ink">{tr(state === "connecting" ? "Connecting to Google…" : state === "unavailable" ? "Google sign-in is unavailable" : "Google sign-in was not completed")}</h1>
      <p className="text-sm text-muted" role="status">{tr(state === "connecting" ? "Complete sign-in in your browser." : "You can try again or sign in using your email.")}</p>
      {state === "failed" && <button className="action action-primary w-full" onClick={() => window.location.replace(googleStartPath)}>{tr("Try again")}</button>}
      <button className="action action-outline w-full" onClick={() => window.location.replace("/")}>{tr("Back to presentation")}</button>
    </section>
  </main>;
}
