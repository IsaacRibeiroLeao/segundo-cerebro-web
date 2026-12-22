"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { AuthGate } from "./AuthGate";
import { Mark } from "./Mark";
import { AdminFeedback } from "./AdminFeedback";
import { AdminSubscriptionDetails } from "./AdminSubscriptionDetails";
import { Icon } from "./Icon";
import { AlternarTema } from "./AlternarTema";
import { useLanguage } from "./Language";
import { supabase } from "@/lib/supabase";
import { BILLING_PLANS, monthlyRevenue } from "@/lib/billing-plans";
import { isAdminStats, rate, type AdminStats } from "@/lib/admin-stats";

type View = "overview" | "users" | "subscriptions" | "feedback";
type Access = "granted" | "mfa_required" | "denied" | "unavailable";
type Result = { token: string; days: number; revision: number; access: Access; stats?: AdminStats };
type Glyph = "grid" | "users" | "card" | "crown" | "trend" | "money" | "back" | "feedback";

function AdminIcon({ name, size = 20 }: { name: Glyph; size?: number }) {
  const paths: Record<Glyph, ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.3" /><rect x="14" y="3" width="7" height="7" rx="1.3" /><rect x="3" y="14" width="7" height="7" rx="1.3" /><rect x="14" y="14" width="7" height="7" rx="1.3" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6" /><circle cx="9" cy="7" r="4" /></>,
    card: <><rect x="2.5" y="4.5" width="19" height="15" rx="2.5" /><path d="M3 10h18m-14 5h4" /></>,
    crown: <path d="m3 6 5 5 4-7 4 7 5-5-2 13H5L3 6Z" />,
    trend: <path d="m3 17 6-6 4 4 8-9m-6 0h6v6" />,
    money: <path d="M12 2v20m5-16H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
    feedback: <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 5h8m-8 4h5" />,
    back: <path d="M20 12H5m6-6-6 6 6 6" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.65" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function Brand() {
  return <Link href="/" className="admin-brand"><Mark /> Second Brain</Link>;
}

export function AdminPortal() {
  return <AuthGate>{session => <AdminSession key={session.user.id} session={session} />}</AuthGate>;
}

