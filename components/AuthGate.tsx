"use client";
import { PublicLanding } from "@/components/PublicLanding";
import { redirect, usePathname, useRouter } from "next/navigation";

import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {Login} from "./auth/LoginForm";
import {NovaSenha} from "./auth/PasswordRecovery";
import { Mark } from "./Mark";
import { supabase } from "@/lib/supabase";
import { limparDadosLocais } from "@/lib/sessao";

export function AuthGate({
  children,
  registerAccount = false,
}: {
  children: (session: Session) => React.ReactNode;
  registerAccount?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const authPage = registerAccount && (pathname === "/login" || pathname === "/cadastro");
  const [session, setSession] = useState<Session | null>(null);
  const [carregando, setLoading] = useState(true);
  const [recuperando, setRecuperando] = useState(false);

  useEffect(() => {
    let alive=true;
    let receivedEvent=false;
    let previous:string|null=null;
    function apply(next:Session|null,event?:string){
      if(!alive)return;
      const id=next?.user.id??null;
      if(previous && previous!==id)limparDadosLocais(previous);
      if(event==="SIGNED_OUT"){
        if(!previous)limparDadosLocais();
        setRecuperando(false);
      }
      if(event==="PASSWORD_RECOVERY")setRecuperando(true);
      previous=id;
      setSession(next);setLoading(false);
    }
    const {data:sub}=supabase.auth.onAuthStateChange((event,next)=>{
      receivedEvent=true;apply(next,event);
    });
    void supabase.auth.getSession().then(({data})=>{if(!receivedEvent)apply(data.session);},()=>{if(!receivedEvent)apply(null);});
    return ()=>{alive=false;sub.subscription.unsubscribe();};
  }, []);

  // Authentication is shared with another app. Record only people who
  // actually enter Second Brain; the database derives the UUID from the session.
  const accountId = session?.user.id;
  useEffect(() => {
    if (!registerAccount || !accountId || recuperando) return;
    void supabase.rpc("sc_register_account").then(() => undefined, () => undefined);
  }, [registerAccount, accountId, recuperando]);

  // Count the actual, visible public login screen, never authenticated pages
  // or the admin login. A full reload counts as a new view; rendering and
  // changing language/register mode do not. No visitor ID or cookies.
  const visitRecorded = useRef(false);
  const showPresentation = registerAccount && pathname === "/";
  const publicLoginVisible = registerAccount && !carregando && !session && !showPresentation;
  useEffect(() => {
    if (!publicLoginVisible) {
      visitRecorded.current = false;
      return;
    }
    function record() {
      if (visitRecorded.current || document.visibilityState !== "visible") return;
      visitRecorded.current = true;
      void fetch("/api/login-visit", {
        method: "POST",
        headers: { "X-SC-Login-Visit": "1" },
        credentials: "omit",
        cache: "no-store",
        keepalive: true,
        referrerPolicy: "no-referrer",
      }).catch(() => undefined);
    }
    record();
    document.addEventListener("visibilitychange", record);
    return () => document.removeEventListener("visibilitychange", record);
  }, [publicLoginVisible]);

  if (carregando) {
    return (
      <div className="min-h-screen grid place-items-center">
        <Mark />
      </div>
    );
  }
  if (recuperando && session)
    return <NovaSenha aoTerminar={() => setRecuperando(false)} />;
  if (!session) {
    if (showPresentation) {
      return <PublicLanding onLogin={() => router.push("/login")} onSignup={() => router.push("/cadastro")} />;
    }
    const choosingPro = registerAccount && pathname === "/perfil" && new URLSearchParams(window.location.search).get("plano") === "pro";
    return (
      <Login
        key={authPage ? "public-auth" : pathname}
        initialSignup={pathname === "/cadastro" || choosingPro}
        trackJourney={registerAccount}
        onModeChange={authPage ? (signup, replace) => {
          const path = signup ? "/cadastro" : "/login";
          if (replace) router.replace(path);
          else router.push(path);
        } : undefined}
        onPresentation={choosingPro ? () => router.push("/#plans") : authPage ? () => router.push("/") : undefined}
      />
    );
  }
  if (authPage) redirect("/");
  return <>{children(session)}</>;
}
