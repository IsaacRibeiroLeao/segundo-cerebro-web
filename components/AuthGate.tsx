"use client";
import { useLanguage } from "@/components/Language";
import { AnimatedLandscape } from "./AnimatedLandscape";
import { HomeScreen } from "@/components/HomeScreen";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import { LegalLinks } from "./LegalLinks";
import { PublicLanding } from "@/components/PublicLanding";
import { recordJourney } from "@/lib/journey";
import { usePathname } from "next/navigation";

import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { requisitosSenha, senhaValida } from "@/lib/senha";
import { Mark } from "./Mark";
import { Icon } from "./Icon";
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
  const [authMode, setAuthMode] = useState<"presentation" | "login" | "signup">("presentation");
  const [session, setSession] = useState<Session | null>(null);
  const [carregando, setLoading] = useState(true);
  const [recuperando, setRecuperando] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => {
      if (evento === "SIGNED_OUT") { limparDadosLocais(); setAuthMode("presentation"); }
      if (evento === "PASSWORD_RECOVERY") setRecuperando(true);
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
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
  const showPresentation = registerAccount && pathname === "/" && authMode === "presentation";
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
    if (showPresentation) return <PublicLanding onLogin={() => { setAuthMode("login"); window.scrollTo(0, 0); }} onSignup={() => { setAuthMode("signup"); window.scrollTo(0, 0); }} />;
    return <Login key={authMode} initialSignup={authMode === "signup"} trackJourney={registerAccount} onPresentation={registerAccount && pathname === "/" ? () => { setAuthMode("presentation"); window.scrollTo(0, 0); } : undefined} />;
  }
  return <>{children(session)}</>;
}

function Regras({ senha, confirmar }: { senha: string; confirmar?: string }) {
  const { tr } = useLanguage();
  const itens = requisitosSenha(senha);
  if (confirmar !== undefined)
    itens.push({
      label: tr("Passwords match"),
      ok: !!senha && confirmar === senha,
    });
  return (
    <ul className="requirements" id="rules" aria-label={tr("Password requirements")}>
      {itens.map((item) => (
        <li key={item.label} data-ok={item.ok}>
          <span aria-hidden="true">{item.ok ? "✓" : ""}</span>
          <span className="sr-only">{item.ok ? tr("Met:") + " " : tr("Required:") + " "}</span>
          {tr(item.label)}
        </li>
      ))}
    </ul>
  );
}

function Landscape() {
  const { tr } = useLanguage();
  return (
    <AnimatedLandscape variant="landscape">
      <div className="brand">
        <Mark />
        Second Brain
      </div>
      <p>
        {tr("Your Bible study notes,")}
        <br />
        {tr("connected.")}
      </p>
    </AnimatedLandscape>
  );
}

function NovaSenha({ aoTerminar }: { aoTerminar: () => void }) {
  const { tr } = useLanguage();
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!senhaValida(senha)) return;
    setEnviando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setEnviando(false);
    if (error) setErro(error.message);
    else aoTerminar();
  }
  return (
    <main className="auth">
      <Landscape />
      <form
        onSubmit={enviar}
        className="anim-fade-up w-full max-w-sm rounded-3xl p-7"
      >
        <h1 className="font-serif text-2xl">{tr("New password")}</h1>
        <p className="mt-1 text-sm text-muted">
          {tr("Choose the password you'll use from now on.")}
        </p>
        <div className="field mt-5">
          <input
            type="password"
            required
            minLength={12}
            aria-describedby="rules"
            aria-label={tr("New password")}
            placeholder={tr("New password")}
            autoComplete="new-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="w-full bg-transparent outline-none"
          />
        </div>
        <Regras senha={senha} />
        {erro && (
          <p role="alert" className="mt-3 notice">
            {tr(erro)}
          </p>
        )}
        <button
          disabled={enviando || !senhaValida(senha)}
          className="action action-primary mt-5 w-full"
        >
          {enviando ? tr("Saving…") : tr("Save password")}
        </button>
      </form>
    </main>
  );
}

