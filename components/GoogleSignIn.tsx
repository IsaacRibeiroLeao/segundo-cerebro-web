"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "./Language";
import { googleAvailable, googleStartPath, isEmbeddedSocialBrowser } from "@/lib/google-auth";
import {recordJourney} from "@/lib/journey";

export function GoogleSignIn({ disabled, signup=false }: { disabled: boolean; signup?:boolean }) {
  const { tr } = useLanguage();
  const [ready, setReady] = useState({available:false,embedded:false});
  const [copied,setCopied]=useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const embedded=isEmbeddedSocialBrowser(navigator.userAgent);
    void googleAvailable(controller.signal).then(available => {
      if (!controller.signal.aborted) setReady({available,embedded});
    });
    return () => controller.abort();
  }, []);
  if (!ready.available) return null;

  async function copyLink(){
    try{
      const code = new URLSearchParams(window.location.search).get("convite");
      const path = code && /^[0-9a-f-]{36}$/i.test(code) ? "/convite/"+code : signup ? "/cadastro" : "/login";
      await navigator.clipboard.writeText(new URL(path,window.location.origin).href);
      setCopied(true);
    }catch{setCopied(false);}
  }
  return <div className="mt-4 grid gap-4">
    <div className="flex items-center gap-3 text-xs text-muted">
      <span className="flex-1 border-t border-line" />
      <span>{tr("or")}</span>
      <span className="flex-1 border-t border-line" />
    </div>
    {ready.embedded?<div className="notice text-sm">
      <p>{tr("To use Google, open Second Brain in Chrome or Safari. You can also continue with email here.")}</p>
      <button type="button" className="action action-outline mt-2 w-full" onClick={()=>void copyLink()}>{tr(copied?"Link copied":"Copy link to open in browser")}</button>
    </div>:<button type="button" className="action action-outline sc-google-button w-full" disabled={disabled}
      onClick={() => {recordJourney(signup?"google_signup_start":"google_login_start");window.location.assign(googleStartPath);}}>
      <span aria-hidden="true" className="sc-google-mark" />
      {tr(signup ? "Sign up with Google" : "Sign in with Google")}
    </button>}
  </div>;
}