function AdminSession({ session }: { session: Session }) {
  const { tr } = useLanguage();
  const token = session.access_token;
  const [days, setDays] = useState(7);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [view, setView] = useState<View>("overview");
  const refresh = useCallback(() => setRevision(v => v + 1), []);
  const current = result?.token === token && result.days === days ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      let next: Result = { token, days, revision, access: "unavailable" };
      try {
        const response = await fetch("/api/admin?days=" + days, {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: controller.signal,
        });
        const body = await response.json();
        if (response.ok && body.access === "granted" && isAdminStats(body.stats)) {
          next = { ...next, access: "granted", stats: body.stats };
        } else if (response.status === 403 && body.access === "mfa_required") {
          next = { ...next, access: "mfa_required" };
        } else if (response.status === 401 || response.status === 403) {
          next = { ...next, access: "denied" };
        }
      } catch {
        // Do not expose provider/DB errors, credentials or stale stats.
      }
      if (!controller.signal.aborted) setResult(next);
    }
    void load();
    return () => controller.abort();
  }, [token, days, revision]);

  useEffect(() => {
    if (current?.access !== "granted") return;
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    const timer = window.setInterval(onVisible, 60_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [current?.access, refresh]);

  if (!current) return <AccessPage heading={tr("Checking administrative access…")} icon="escudo" />;
  if (current.access === "mfa_required") return <MfaPage onVerified={refresh} />;
  if (current.access === "denied") return (
    <AccessPage heading={tr("Access restricted")} icon="cadeado">
      <p>{tr("This area is available only to authorized administrators.")}</p>
      <Link className="action action-primary" href="/">{tr("Return to Second Brain")}</Link>
    </AccessPage>
  );
  if (current.access !== "granted" || !current.stats) return (
    <AccessPage heading={tr("Administration unavailable")} icon="info">
      <p>{tr("Access could not be verified. Try again in a moment.")}</p>
      <button className="action action-primary" onClick={refresh}>{tr("Try again")}</button>
      <Link href="/" className="action action-outline">{tr("Return to Second Brain")}</Link>
    </AccessPage>
  );
  return <Dashboard stats={current.stats} view={view} setView={setView} days={days} setDays={setDays}
    refresh={refresh} refreshing={current.revision !== revision} token={token} revision={revision} />;
}

function AccessPage({ heading, icon, children }: { heading: string; icon: "escudo" | "cadeado" | "info"; children?: ReactNode }) {
  return <main className="admin-access"><Brand /><section className="panel admin-access-card">
    <div className="admin-security-icon"><Icon nome={icon} /></div>
    <h1>{heading}</h1>{children}
  </section></main>;
}

function MfaPage({ onVerified }: { onVerified: () => void }) {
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

function Dashboard({ stats: s, view, setView, days, setDays, refresh, refreshing, token, revision }: {
  stats: AdminStats; view: View; setView: (v: View) => void;
  days: number; setDays: (n: number) => void; refresh: () => void; refreshing: boolean; token: string; revision: number;
}) {
  const { tr, locale } = useLanguage();
  const number = (n: number) => n.toLocaleString(locale);
  const percent = (n: number, d: number) => rate(n, d).toLocaleString(locale, { maximumFractionDigits: 1 }) + "%";
  const money = (n: number) => n.toLocaleString(locale, { style: "currency", currency: "BRL" });
  const nav: { key: View; name: string; icon: Glyph }[] = [
    { key: "overview", name: "Overview", icon: "grid" },
    { key: "users", name: "Registrations", icon: "users" },
    { key: "subscriptions", name: "Subscriptions", icon: "card" },
    { key: "feedback", name: "Feedback & support", icon: "feedback" },
  ];
  const navItems = () => nav.map(n => <button className="admin-nav-item" key={n.key} aria-current={view === n.key ? "page" : undefined}
    onClick={() => { setView(n.key); window.scrollTo({ top: 0, behavior: "instant" }); }}><AdminIcon name={n.icon} /><span>{tr(n.name)}</span></button>);
  const title = nav.find(n => n.key === view)!.name;
  const description = view === "overview"
    ? "Track the growth and subscriptions of your Second Brain."
    : view === "users"
      ? "Track people arriving and starting to use the app."
      : view === "feedback" ? "Review suggestions, bugs and support requests." : "Track conversion, confirmed payments and active subscriptions.";
  const free = s.total_users - s.pro_active;
  const metric = (label: string, value: string, glyph: Glyph, subtitle: string, tone?: "green" | "amber", onClick?: () => void) =>
    <Kpi label={tr(label)} value={value} glyph={glyph} subtitle={subtitle} tone={tone} onClick={onClick} />;
  const signupToday = "+" + number(s.new_today) + " " + tr(s.new_today === 1 ? "registration today" : "registrations today");

  return <div className="admin-shell">
    <header className="admin-mobile-head"><Brand /><span className="admin-secured"><Icon nome="escudo" />Admin</span></header>
    <aside className="admin-rail"><Brand />
      <div className="admin-nav-group"><p>{tr("Administration")}</p><nav aria-label={tr("Administration")}>{navItems()}</nav></div>
      <div className="admin-nav-group"><p>{tr("Application")}</p><Link className="admin-nav-item" href="/"><AdminIcon name="back" />{tr("Return to Second Brain")}</Link></div>
      <div className="admin-rail-foot"><div className="admin-secure-box"><Icon nome="escudo" />{tr("Access protected by 2FA")}</div><div className="admin-account"><div className="admin-avatar"><Icon nome="conta" /></div><div><strong>{tr("Administrator")}</strong><small>{tr("Protected session")}</small></div></div></div>
    </aside>
    <main className="admin-main">
      <div className="admin-topline"><span>{tr("Administration")} <Icon nome="seta" /> <b>{tr(title)}</b></span><div><span className="admin-secured"><Icon nome="escudo" />{tr("Protected session")}</span><AlternarTema /></div></div>
      <header className="admin-heading">
        <div><h1>{tr(title)}</h1><p>{tr(description)}</p></div>
        <div className="admin-actions">
          <label className="admin-period"><Icon nome="calendario" /><select aria-label={tr("Period")} value={days} onChange={e => setDays(Number(e.target.value))}>
            {[7, 30, 90].map(n => <option key={n} value={n}>{n} {tr("days")}</option>)}
          </select></label>
          <button className="action action-primary" onClick={refresh} disabled={refreshing}><Icon nome="refazer" className={refreshing ? "animate-spin" : ""} />{tr("Refresh")}</button>
        </div>
      </header>
      {view === "overview" && <>
        <div className="admin-kpi-grid">
          {metric("Registered users", number(s.total_users), "users", signupToday, "green")}
          {metric("Active Pro", number(s.pro_active), "crown", tr("Confirmed payment"))}
          {metric("Subscriptions initiated", number(s.started), "card", number(s.pending) + " " + tr("awaiting confirmation"), "amber", () => { setView("subscriptions"); window.scrollTo({ top: 0, behavior: "instant" }); })}
          {metric("Conversion to Pro", percent(s.pro_active,s.total_users), "trend", number(s.pro_active) + " / " + number(s.total_users) + " " + tr("users"))}
        </div>
        {s.journey && <PublicJourney stats={s} />}
        <LoginVisits stats={s} />
        <div className="admin-two">
          <GrowthChart stats={s} title={tr("New accounts")} />
          <Donut title={tr("Plan distribution")} subtitle={tr("Current user access")} total={s.total_users}
            first={free} firstLabel={tr("Free plan")} secondLabel="Second Brain Pro" locale={locale} />
        </div>
        <section className="panel admin-panel">
          <h2>{tr("Subscription funnel")}</h2><p className="admin-caption">{tr("From registration to active paid access.")}</p>
          <div className="admin-funnel">
            {[["Registered users", s.total_users], ["Subscriptions initiated", s.started], ["Active Pro", s.pro_active]].map(([label, value], i) =>
              <div className="admin-funnel-unit" key={label.toString()}>{i > 0 && <Icon nome="seta" className="admin-funnel-arrow" />}<div className="admin-step"><div><span>{tr(label as string)}</span><strong>{number(value as number)}</strong></div>
              <div className="admin-meter"><div className={i === 1 ? "amber" : ""} style={{ width: rate(value as number, s.total_users) + "%" }} /></div></div></div>)}
          </div>
          <p className="admin-note"><Icon nome="info" />{tr("Paid access is counted only when an approved payment is still valid.")}</p>
        </section>
      </>}
      {view === "users" && <>
        <div className="admin-kpi-grid">
          {metric("Identified accounts", number(s.total_users), "users", tr("All time"))}
          {metric("New today", number(s.new_today), "trend", number(s.new_period) + " " + tr("in the selected period"), "green")}
          {metric("Users with notes", number(s.users_with_notes), "users", tr("Already created a note"))}
          {metric("Without active Pro", number(free), "crown", tr("Free plan"))}
        </div>
        <LoginVisits stats={s} />
        <div className="admin-two"><GrowthChart stats={s} title={tr("Registration growth")} />
          <Donut title={tr("Initial engagement")} subtitle={tr("Users who have created a note")} total={s.total_users}
            first={s.users_with_notes} firstLabel={tr("With notes")} secondLabel={tr("Without notes")} locale={locale} engagement />
        </div>
        <section className="panel admin-table-card"><div className="admin-table-head"><h2>{tr("User summary")}</h2><p className="admin-caption">{tr("Aggregate data, without disclosing emails or notes.")}</p></div>
          <table className="admin-table"><thead><tr><th>{tr("Group")}</th><th>{tr("Count")}</th><th>{tr("Proportion")}</th></tr></thead><tbody>
            {[[tr("Identified accounts"),s.total_users],[tr("Users with notes"),s.users_with_notes],[tr("Active Pro"),s.pro_active]].map(([label,n]) => <tr key={label}><td>{label}</td><td>{number(n as number)}</td><td>{percent(n as number,s.total_users)}</td></tr>)}
          </tbody></table>
        </section>
      </>}
      {view === "subscriptions" && <>
        <div className="admin-kpi-grid">
          {metric("Active Pro", number(s.pro_active), "crown", tr("Confirmed payment"))}
          {metric("Awaiting confirmation", number(s.pending), "card", tr("Without active Pro"), "amber")}
          {metric("Conversion to Pro", percent(s.pro_active,s.total_users), "trend", number(s.pro_active) + " / " + number(s.total_users) + " " + tr("users"))}
          {metric("Estimated monthly revenue", money(monthlyRevenue(s.renewing_monthly??s.renewing,s.renewing_annual??0)), "money", tr("Monthly recurring revenue"))}
        </div>
        <AdminSubscriptionDetails token={token} revision={revision} />
        <div className="admin-summary">
          <section className="panel admin-panel"><h2>{tr("Estimated monthly recurring revenue")}</h2><p className="admin-caption">{tr("Monthly recurring revenue includes annual renewals divided by 12. This is an estimate, not cash received.")}</p>
            <div className="admin-large-value">{money(monthlyRevenue(s.renewing_monthly??s.renewing,s.renewing_annual??0))}</div>
            <div className="admin-rate"><span>{tr("Monthly Pro plan price")}</span><strong>{money(BILLING_PLANS.monthly.amountCents/100)}</strong></div>
            <div className="admin-rate"><span>{tr("Annual Pro plan price")}</span><strong>{money(BILLING_PLANS.annual.amountCents/100)}</strong></div>
            <div className="admin-rate"><span>{tr("Monthly Pro subscribers")}</span><strong>{number(s.pro_monthly??s.pro_active)}</strong></div>
            <div className="admin-rate"><span>{tr("Annual Pro subscribers")}</span><strong>{number(s.pro_annual??0)}</strong></div>
            <div className="admin-rate"><span>{tr("Monthly renewals")}</span><strong>{number(s.renewing_monthly??s.renewing)}</strong></div>
            <div className="admin-rate"><span>{tr("Annual renewals")}</span><strong>{number(s.renewing_annual??0)}</strong></div>
            <div className="admin-rate"><span>{tr("Authorized renewals with active access")}</span><strong>{number(s.renewing)}</strong></div>
          </section>
          <section className="panel admin-panel"><h2>{tr("Subscription conversion")}</h2><p className="admin-caption">{tr("Active Pro accounts among all identified accounts.")}</p><div className="admin-large-value">{percent(s.pro_active,s.total_users)}</div><div className="admin-meter"><div style={{ width: rate(s.pro_active,s.total_users) + "%" }} /></div>
            <div className="admin-rate"><span>{tr("Subscriptions initiated")}</span><strong>{number(s.started)}</strong></div>
            <div className="admin-rate"><span>{tr("First approved charges in the period")}</span><strong>{number(s.first_approved_period)}</strong></div>
          </section>
        </div>
        <section className="panel admin-table-card"><div className="admin-table-head"><h2>{tr("Subscription status")}</h2><p className="admin-caption">{tr("Current status by account; paid access takes priority.")}</p></div>
          <table className="admin-table"><thead><tr><th>{tr("Status")}</th><th>{tr("Users")}</th><th>{tr("Access")}</th></tr></thead><tbody>
            {[
              { label: "Awaiting confirmation", n:s.pending, color:"amber", access:"Free plan" },
              { label: "Active Pro", n:s.pro_active, color:"green", access:"Pro access" },
              { label: "Paused", n:s.paused, color:"gray", access:"Free plan" },
              { label: "Cancelled", n:s.cancelled, color:"gray", access:"Free plan" },
              { label: "Checkout failed", n:s.failed, color:"gray", access:"Free plan" },
            ].map(row => <tr key={row.label}><td><span className={"admin-status " + row.color}>{tr(row.label)}</span></td><td>{number(row.n)}</td><td>{tr(row.access)}</td></tr>)}
          </tbody></table><p className="admin-table-note"><Icon nome="cadeado" />{tr("No card details, documents or payment credentials are displayed.")}</p>
        </section>
      </>}
      {view === "feedback" && <AdminFeedback revision={revision} />}
      <footer className="admin-footer">
        <p>{tr("Updated")}: {new Date(s.as_of).toLocaleString(locale, { timeZone: "America/Fortaleza", dateStyle: "short", timeStyle: "short" })} · UTC−3</p>
        <p>{tr("Registrations reflect app entry; legacy linked accounts use the Auth creation date. First approved charges use the recorded provider update date, which may change on reconciliation.")}</p>
      </footer>
    </main>
    <nav className="admin-bottom" aria-label={tr("Administration")}>{navItems()}<Link className="admin-nav-item" href="/"><AdminIcon name="back" /><span>{tr("Back")}</span></Link></nav>
  </div>;
}

function PublicJourney({ stats }: { stats: AdminStats }) {
  const { tr, locale } = useLanguage();
  const j = stats.journey;
  if (!j) return null;
  const n = (value: number) => value.toLocaleString(locale);
  const d = (value: string) => new Date(value + "T12:00:00Z").toLocaleDateString(locale, { dateStyle: "short", timeZone: "America/Fortaleza" });
  const steps = [
    { name: "Presentation views", value: j.landing_view, example: "Public page views" },
    { name: "Demo opened", value: j.demo_open, example: "Opened the sample" },
    { name: "Connections explored", value: j.demo_result, example: "Revealed the example result" },
    { name: "Registration opened", value: j.signup_open, example: "Opened the account form" },
    { name: "Registration submitted", value: j.signup_submit, example: "Registration attempts" },
    { name: "First app entry", value: j.registered, example: "New identified accounts" },
    { name: "First reflection saved", value: j.first_note, example: "Accounts with first saved note in the period" },
  ];
  const max = Math.max(1, ...steps.map(step => step.value));
  return <section className="panel admin-panel admin-journey">
    <div className="admin-chart-head"><div><h2>{tr("Visitor journey")}</h2><p className="admin-caption">{tr("From the public presentation to the first reflection.")}</p></div><span className="admin-chart-period">{d(j.start)} – {d(stats.today)}</span></div>
    <div className="admin-journey-steps">{steps.map((step, i) => <div className="admin-journey-step" key={step.name}>
      <div><strong>{tr(step.name)}</strong><small>{tr(step.example)}</small></div>
      <div className="admin-journey-track"><span style={{width:step.value ? rate(step.value,max)+"%" : "0%"}} data-account={i >= 5} /></div>
      <b>{n(step.value)}</b>
    </div>)}</div>
    <p className="admin-note"><Icon nome="info" />{tr("Counts start on")} {d(j.since)}. {tr("Public events can repeat and are not unique visitors. Account milestones are separate counts, not a tracked cohort. Existing accounts can skip the presentation or demo.")}</p>
  </section>;
}

function LoginVisits({ stats }: { stats: AdminStats }) {
  const { tr, locale } = useLanguage();
  const v = stats.login_visits;
  const n = (value: number) => value.toLocaleString(locale);
  const d = (value: string) => new Date(value + "T12:00:00Z").toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "America/Fortaleza" });
  const max = Math.max(1, ...v.series.map(row => row.visits));
  return <section className="panel admin-panel admin-login-visits">
    <div className="admin-chart-head"><div><h2>{tr("Login screen visits")}</h2>
      <p className="admin-caption">{tr("Views of the public login screen, before signing in.")}</p></div><div className="admin-kpi-icon"><Icon nome="globo" /></div></div>
    <div className="admin-login-counts">
      {[[tr("Total since tracking began"), v.total], [tr("Today"), v.today], [tr("In the period"), v.period]].map(([label, value]) => <div key={label.toString()}><span>{label}</span><strong>{n(value as number)}</strong></div>)}
    </div>
    <div className="admin-login-plot" role="img" aria-label={tr("Daily login visits") + ": " + v.series.map(row => d(row.date) + ": " + n(row.visits)).join("; ")}>
      {v.series.map(row => <div key={row.date} className="admin-login-bar" title={d(row.date) + " · " + n(row.visits)} style={{height: row.visits ? rate(row.visits, max) + "%" : "2px"}} />)}
    </div>
    <div className="admin-login-dates"><span>{v.series[0] ? d(v.series[0].date) : d(v.since)}</span><span>{v.series.length > 1 ? d(v.series[v.series.length - 1].date) : ""}</span></div>
    <p className="admin-note"><Icon nome="info" />{tr("Tracking began on")} {d(v.since)}. {tr("Each visible login screen load counts; repeat visits may be included. These are not unique visitors.")}</p>
  </section>;
}

