"use client";
import {useState,useEffect,useRef} from "react";
import {useLanguage} from "@/components/Language";
import {HomeScreen} from "@/components/HomeScreen";
import {GoogleSignIn} from "@/components/GoogleSignIn";
import {LegalLinks} from "@/components/LegalLinks";
import {recordJourney} from "@/lib/journey";
import {signupIssue,signupErrorMessage} from "@/lib/signup";
import {inviteEmailSignup} from "@/lib/invite-client";
import {supabase} from "@/lib/supabase";
import {Icon} from "@/components/Icon";
import {Landscape,Regras} from "./AuthPresentation";
export function Login({ initialSignup = false, trackJourney = false, onPresentation, onModeChange }: {
  initialSignup?: boolean;
  trackJourney?: boolean;
  onPresentation?: () => void;
  onModeChange?: (signup: boolean, replace?: boolean) => void;
}) {
  const { tr } = useLanguage();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [criando, setCriando] = useState(initialSignup);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [ver, setVer] = useState(false);
  const [tremer, setTremer] = useState(0);

  // Keep the email across routes, but clear sensitive fields on browser back/forward too.
  if (onModeChange && criando !== initialSignup) {
    setCriando(initialSignup);
    setSenha("");
    setVer(false);
    setErro(null);
    if (initialSignup) setAviso(null);
  }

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
    if (trackJourney && criando && !cadastro) recordJourney("signup_back");
    if (onModeChange) onModeChange(cadastro);
    else setCriando(cadastro);
    setSenha("");
    setVer(false);
    setAviso(null);
    setErro(null);
  }

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando) return;
    setErro(null);
    setAviso(null);
    // Read the actual inputs, including password-manager autofill.
    const form = e.currentTarget;
    const emailInput = form.elements.namedItem("email") as HTMLInputElement;
    const passwordInput = form.elements.namedItem("password") as HTMLInputElement;
    const address = emailInput.value.trim();
    const password = passwordInput.value;
    if (criando) {
      if (trackJourney) recordJourney("signup_attempt");
      const issue = signupIssue(emailInput.validity.valid && !!address, password);
      if (issue) {
        if (trackJourney) recordJourney(issue === "email" ? "signup_email_invalid" : "signup_password_invalid");
        setErro(issue === "email" ? "Enter a valid email address." : "Please meet all password requirements.");
        (issue === "email" ? emailInput : passwordInput).focus();
        return;
      }
    }
    setEnviando(true);
    try {
      if (criando) {
        if (trackJourney) recordJourney("signup_submit");
        const invite = trackJourney ? await inviteEmailSignup(address,password) : {handled:false,session:null,error:undefined,inviteUnavailable:false};
        const { data, error } = invite.handled ? {data:{session:invite.session},error:invite.error ? {code:invite.error} : null} : await supabase.auth.signUp({
          email: address,
          password,
          options: { emailRedirectTo: window.location.origin + "/" },
        });
        if (error) {
          if (trackJourney) recordJourney("signup_provider_error");
          setErro(signupErrorMessage(error.code));
          setTremer((n) => n + 1);
        } else if (!data.session) {
          if (trackJourney) recordJourney("signup_confirmation_pending");
          if (onModeChange) onModeChange(false, true);
          else setCriando(false);
          setSenha("");
          setVer(false);
          setAviso(
            invite.handled && invite.inviteUnavailable ? "Check your inbox. Your invitation could not be linked; contact support." : "No session was started. Check your inbox for any instructions or sign in if you already have an account.",
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: address,
          password,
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
      if (criando && trackJourney) recordJourney("signup_provider_error");
      setErro("Could not connect. Please try again.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="auth">
      <Landscape />
      <form
        key={String(criando)}
        noValidate={criando}
        onSubmit={enviar}
        className={`relative w-full max-w-sm rounded-3xl p-7 anim-fade-up ${tremer ? "anim-shake" : ""}`}
      >
        {onPresentation && <button type="button" className="sc-auth-return" onClick={() => { if (criando && trackJourney) recordJourney("signup_back"); onPresentation(); }}><Icon nome="avancar" />{tr("Back to presentation")}</button>}
        <h1>{criando ? tr("Create account") : tr("Welcome back")}</h1>
        <p className="text-muted text-sm">
          {criando
            ? tr("Save your first reflection for free. No credit card required.")
            : tr("Sign in to continue your study.")}
        </p>
        <label
          className="field mt-5 gap-3 anim-fade-up"
          style={{ animationDelay: "0.24s" }}
        >
          <input
            type="email"
            name="email"
            required
            placeholder={tr("Email")}
            aria-label={tr("Email")}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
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
            name="password"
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

        {!criando && (
          <button
            type="button"
            onClick={esqueci}
            className="block ml-auto min-h-11 text-sm text-accent underline-offset-4 hover:underline"
          >
            {tr("Forgot my password")}
          </button>
        )}
        {criando && <Regras senha={senha} />}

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
          disabled={enviando}
          className={`action action-primary w-full anim-fade-up ${criando ? "mt-5" : "mt-1"}`}
          style={{ animationDelay: "0.36s" }}
        >
          {enviando ? tr("Please wait…") : criando ? tr("Create account") : tr("Sign in")}
        </button>
        {trackJourney && <GoogleSignIn disabled={enviando} signup={criando} />}
        <div className="mt-2 text-center text-sm text-muted">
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
        {trackJourney && <div className="sc-auth-legal"><LegalLinks newTab />{criando && <p className="text-muted text-xs">{tr("After creating your account, you can review the terms and choose your privacy settings, including optional email reminders.")}</p>}</div>}
        {!criando && <HomeScreen />}
      </form>
    </main>
  );
}

