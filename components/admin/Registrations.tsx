"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { useLanguage } from "@/components/Language";
import { isRegistrationPage, type RegistrationPage } from "@/lib/admin-registrations";

type Props = { token: string; revision: number; days: number };

export function Registrations(props: Props) {
  const { tr } = useLanguage();
  const [open, setOpen] = useState(false);
  return <section className="panel admin-panel admin-contact-panel admin-registrations">
    <h2>
      <button aria-expanded={open} aria-controls="registration-list" onClick={() => setOpen(!open)}>
        <Icon nome="conta" />{tr("Registered users")}
        <Icon nome="seta" />
      </button>
    </h2>
    <div hidden={!open} id="registration-list">
      {open && <Directory {...props} />}
    </div>
  </section>;
}

type Result = { key: string; data?: RegistrationPage; denied?: boolean };

function Directory({ token, days, revision }: Props) {
  const { tr, locale } = useLanguage();
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState(false);
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Result>();
  const search = query.trim();
  const range = period ? days : 0;
  const key = JSON.stringify([token, revision, search, range, page, retry]);
  const current = result?.key === key ? result : undefined;
  const data = current?.data;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      let next: Result = { key };
      try {
        const response = await fetch("/api/admin/registrations", {
          method: "POST", cache: "no-store", signal: controller.signal,
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ search, page, days: range }),
        });
        const body = await response.json();
        if (response.ok && isRegistrationPage(body)) next = { key, data: body };
        else if ([401, 403].includes(response.status)) next.denied = true;
      } catch { /* Do not log contact details. */ }
      if (!controller.signal.aborted) setResult(next);
    }
    const timer = setTimeout(load, search ? 300 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key, token, search, page, range]);

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / 20));
  const date = new Intl.DateTimeFormat(locale, { timeZone: "America/Fortaleza", dateStyle: "short", timeStyle: "short" });
  return <>
    <div className="registration-tools">
      <input className="field" type="search" autoComplete="off" maxLength={254}
        placeholder={tr("Search by name or email")} aria-label={tr("Search by name or email")}
        value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} />
      <select className="field" aria-label={tr("Registration period")} value={period ? "period" : "all"}
        onChange={e => { setPeriod(e.target.value === "period"); setPage(1); }}>
        <option value="all">{tr("All time")}</option>
        <option value="period">{tr("Last {days} days").replace("{days}", String(days))}</option>
      </select>
      <span role="status">{data ? data.total.toLocaleString(locale) + " " + tr(data.total === 1 ? "account" : "accounts") : !current && tr("Loading…")}</span>
    </div>
    {current && !data && <div className="admin-contact-empty" role="alert">
      <p>{tr(current.denied ? "Access restricted" : "Could not load registrations.")}</p>
      {!current.denied && <button className="action action-outline" onClick={() => setRetry(r => r + 1)}>{tr("Try again")}</button>}
    </div>}
    {data && <>
      {data.rows.length ? <ul className="registration-rows">
        {data.rows.map((row, i) => <li key={i}>
          <div><strong dir="auto">{row.name || tr("No name provided")}</strong>
            <span dir="ltr">{row.email || tr("Not recorded")}</span></div>
          <span className="registration-plan" data-pro={row.pro}>{row.pro ? "Pro" : tr("Free")}</span>
          <span>{tr("Notes")} <b>{row.notes.toLocaleString(locale)}</b></span>
          <time dateTime={row.registered_at}>{date.format(new Date(row.registered_at))}</time>
        </li>)}
      </ul> : <p className="admin-contact-empty">{tr("No accounts match this filter.")}</p>}
      {(pages > 1 || page > 1) && <div className="admin-contact-pagination">
        <button className="action action-outline" disabled={page <= 1} onClick={() => setPage(Math.min(pages, page - 1))}>{tr("Previous")}</button>
        <span>{tr("Page")} {page} / {pages}</span>
        <button className="action action-outline" disabled={page >= pages || page >= 50000} onClick={() => setPage(page + 1)}>{tr("Next")}</button>
      </div>}
    </>}
    <div className="admin-contact-foot"><Icon nome="cadeado" />{tr("Private contact data")} · {tr("Registration date")} (UTC−3)</div>
  </>;
}
