"use client";
import {useState,useEffect,useRef} from "react";
import {useLanguage} from "@/components/Language";
import {HomeScreen} from "@/components/HomeScreen";
import {GoogleSignIn} from "@/components/GoogleSignIn";
import {LegalLinks} from "@/components/LegalLinks";
import {recordJourney} from "@/lib/journey";
import {senhaValida} from "@/lib/senha";
import {supabase} from "@/lib/supabase";
import {Icon} from "@/components/Icon";
import {Landscape,Regras} from "./AuthPresentation";
export function Login({ initialSignup = false, trackJourney = false, onPresentation }: { initialSignup?: boolean; trackJourney?: boolean; onPresentation?: () => void }) {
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
            className="-my-2.5 min-h-11 min-w-11 text-xs text-muted hover:text-ink press"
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
            className="mt-1 min-h-11 w-full text-sm text-muted underline-offset-4 hover:underline"
          >
            {tr("Forgot my password")}
          </button>
        )}
        <div className="mt-3 border-t border-line pt-2 text-center text-sm text-muted">
          {criando ? tr("Already have an account?") : tr("New to Second Brain?")}{" "}
          <button
            type="button"
            disabled={enviando}
            onClick={() => mudarModo(!criando)}
            className="min-h-11 font-semibold text-accent underline underline-offset-4 disabled:opacity-60"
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
