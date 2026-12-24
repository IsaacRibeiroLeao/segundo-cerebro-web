"use client";

import { useContext, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { googleAvailable, googleLinkKey, googleLinkPath, hasGoogle, isEmbeddedSocialBrowser } from "@/lib/google-auth";
import { Conta } from "./Conta";
import { Icon } from "./Icon";
import { useLanguage } from "./Language";

export function GoogleAccount({ user, disabled }: { user: User; disabled: boolean }) {
  const { tr } = useLanguage();
  const account = useContext(Conta);
  const [available, setAvailable] = useState(false);
  const [error, setError] = useState("");
  const linked = hasGoogle(user);
  const address = user.identities?.find(i => i.provider === "google")?.identity_data?.email;

  useEffect(() => {
    const controller = new AbortController();
    if (!linked) void googleAvailable(controller.signal).then(ok => {
      if (!controller.signal.aborted) setAvailable(ok);
    });
    return () => controller.abort();
  }, [linked]);

  if (account !== user.id || (!linked && !available)) return null;

  function link() {
    if (isEmbeddedSocialBrowser(navigator.userAgent)) {
      setError("Open your profile in Chrome or Safari to link Google.");
      return;
    }
    try {
      sessionStorage.setItem(googleLinkKey, account);
      window.location.assign(googleLinkPath);
    } catch {
      setError("Allow session storage in your browser and try again.");
    }
  }

  return <section className="panel session-panel" id="google">
    <Icon nome={linked ? "check" : "cadeado"} />
    <div className="min-w-0 wrap-anywhere">
      <h3>{tr(linked ? "Google account linked" : "Google access")}</h3>
      {linked ? <p>{typeof address === "string" ? address : tr("You can sign in with Google.")}</p>
        : <p>{tr("Choose a Google account you control. You can still sign in with your password and keep your notes and plan.")}</p>}
      {error && <p role="alert">{tr(error)}</p>}
    </div>
    {!linked && <button type="button" className="action action-outline" disabled={disabled} onClick={link}>
      <span aria-hidden="true" className="sc-google-mark" />
      {tr("Link Google account")}
    </button>}
  </section>;
}
