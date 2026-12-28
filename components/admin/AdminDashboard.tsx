"use client";
import {DailyActivityPanel} from "./DailyActivityPanel";
import { Registrations } from "./Registrations";
import Link from "next/link";
import {useLanguage} from "@/components/Language";
import {Icon} from "@/components/Icon";
import {AlternarTema} from "@/components/AlternarTema";
import {AdminSubscriptionDetails} from "@/components/AdminSubscriptionDetails";
import {AdminFeedback} from "@/components/AdminFeedback";
import {BILLING_PLANS,monthlyRevenue} from "@/lib/billing-plans";
import {rate,type AdminStats} from "@/lib/admin-stats";
import {AdminIcon,Brand,type Glyph} from "./AdminChrome";
export type View = "overview" | "users" | "subscriptions" | "feedback";
export function Dashboard({ stats: s, view, setView, days, setDays, refresh, refreshing, token, revision }: {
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
        <DailyActivityPanel activity={s.activity} />
        {s.invites && <section className="panel admin-panel">
          <h2>{tr("Invite a friend")}</h2>
          <div className="admin-kpi-grid">
            {metric("Invited accounts", number(s.invites.referrals), "users", tr("All time"))}
            {metric("Reached three notes", number(s.invites.qualified), "trend", tr("All time"))}
            {metric("Paid invite rewards", number(s.invites.paid), "card", tr("All time"))}
            {metric("Bonus tokens issued", number(s.invites.tokens_issued), "crown", tr("All time"))}
          </div>
        </section>}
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
        <Registrations token={token} revision={revision} days={days} />
        {s.journey && <PublicJourney stats={s} />}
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
          {metric("Estimated monthly revenue", money(monthlyRevenue(s.renewing_monthly??s.renewing,s.renewing_annual??0,s.renewing_launch??0)), "money", tr("Monthly recurring revenue"))}
        </div>
        <AdminSubscriptionDetails token={token} revision={revision} />
        <div className="admin-summary">
          <section className="panel admin-panel"><h2>{tr("Estimated monthly recurring revenue")}</h2><p className="admin-caption">{tr("Monthly recurring revenue includes annual renewals divided by 12. This is an estimate, not cash received.")}</p>
            <div className="admin-large-value">{money(monthlyRevenue(s.renewing_monthly??s.renewing,s.renewing_annual??0,s.renewing_launch??0))}</div>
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
    {j.detail && <div className="admin-journey-detail">
      <div><h3>{tr("Registration friction")}</h3><p className="admin-caption">{tr("Detailed events tracked since")} {d(j.detail.since)}.</p></div>
      <div className="admin-journey-detail-grid">
        {([
          ["Create account pressed",j.detail.signup_attempt],
          ["Invalid email",j.detail.signup_email_invalid],
          ["Password does not meet requirements",j.detail.signup_password_invalid],
          ["Registration service errors",j.detail.signup_provider_error],
          ["No session after registration",j.detail.signup_confirmation_pending],
          ["Returned or switched to login",j.detail.signup_back],
          ["Google registration started",j.detail.google_signup_start],
          ["Google login started",j.detail.google_login_start],
          ["Google sign-in failures",j.detail.google_auth_failed],
        ] as const).map(([label,value])=><div className="admin-rate" key={label}><span>{tr(label)}</span><strong>{n(value)}</strong></div>)}
      </div>
      <div className="admin-rate"><span>{tr("New accounts that accepted current terms")}</span><strong>{n(j.detail.terms_accepted)} / {n(j.registered)}</strong></div>
      <p className="admin-note"><Icon nome="info"/>{tr("These are separate counts, not individual abandonment records. Exits are explicit back actions; other departures may not be recorded.")}</p>
    </div>}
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
