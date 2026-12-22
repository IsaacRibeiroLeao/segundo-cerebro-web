"use client";

import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { useLanguage } from "./Language";
import { isSubscriptionPage, subscriptionFilters, type SubscriptionDetail, type SubscriptionFilter, type SubscriptionPage, type SubscriptionStage, type SubscriptionStatus } from "@/lib/admin-subscriptions";

const filters: Record<SubscriptionFilter, string> = {
  follow_up: "Needs follow-up", all: "All subscription attempts", pending: "Awaiting authorization",
  authorized: "Authorized, without active Pro", active: "Active Pro", paused: "Paused",
  cancelled: "Cancelled", failed: "Checkout failed", creating: "Preparing checkout",
};
const stages: Record<SubscriptionStage, [string, string]> = {
  active: ["Active Pro", "An approved payment is still valid."],
  preparing: ["Preparing checkout", "No completed checkout has been recorded yet."],
  failed: ["Checkout failed", "The payment link could not be created."],
  waiting_method: ["Awaiting payment method", "Checkout created; payment method has not been authorized."],
  awaiting_payment: ["Awaiting first charge", "Authorized subscription; no charge recorded for this attempt."],
  payment_pending: ["Charge awaiting confirmation", "The latest charge has not been approved."],
  payment_problem: ["Charge needs attention", "The latest charge was not approved or is no longer valid."],
  expired: ["Paid period ended", "An approved charge was recorded, but paid access has expired."],
  paused: ["Paused", "Subscription renewal is paused."],
  cancelled: ["Cancelled", "Subscription was cancelled."],
  unknown: ["Unclassified stage", "The recorded status needs review."],
};
const subscriptionLabels: Record<SubscriptionStatus, string> = {
  creating: "Preparing checkout", creation_failed: "Checkout failed", pending: "Awaiting authorization",
  authorized: "Authorized", paused: "Paused", cancelled: "Cancelled",
};
const paymentLabels: Record<string, string> = {
  approved: "Approved", pending: "Pending", in_process: "In review", authorized: "Authorized",
  in_mediation: "In mediation", rejected: "Rejected", refunded: "Refunded",
  charged_back: "Charged back", cancelled: "Cancelled", invalid_amount_or_refunded: "Invalid or refunded charge",
};

type Result = { key: string; data?: SubscriptionPage; error?: "denied" | "unavailable" };

export function AdminSubscriptionDetails({ token, revision }: { token: string; revision: number }) {
  const { tr, locale } = useLanguage();
  const [filter, setFilter] = useState<SubscriptionFilter>("follow_up");
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  // Never show data fetched under a different session, filter or refresh.
  const key = JSON.stringify([token, revision, filter, page, retry]);
  const current = result?.key === key ? result : null;
  const data = current?.data;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      let next: Result = { key, error: "unavailable" };
      try {
        const response = await fetch("/api/admin/subscriptions?v=2&filter=" + filter + "&page=" + page, {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: controller.signal,
        });
        const body = await response.json();
        if (response.ok && body.access === "granted" && isSubscriptionPage(body.details,2) &&
          body.details.filter === filter && body.details.page === page) next = { key, data: body.details };
        else if (response.status === 401 || response.status === 403) next = { key, error: "denied" };
      } catch { /* No personal information or provider errors are logged. */ }
      if (!controller.signal.aborted) {
        setResult(next);
      }
    }
    void load();
    return () => controller.abort();
  }, [key, token, filter, page]);

  const lastPage = Math.max(1, Math.ceil((data?.total ?? 0) / 20));
  const date = (value: string | null, fallback = "Not recorded") => value ? new Date(value).toLocaleString(locale, { dateStyle: "short", timeStyle: "short", timeZone: "America/Fortaleza" }) : tr(fallback);

  return <section className="panel admin-panel admin-contact-panel" aria-labelledby="admin-contacts-heading">
    <header className="admin-contact-heading">
      <div><h2 id="admin-contacts-heading">{tr("Subscription follow-up")}</h2>
        <p className="admin-caption">{tr("Latest attempt per account, with contact and payment stage.")}</p></div>
      <div className="admin-contact-lock"><Icon nome="cadeado" />{tr("Private contact data")}</div>
    </header>
    <div className="admin-contact-toolbar">
      <label><span>{tr("Filter by status")}</span><select className="field" value={filter} onChange={e => {
        setFilter(e.target.value as SubscriptionFilter); setPage(1);
      }}>{subscriptionFilters.map(f => <option key={f} value={f}>{tr(filters[f])}</option>)}</select></label>
      <div className="admin-contact-count">{data && <><strong>{data.total.toLocaleString(locale)}</strong> {tr(data.total === 1 ? "account" : "accounts")}</>}<small>{tr("All time")}</small></div>
    </div>
    {!current && <div className="admin-contact-empty" role="status">{tr("Loading subscription details…")}</div>}
    {current?.error === "denied" && <div className="admin-contact-empty" role="alert">{tr("Access restricted")}</div>}
    {current?.error === "unavailable" && <div className="admin-contact-empty" role="status"><p>{tr("Could not load subscription details.")}</p><button className="action action-outline" onClick={() => setRetry(v => v + 1)}>{tr("Try again")}</button></div>}
    {data && <>
      {data.rows.length ? <div className="admin-contact-list">{data.rows.map((row, index) =>
        <ContactRow key={JSON.stringify([data.as_of, page, index])} row={row} date={date} />
      )}</div> : <div className="admin-contact-empty"><p>{tr("No accounts match this filter.")}</p>{filter !== "all" && <button className="action action-outline" onClick={() => { setFilter("all"); setPage(1); }}>{tr("Show all attempts")}</button>}</div>}
      {(data.total > data.page_size || page > 1) && <div className="admin-contact-pagination">
        <button className="action action-outline" disabled={page <= 1} onClick={() => setPage(p => Math.min(p - 1, lastPage))}>{tr("Previous")}</button>
        <span>{tr("Page")} {page.toLocaleString(locale)} / {lastPage.toLocaleString(locale)}</span>
        <button className="action action-outline" disabled={page >= lastPage || page >= 50_000} onClick={() => setPage(p => p + 1)}>{tr("Next")}</button>
      </div>}
    </>}
    <div className="admin-contact-foot"><Icon nome="info" /><p>{tr("Stages reflect the last saved provider update, not a live payment query. A pending checkout is not a debt. The account email may be unverified.")}{data && <> · {tr("Updated")}: {date(data.as_of)} (UTC−3)</>}</p></div>
  </section>;
}

