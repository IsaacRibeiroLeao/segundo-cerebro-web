"use client";
import { HomeScreen } from "@/components/HomeScreen";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { requisitosSenha, senhaValida } from "@/lib/senha";
import { Mark } from "./Mark";
import { supabase } from "@/lib/supabase";
import { limparDadosLocais } from "@/lib/sessao";

export function AuthGate({
  children,
}: {
  children: (session: Session) => React.ReactNode;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [carregando, setLoading] = useState(true);
  const [recuperando, setRecuperando] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => {
      if (evento === "SIGNED_OUT") limparDadosLocais();
      if (evento === "PASSWORD_RECOVERY") setRecuperando(true);
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (carregando) {
    return (
      <div className="min-h-screen grid place-items-center">
        <Mark />
      </div>
    );
  }
  if (recuperando && session)
    return <NovaSenha aoTerminar={() => setRecuperando(false)} />;
  if (!session) return <Login />;
  return <>{children(session)}</>;
}

function Regras({ senha, confirmar }: { senha: string; confirmar?: string }) {
  const itens = requisitosSenha(senha);
  if (confirmar !== undefined)
    itens.push({
      label: "Passwords match",
      ok: !!senha && confirmar === senha,
    });
  return (
    <ul className="requirements" id="rules" aria-label="Password requirements">
      {itens.map((item) => (
        <li key={item.label} data-ok={item.ok}>
          <span aria-hidden="true">{item.ok ? "✓" : ""}</span>
          <span className="sr-only">{item.ok ? "Met: " : "Required: "}</span>
          {item.label}
        </li>
      ))}
    </ul>
  );
}

function Landscape() {
  const [paused, setPaused] = useState(false);
  return (
    <div className="landscape dawn" data-paused={paused}>
      <div aria-hidden="true" className="scenery">
        <div className="sunrise" />
        <div className="forest" />
        <div className="mist" />
        <div className="flock">
          {[0, 1, 2, 3, 4].map((i) => (
            <svg
              key={i}
              viewBox="0 0 40 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M20 16Q13 7 2 7" />
              <path d="M20 16Q27 7 38 7" />
            </svg>
          ))}
        </div>
      </div>
      <button
        className="motion-control"
        type="button"
        aria-label={paused ? "Play animation" : "Pause animation"}
        onClick={() => setPaused(!paused)}
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d={paused ? "M5 3L17 10 5 17Z" : "M5 4h3v12H5zM12 4h3v12h-3z"}
          />
        </svg>
      </button>
      <div className="brand">
        <Mark />
        Second Brain
      </div>
      <p>
        Your Bible study notes,
        <br />
        connected.
      </p>
    </div>
  );
}

function NovaSenha({ aoTerminar }: { aoTerminar: () => void }) {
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
        className="glass anim-fade-up w-full max-w-sm rounded-3xl p-7"
      >
        <h1 className="font-serif text-2xl">New password</h1>
        <p className="mt-1 text-sm text-muted">
          Choose the password you&apos;ll use from now on.
        </p>
        <div className="campo mt-5 rounded-2xl border border-line bg-card px-4 py-3">
          <input
            type="password"
            required
            minLength={12}
            aria-describedby="rules"
            aria-label="New password"
            placeholder="New password"
            autoComplete="new-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="w-full bg-transparent outline-none"
          />
        </div>
        <Regras senha={senha} />
        {erro && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {erro}
          </p>
        )}
        <button
          disabled={enviando || !senhaValida(senha)}
          className="btn-accent press mt-5 w-full rounded-2xl px-4 py-3 font-medium text-paper disabled:opacity-60"
        >
          {enviando ? "Saving…" : "Save password"}
        </button>
      </form>
    </main>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [ver, setVer] = useState(false);
  const [tremer, setTremer] = useState(0);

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
        className={`glass relative w-full max-w-sm rounded-3xl p-7 anim-fade-up ${tremer ? "anim-shake" : ""}`}
      >
        <h1>{criando ? "Create account" : "Welcome back"}</h1>
        <p className="text-muted text-sm">
          {criando
            ? "Create your account and start writing right away."
            : "Sign in to continue your study."}
        </p>
        <label
          className="campo mt-7 flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 anim-fade-up"
          style={{ animationDelay: "0.24s" }}
        >
          <input
            type="email"
            required
            placeholder="Email"
            aria-label="Email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-transparent outline-none placeholder:text-muted/70"
          />
        </label>
        <label
          className="campo mt-3 flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 anim-fade-up"
          style={{ animationDelay: "0.3s" }}
        >
          <input
            type={ver ? "text" : "password"}
            required
            minLength={criando ? 12 : 6}
            aria-describedby={criando ? "rules" : undefined}
            placeholder="Password"
            aria-label="Password"
            autoComplete={criando ? "new-password" : "current-password"}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="w-full bg-transparent outline-none placeholder:text-muted/70"
          />
          <button
            type="button"
            onClick={() => setVer(!ver)}
            className="text-xs text-muted hover:text-ink press"
            aria-label={ver ? "Hide password" : "Show password"}
          >
            {ver ? "Hide" : "Show"}
          </button>
        </label>

        {criando && (
          <>
            <label className="campo mt-3 flex rounded-2xl border border-line bg-card px-4 py-3">
              <input
                type={ver ? "text" : "password"}
                required
                minLength={12}
                aria-describedby="rules"
                placeholder="Confirm password"
                aria-label="Confirm password"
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
            className="mt-3 rounded-xl bg-accent-soft p-3 text-sm text-ink anim-fade-in"
          >
            {erro}
          </p>
        )}
        {aviso && (
          <p role="status" className="mt-3 text-sm text-sage anim-fade-in">
            {aviso}
          </p>
        )}

        <button
          disabled={
            enviando ||
            (criando && (!senhaValida(senha) || senha !== confirmacao))
          }
          className="btn-accent press mt-6 w-full rounded-2xl px-4 py-3.5 font-medium text-paper disabled:opacity-60 anim-fade-up"
          style={{ animationDelay: "0.36s" }}
        >
          {enviando ? "Please wait…" : criando ? "Create account" : "Sign in"}
        </button>
        {!criando && (
          <button
            type="button"
            onClick={esqueci}
            className="mt-4 w-full text-sm text-muted underline-offset-4 hover:underline"
          >
            Forgot my password
          </button>
        )}
        <div className="mt-6 border-t border-line pt-5 text-center text-sm text-muted">
          {criando ? "Already have an account?" : "New to Second Brain?"}{" "}
          <button
            type="button"
            disabled={enviando}
            onClick={() => mudarModo(!criando)}
            className="font-semibold text-accent underline underline-offset-4 disabled:opacity-60"
          >
            {criando ? "Sign in" : "Create account"}
          </button>
        </div>
        {!criando && <HomeScreen />}
      </form>
    </main>
  );
}