function Kpi({ label, value, glyph, subtitle, tone, onClick }: { label: string; value: string; glyph: Glyph; subtitle: string; tone?: string; onClick?: () => void }) {
  const { tr } = useLanguage();
  return <section className="panel admin-kpi"><div className="admin-kpi-head"><span>{label}</span><div className={"admin-kpi-icon " + (tone ?? "")}><AdminIcon name={glyph} /></div></div>
    <strong className="admin-kpi-value">{value}</strong><span className={"admin-kpi-sub " + (tone ?? "")}>{subtitle}</span>{onClick && <button className="admin-kpi-link" onClick={onClick}>{tr("View accounts")} <Icon nome="avancar" /></button>}</section>;
}

function GrowthChart({ stats, title }: { stats: AdminStats; title: string }) {
  const { tr, locale } = useLanguage();
  const max = Math.max(2, Math.ceil(Math.max(...stats.series.flatMap(x => [x.registrations, x.first_approved])) / 2) * 2);
  const formatDay = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "America/Fortaleza" });
  const stride = Math.ceil(stats.series.length / 6);
  const chartDescription = stats.series.map(row => formatDay(row.date) + ": " + row.registrations + " / " + row.first_approved).join("; ");
  return <section className="panel admin-panel admin-growth">
    <div className="admin-chart-head"><div><h2>{title}</h2><p className="admin-caption">{tr("Identified accounts and first approved charges by day.")}</p></div><span className="admin-chart-period">{stats.days} {tr("days")}</span></div>
    <div className="admin-legend"><span><i />{tr("Registrations")}</span><span><i className="sage" />{tr("First approved charges")}</span></div>
    <div className="admin-chart" role="img" aria-label={title + ". " + chartDescription}>
      <div className="admin-chart-axis"><span>{max}</span><span>{max/2}</span><span>0</span></div>
      <div className="admin-chart-plot" data-dense={stats.days === 90}>
        {stats.series.map(row => <div key={row.date} className="admin-bar-group" title={formatDay(row.date) + " · " + tr("Registrations") + ": " + row.registrations + " · " + tr("First approved charges") + ": " + row.first_approved}>
          <div className="admin-bar" style={{ height: row.registrations ? rate(row.registrations, max) + "%" : "2px" }} />
          <div className="admin-bar sage" style={{ height: row.first_approved ? rate(row.first_approved, max) + "%" : "2px" }} />
        </div>)}
      </div>
      <div className="admin-chart-labels">{stats.series.filter((_,i) => i % stride === 0 || i === stats.series.length-1).map(row => <span key={row.date}>{formatDay(row.date)}</span>)}</div>
    </div>
    <div className="admin-chart-total"><span>{tr("In the period")}</span><strong>{stats.new_period} {tr("registrations")}</strong><strong>{stats.first_approved_period} {tr("first approved charges")}</strong></div>
  </section>;
}