function ContactRow({ row, date }: { row: SubscriptionDetail; date: (value: string | null, fallback?: string) => string }) {
  const { tr, locale } = useLanguage();
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const [stage, description] = stages[row.stage];
  const tone = row.pro_active ? "green" : ["paused", "cancelled", "failed", "unknown"].includes(row.stage) ? "gray" : "amber";
  const payment = row.payment_status === null ? "No charge recorded" : Object.hasOwn(paymentLabels, row.payment_status) ? paymentLabels[row.payment_status] : "Other charge status";
  async function copyEmail() {
    if (!row.email) return;
    try { await navigator.clipboard.writeText(row.email); setCopy("copied"); }
    catch { setCopy("failed"); }
  }
  return <article className="admin-contact-row">
    <div className="admin-contact-identity">
      <div className="admin-contact-person"><div className="admin-avatar"><Icon nome="conta" /></div><div><span>{tr("Account email")}</span><strong>{row.email || tr("Email unavailable")}</strong></div></div>
      <div className="admin-contact-identity-actions">
        {row.email && <button type="button" className="admin-copy" onClick={copyEmail}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></svg>{tr(copy === "copied" ? "Copied" : "Copy email")}</button>}
        <span className={"admin-status " + (row.pro_active ? "green" : "gray")}>{tr(row.pro_active ? "Active Pro" : "Free plan")}</span>
      </div>
      {copy !== "idle" && <small className="admin-copy-feedback" role="status">{tr(copy === "failed" ? "Could not copy. Select the email manually." : "Email copied.")}</small>}
      <small>{row.attempts.toLocaleString(locale)} {tr(row.attempts === 1 ? "attempt" : "attempts")}</small>
    </div>
    <div className="admin-contact-stage">
      <span className={"admin-status " + tone}>{tr(stage)}</span>
      <p>{tr(description)}</p>
      {row.pro_active && <small>{tr("Subscription status")}: {tr(subscriptionLabels[row.subscription_status])}</small>}
    </div>
    <dl className="admin-contact-dates">
      {row.billing_cycle && row.amount_cents!==undefined && <div><dt>{tr("Billing cycle")}</dt><dd>{tr(row.billing_cycle==="annual"?"Annual":"Monthly")} · {new Intl.NumberFormat(locale,{style:"currency",currency:"BRL"}).format(row.amount_cents/100)}</dd></div>}
      <div><dt>{tr("Latest attempt")}</dt><dd>{date(row.initiated_at)}</dd></div>
      <div><dt>{tr("Provider update")}</dt><dd>{date(row.subscription_updated_at)}</dd></div>
      <div><dt>{tr("Latest charge for this attempt")}</dt><dd>{tr(payment)}{row.payment_updated_at && <small>{date(row.payment_updated_at)}</small>}</dd></div>
      {row.paid_until && <div><dt>{tr("Paid access until")}</dt><dd>{date(row.paid_until)}</dd></div>}
    </dl>
  </article>;
}
