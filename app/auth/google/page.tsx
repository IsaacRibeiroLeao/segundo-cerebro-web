"use client";

import { useEffect, useRef, useState } from "react";
import { AuthTransition } from "@/components/auth/AuthTransition";
import { Icon } from "@/components/Icon";
import { useLanguage } from "@/components/Language";
import { googleAvailable, googleAuthPath, googleLinkKey, googleLinkPath, googleLinkResult, googleRedirect, googleStartPath, isGoogleStart } from "@/lib/google-auth";
import { inviteSignupActive } from "@/lib/invite-client";
import { inviteOAuthMarker, inviteOAuthCallback } from "@/lib/invite-oauth";
import { supabase } from "@/lib/supabase";
import {recordJourney} from "@/lib/journey";

type State = "connecting" | "unavailable" | "failed";

const linkMessages = {
  changed: "Your session changed. Sign in to the original account and try again.",
  conflict: "This Google account is already in use. Choose another one.",
  unavailable: "Google account linking is unavailable.",
  incomplete: "Google account linking was not completed.",
  linked: "Google account linked",
};

export default function GoogleAuth() {
  const { tr } = useLanguage();
  const [state, setState] = useState<State>("connecting");
  const [isLink, setIsLink] = useState(false);
  const [linkStatus, setLinkStatus] = useState<keyof typeof linkMessages | null>(null);
  const initiating = useRef(false);
  const failureRecorded = useRef(false);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const start = isGoogleStart(window.location.href);

    const url = new URL(window.location.href);
    const linking = url.pathname + url.search === googleLinkPath && !url.hash;
    let account: string | null = null;
    try {
      if (start) sessionStorage.removeItem(googleLinkKey);
      else account = sessionStorage.getItem(googleLinkKey);
    } catch { /* Regular login can proceed without session storage. */ }

    function finishLink(status: keyof typeof linkMessages) {
      if (!alive) return;
      try { sessionStorage.removeItem(googleLinkKey); } catch { /* Storage blocked. */ }
      window.history.replaceState(null, "", googleAuthPath);
      setLinkStatus(status);
    }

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
        if (!start && !linking && !account && inviteOAuthCallback() && url.searchParams.has("code")) {
          if (initiating.current) return;
          initiating.current = true;
          const response = await fetch("/api/invites/google", { method:"POST",
            headers:{"Content-Type":"application/json"}, body:JSON.stringify({action:"finish",code:url.searchParams.get("code")}), cache:"no-store" });
          const result = await response.json();
          sessionStorage.removeItem(inviteOAuthMarker);
          if (!response.ok || !result.session) return failure("failed");
          const session = await supabase.auth.setSession(result.session);
          if (session.error) return failure("failed");
          window.location.replace("/");
          return;
        }
        const { data, error } = await supabase.auth.getSession();
        if (!alive) return;
        const credentials = {
          provider: "google" as const,
          options: {
            scopes: "openid email profile",
            redirectTo: googleRedirect(window.location.origin),
            queryParams: { prompt: "select_account" },
          },
        };
        if (linking || account) {
          setIsLink(true);
          if (!account || error || data.session?.user.id !== account) return finishLink("changed");
          const { data: current, error: userError } = await supabase.auth.getUser();
          if (!alive) return;
          if (userError) return finishLink("incomplete");
          const code = url.searchParams.get("error_code") ?? new URLSearchParams(url.hash.slice(1)).get("error_code");
          const status = googleLinkResult(account, current.user, code);
          if (!linking || status !== "incomplete") return finishLink(status);
          if (!await googleAvailable(controller.signal)) return finishLink("unavailable");
          if (!alive || initiating.current) return;
          initiating.current = true;
          window.history.replaceState(null, "", googleAuthPath);
          const result = await supabase.auth.linkIdentity(credentials);
          if (result.error || !result.data.url) {
            finishLink(googleLinkResult(account, current.user, result.error?.code));
          }
          return;
        }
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
        if (await inviteSignupActive()) {
          const invitation = await fetch("/api/invites/google", {method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({action:"start"}),cache:"no-store"});
          if (!invitation.ok) return failure("failed");
          const invite = await invitation.json();
          if (invite.handled) {
            if (typeof invite.url !== "string") return failure("failed");
            sessionStorage.setItem(inviteOAuthMarker,"1");
            window.location.assign(invite.url);
            return;
          }
        }
        sessionStorage.removeItem(inviteOAuthMarker);
        const result = await supabase.auth.signInWithOAuth(credentials);
        if (result.error || !result.data.url) failure("failed");
      } catch {
        if (linking || account) finishLink("incomplete");
        else failure("failed");
      }
    }
    void proceed();
    return () => { alive = false; controller.abort(); };
  }, []);

  const busy = !linkStatus && state === "connecting";
  const title = linkStatus ? linkMessages[linkStatus]
    : isLink ? "Linking Google account…"
    : state === "connecting" ? "Signing in with Google…"
    : state === "unavailable" ? "Google sign-in is unavailable"
    : "Google sign-in was not completed";
  const description = busy ? "Please wait a moment."
    : linkStatus ? undefined : "You can try again or sign in using your email.";

  function goBack() {
    if (isLink) {
      try { sessionStorage.removeItem(googleLinkKey); } catch { /* Storage blocked. */ }
    }
    window.location.replace(isLink ? "/perfil#google" : "/login");
  }

  return (
    <AuthTransition google busy={busy} title={tr(title)} description={description && tr(description)}>
      {state === "failed" && (
        <button className="action action-primary" onClick={() => window.location.replace(googleStartPath)}>
          {tr("Try again")}
        </button>
      )}
      <button className="auth-transition-back" onClick={goBack}>
        <Icon nome="avancar" />
        {tr(isLink ? "Back to profile" : "Back to sign in")}
      </button>
    </AuthTransition>
  );
}