function Login({ initialSignup = false, trackJourney = false, onPresentation }: { initialSignup?: boolean; trackJourney?: boolean; onPresentation?: () => void }) {
  const { tr } = useLanguage();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [criando, setCriando] = useState(initialSignup);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [ver, setVer] = useState(false);
  const [tremer, setTremer] = useState(0);

  const signupRecorded = useRef(false);
  useEffect(() => {
    if (!criando) { signupRecorded.current = false; return; }
    if (!trackJourney || signupRecorded.current) return;
    signupRecorded.current = true;
    recordJourney("signup_open");
  }, [criando, trackJourney]);

  async function esqueci() {
    setErro(null);
    setAviso(null);
    if (!email) {
      setErro("Enter your email above and tap again.");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (error) setErro(error.message);
    else
      setAviso(
        "If that email has an account, we sent a link to set a new password.",
      );
  }

  function mudarModo(cadastro: boolean) {
    setCriando(cadastro);
    setSenha("");
    setConfirmacao("");
    setVer(false);
    setAviso(null);
    setErro(null);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setErro(null);
    setAviso(null);
    if (criando && !senhaValida(senha)) {
      setErro("Please meet all password requirements.");
      return;
    }
    if (criando && senha !== confirmacao) {
      setErro("Passwords do not match. Please check both fields.");
      return;
    }
    setEnviando(true);
    try {
      if (criando) {
        if (trackJourney) recordJourney("signup_submit");
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password: senha,
          options: { emailRedirectTo: window.location.origin + "/" },
        });
        if (error) {
          setErro(error.message);
          setTremer((n) => n + 1);
        } else if (!data.session) {
          mudarModo(false);
          setAviso(
            "No session was started. Check your inbox for any instructions or sign in if you already have an account.",
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password: senha,
        });
        if (error) {
          setErro(
            error.code === "email_not_confirmed"
              ? "Confirm your email before signing in."
              : "Incorrect email or password.",
          );
          setTremer((n) => n + 1);
        }
      }
    } catch {
      setErro("Could not connect. Please try again.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="auth">
      <Landscape />
      <form
        key={String(criando) + tremer}
        onSubmit={enviar}
        className={`relative w-full max-w-sm rounded-3xl p-7 anim-fade-up ${tremer ? "anim-shake" : ""}`}
      >
        {onPresentation && <button type="button" className="sc-auth-return" onClick={onPresentation}><Icon nome="avancar" />{tr("Back to presentation")}</button>}
        <h1>{criando ? tr("Create account") : tr("Welcome back")}</h1>
        <p className="text-muted text-sm">
          {criando
            ? tr("Create your account and start writing right away.")
            : tr("Sign in to continue your study.")}
        </p>
        {trackJourney && <GoogleSignIn disabled={enviando} />}
        <label
          className="field mt-7 gap-3 anim-fade-up"
          style={{ animationDelay: "0.24s" }}
        >
          <input
            type="email"
            required
            placeholder={tr("Email")}
            aria-label={tr("Email")}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-transparent outline-none placeholder:text-muted/70"
          />
        </label>
        <label
          className="field mt-3 gap-3 anim-fade-up"
          style={{ animationDelay: "0.3s" }}
        >
          <input
            type={ver ? "text" : "password"}
            required
            minLength={criando ? 12 : 6}
            aria-describedby={criando ? "rules" : undefined}
            placeholder={tr("Password")}
            aria-label={tr("Password")}
            autoComplete={criando ? "new-password" : "current-password"}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="w-full bg-transparent outline-none placeholder:text-muted/70"
          />
          <button
            type="button"
            onClick={() => setVer(!ver)}
            className="text-xs text-muted hover:text-ink press"
            aria-label={ver ? tr("Hide password") : tr("Show password")}
          >
            {ver ? tr("Hide") : tr("Show")}
          </button>
        </label>

        {criando && (
          <>
            <label className="field mt-3">
              <input
                type={ver ? "text" : "password"}
                required
                minLength={12}
                aria-describedby="rules"
                placeholder={tr("Confirm password")}
                aria-label={tr("Confirm password")}
                autoComplete="new-password"
                value={confirmacao}
                onChange={(e) => setConfirmacao(e.target.value)}
                className="w-full bg-transparent outline-none placeholder:text-muted/70"
              />
            </label>
            <Regras senha={senha} confirmar={confirmacao} />
          </>
        )}

        {erro && (
          <p
            role="alert"
            className="mt-3 notice anim-fade-in"
          >
            {tr(erro)}
          </p>
        )}
        {aviso && (
          <p role="status" className="mt-3 text-sm text-sage anim-fade-in">
            {tr(aviso)}
          </p>
        )}

        <button
          disabled={
            enviando ||
            (criando && (!senhaValida(senha) || senha !== confirmacao))
          }
          className="action action-primary mt-6 w-full anim-fade-up"
          style={{ animationDelay: "0.36s" }}
        >
          {enviando ? tr("Please wait…") : criando ? tr("Create account") : tr("Sign in")}
        </button>
        {!criando && (
          <button
            type="button"
            onClick={esqueci}
            className="mt-4 w-full text-sm text-muted underline-offset-4 hover:underline"
          >
            {tr("Forgot my password")}
          </button>
        )}
        <div className="mt-6 border-t border-line pt-5 text-center text-sm text-muted">
          {criando ? tr("Already have an account?") : tr("New to Second Brain?")}{" "}
          <button
            type="button"
            disabled={enviando}
            onClick={() => mudarModo(!criando)}
            className="font-semibold text-accent underline underline-offset-4 disabled:opacity-60"
          >
            {criando ? tr("Sign in") : tr("Create account")}
          </button>
        </div>
        {trackJourney && <div className="sc-auth-legal"><LegalLinks newTab />{criando && <p className="text-muted text-xs">{tr("After creating your account, you will be asked to accept the terms and choose your privacy settings.")}</p>}</div>}
        {!criando && <HomeScreen />}
      </form>
    </main>
  );
}
