"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Mark } from "./Mark";
import { supabase } from "@/lib/supabase";
import { limparDadosLocais } from "@/lib/sessao";

export function AuthGate({ children }: { children: (session: Session) => React.ReactNode }) {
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
        <Mark/>
      </div>
    );
  }
  if (recuperando && session) return <NovaSenha aoTerminar={() => setRecuperando(false)} />;
  if (!session) return <Login />;
  return <>{children(session)}</>;
}

function Landscape(){return <div className="landscape"><div className="brand"><Mark/>Second Brain</div><p>Your Bible study notes,<br/>connected.</p></div>}

const CADASTRO_ABERTO = process.env.NEXT_PUBLIC_CADASTRO === "1";

function NovaSenha({ aoTerminar }: { aoTerminar: () => void }) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setEnviando(false);
    if (error) setErro(error.message);
    else aoTerminar();
  }
  return (
    <main className="auth"><Landscape/>
      <form onSubmit={enviar} className="glass anim-fade-up w-full max-w-sm rounded-3xl p-7">
        <h1 className="font-serif text-2xl">New password</h1>
        <p className="mt-1 text-sm text-muted">Choose the password you&apos;ll use from now on.</p>
        <div className="campo mt-5 rounded-2xl border border-line bg-card px-4 py-3">
          <input type="password" required minLength={6} aria-label="New password" placeholder="New password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} className="w-full bg-transparent outline-none" />
        </div>
        {erro && <p role="alert" className="mt-3 text-sm text-red-600">{erro}</p>}
        <button disabled={enviando} className="btn-accent press mt-5 w-full rounded-2xl px-4 py-3 font-medium text-paper disabled:opacity-60">{enviando ? "Saving…" : "Save password"}</button>
      </form>
    </main>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [ver, setVer] = useState(false);
  const [tremer, setTremer] = useState(0);

  async function esqueci() {
    setErro(null);
    setAviso(null);
    if (!email) { setErro("Enter your email above and tap again."); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    if (error) setErro(error.message);
    else setAviso("If that email has an account, we sent a link to set a new password.");
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setAviso(null);
    setEnviando(true);
    if (criando) {
      const { data, error } = await supabase.auth.signUp({ email, password: senha });
      if (error) { setErro(error.message); setTremer((n) => n + 1); }
      else if (!data.session) setAviso("Account created. Confirm the email we sent, then sign in.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
      if (error) { setErro("Incorrect email or password."); setTremer((n) => n + 1); }
    }
    setEnviando(false);
  }

  return (
<main className="auth"><Landscape/>
      <form key={tremer} onSubmit={enviar} className={`glass relative w-full max-w-sm rounded-3xl p-7 anim-fade-up ${tremer ? "anim-shake" : ""}`}>
<h1>{criando?"Create account":"Welcome back"}</h1>
<p className="text-muted text-sm">{criando?"Start your Bible study journal.":"Sign in to continue your study."}</p>
        <label className="campo mt-7 flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 anim-fade-up" style={{ animationDelay: "0.24s" }}>
          <input type="email" required placeholder="Email" aria-label="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-transparent outline-none placeholder:text-muted/70" />
        </label>
        <label className="campo mt-3 flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 anim-fade-up" style={{ animationDelay: "0.3s" }}>
          <input type={ver ? "text" : "password"} required minLength={6} placeholder="Password" aria-label="Password" autoComplete={criando ? "new-password" : "current-password"} value={senha} onChange={(e) => setSenha(e.target.value)} className="w-full bg-transparent outline-none placeholder:text-muted/70" />
          <button type="button" onClick={() => setVer(!ver)} className="text-xs text-muted hover:text-ink press" aria-label={ver ? "Hide password" : "Show password"}>{ver ? "Hide" : "Show"}</button>
        </label>

        {erro && <p role="alert" className="mt-3 rounded-xl bg-accent-soft p-3 text-sm text-ink anim-fade-in">{erro}</p>}
        {aviso && <p className="mt-3 text-sm text-sage anim-fade-in">{aviso}</p>}

        <button disabled={enviando} className="btn-accent press mt-6 w-full rounded-2xl px-4 py-3.5 font-medium text-paper disabled:opacity-60 anim-fade-up" style={{ animationDelay: "0.36s" }}>
          {enviando ? "Please wait…" : criando ? "Create account" : "Sign in"}
        </button>
        {!criando && (
          <button type="button" onClick={esqueci} className="mt-4 w-full text-sm text-muted underline-offset-4 hover:underline">Forgot my password</button>
        )}
        {CADASTRO_ABERTO && (
          <button type="button" onClick={() => { setCriando(!criando); setErro(null); }} className="mt-2 w-full text-sm text-muted underline-offset-4 hover:underline">
            {criando ? "I already have an account" : "First time? Create account"}
          </button>
        )}
      </form>
    </main>
  );
}