function Donut({ title, subtitle, total, first, firstLabel, secondLabel, locale, engagement }: {
  title: string; subtitle: string; total: number; first: number; firstLabel: string; secondLabel: string; locale: string; engagement?: boolean;
}) {
  const { tr } = useLanguage();
  const p = rate(first,total);
  const pct = (n: number) => rate(n,total).toLocaleString(locale, {maximumFractionDigits:1}) + "%";
  return <section className="panel admin-panel"><h2>{title}</h2><p className="admin-caption">{subtitle}</p>
    <div className="admin-donut" style={{ background: total === 0 ? "var(--line)" : "conic-gradient(" + (engagement ? "var(--accent)" : "var(--admin-sage)") + " 0% " + p + "%, " + (engagement ? "var(--admin-sage)" : "var(--accent)") + " " + p + "% 100%)" }}
      role="img" aria-label={firstLabel + ": " + first + ", " + secondLabel + ": " + (total-first)}>
      <div><strong>{engagement ? pct(first) : total.toLocaleString(locale)}</strong><small>{tr(engagement ? "with notes" : "users")}</small></div>
    </div>
    <div className="admin-distribution"><div><span><i className={engagement ? "" : "sage"} />{firstLabel}</span><strong>{first.toLocaleString(locale)} · {pct(first)}</strong></div>
      <div><span><i className={engagement ? "sage" : ""} />{secondLabel}</span><strong>{(total-first).toLocaleString(locale)} · {pct(total-first)}</strong></div></div>
  </section>;
}
