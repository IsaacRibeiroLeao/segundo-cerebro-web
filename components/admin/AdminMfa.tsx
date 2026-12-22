"use client";
import Link from "next/link";
import {useEffect,useState,type FormEvent} from "react";
import {useLanguage} from "@/components/Language";
import {Icon} from "@/components/Icon";
import {supabase} from "@/lib/supabase";
import {Brand,AdminIcon} from "./AdminChrome";
export function MfaPage({ onVerified }: { onVerified: () => void }) {
  const { tr } = useLanguage();
  const [factors, setFactors] = useState<{ id: string; name: string }[] | null>(null);
  const [factor, setFactor] = useState("");
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (!live) return;
      if (error || !data) {
        setError("Could not read your authentication factors.");
        return;
      }
      const totp = data.totp.filter(f => f.status === "verified").map(f => ({ id: f.id, name: f.friendly_name || "Authenticator" }));
      setFactors(totp);
      setFactor(totp[0]?.id ?? "");
      setError("");
    }).catch(() => { if (live) setError("Could not read your authentication factors."); });
    return () => { live = false; };
  }, [attempt]);

  async function enroll() {
    setBusy(true); setError("");
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp", issuer: "Second Brain", friendlyName: "Second Brain Admin",
      });
      if (error || !data || !data.totp.qr_code.startsWith("data:image/svg+xml;utf-8,")) throw new Error();
      setSetup({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
      setFactor(data.id);
    } catch { setError("Could not set up two-factor authentication. If you already use another factor, check your Supabase account settings."); }
    finally { setBusy(false); }
  }

  async function cancelSetup() {
    if (!setup) return;
    setBusy(true); setError("");
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: setup.id });
      if (error) throw error;
      setSetup(null); setFactor(""); setCode(""); setAttempt(v => v + 1);
    } catch { setError("Could not cancel this setup. Try again."); }
    finally { setBusy(false); }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (busy || !factor || !/^\d{6}$/.test(code)) return;
    setBusy(true); setError("");
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor, code });
      if (error) throw error;
      // Verification refreshes the authenticated session. The API still
      // checks the upgraded JWT, live session and allowlist before any data.
      setSetup(null); setCode(""); onVerified();
    } catch {
      setCode(""); setError("The code could not be verified. Check your authenticator and try again.");
    } finally { setBusy(false); }
  }

  return <main className="admin-mfa">
    <section className="admin-mfa-art">
      <Brand />
      <div className="admin-mfa-copy"><h1>{tr("Your dashboard. Your data, protected.")}</h1><p>{tr("Administration is available only to authorized accounts.")}</p></div>
    </section>
    <section className="admin-mfa-side">
      <Link className="admin-back" href="/"><AdminIcon name="back" />{tr("Return to Second Brain")}</Link>
      <div className="admin-mfa-card">
        <div className="admin-security-icon"><Icon nome="escudo" /></div>
        <h1>{tr(setup ? "Set up two-factor authentication" : "Two-step verification")}</h1>
        <p className="admin-caption">{tr(setup ? "Scan the QR code in your authenticator app and enter its six-digit code." : "Enter the six-digit code from your authenticator to access administration.")}</p>
        <div className="admin-auth-account"><div className="admin-avatar"><Icon nome="conta" /></div><div><strong>{tr("Administrative account")}</strong><small>{tr("Two-factor authentication required")}</small></div><Icon nome="cadeado" /></div>

        {factors === null && !error && <p role="status">{tr("Checking authentication factors…")}</p>}
        {!factors && error && <button className="action action-outline" onClick={() => { setError(""); setAttempt(v => v + 1); }}>{tr("Try again")}</button>}
        {factors?.length === 0 && !setup && <div className="admin-enroll">
          <p>{tr("Set up a verified authenticator before accessing the panel.")}</p>
          <button className="action action-primary" type="button" disabled={busy} onClick={enroll}>{tr("Set up authenticator")}</button>
        </div>}
        {setup && <div className="admin-enroll">
          {/* QR comes from Supabase Auth as an in-memory data URL; never upload
              or persist the enrollment secret, and never inject SVG markup. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="admin-qr" src={setup.qr} width={184} height={184} alt={tr("Authenticator setup QR code")} />
          <details><summary>{tr("Enter the setup key manually")}</summary><code className="admin-secret">{setup.secret}</code></details>
          <button type="button" className="action action-outline" disabled={busy} onClick={cancelSetup}>{tr("Cancel setup")}</button>
        </div>}
        {(setup || !!factors?.length) && <form onSubmit={verify}>
          {!setup && (factors?.length ?? 0) > 1 && <label className="admin-factor">{tr("Authenticator")}<select className="field" value={factor} onChange={e => { setFactor(e.target.value); setCode(""); }}>
            {factors?.map(f => <option key={f.id} value={f.id}>{tr(f.name)}</option>)}</select></label>}
          <label htmlFor="admin-code" className="admin-code-label">{tr("Authentication code")}</label>
          <div className="admin-code">
            <input id="admin-code" aria-label={tr("Authentication code")} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required disabled={busy} />
            <div className="admin-code-cells" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <span key={i} data-current={i === code.length}>{code[i] ?? "·"}</span>)}</div>
          </div>
          <button disabled={busy || code.length !== 6} type="submit" className="action action-primary admin-verify"><Icon nome="escudo" />{tr(busy ? "Verifying…" : "Verify and enter")}<Icon nome="avancar" /></button>
        </form>}
        {error && <p role="alert" className="notice admin-mfa-error">{tr(error)}</p>}
        <p className="admin-security-note"><Icon nome="cadeado" />{tr("The second factor is required to view administrative data.")}</p>
      </div>
      <span className="admin-auth-footer">Second Brain · {tr("Administrative access")}</span>
    </section>
  </main>;
}

