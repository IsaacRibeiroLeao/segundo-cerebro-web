"use client";

import { useContext, useEffect, useState } from "react";
import { Conta } from "./Conta";
import { useLanguage } from "./Language";
import { supabase } from "@/lib/supabase";
import { dismissInvitation, invitationDismissed, REMINDER_DETAIL, REMINDER_LABEL, type ReminderAction, type ReminderLocale } from "@/lib/email-preference";

export async function reminderPreference(action: ReminderAction, locale: ReminderLocale): Promise<boolean> {
  const { data, error } = await supabase.rpc("sc_email_preference", { p_action: action, p_locale: locale });
  if (error || typeof data !== "boolean") throw new Error("Could not save your choices. Please try again.");
  return data;
}
export function EmailReminderSettings() {
  const account = useContext(Conta);
  const { tr, locale } = useLanguage();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    void reminderPreference("read", locale).then(value => { if (live) { setEnabled(value); setError(false); } }, () => { if (live) setError(true); });
    return () => { live = false; };
  }, [account, locale, retry]);
  async function change(next: boolean) {
    if (busy) return;
    setBusy(true); setError(false); setSaved(false);
    try {
      const actual = await reminderPreference(next ? "enable" : "disable", locale);
      if (actual !== next) throw new Error();
      setEnabled(actual); setSaved(true); dismissInvitation(account);
      window.dispatchEvent(new Event("sc-reminder-preference-changed"));
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <div className="sc-consent-box">
    <h3>{tr("Email reminders (optional)")}</h3>
    <label><input type="checkbox" checked={enabled === true} disabled={enabled === null || busy} onChange={e => void change(e.target.checked)} /><span>{tr(REMINDER_LABEL)}</span></label>
    <p className="text-muted text-xs">{tr(REMINDER_DETAIL)}</p>
    {error && <p role="alert" className="notice">{tr("Could not save your choices. Please try again.")} {enabled === null && <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>{tr("Try again")}</button>}</p>}
    {saved && <p role="status" className="sc-feedback-success">{tr("Privacy choices saved.")}</p>}
  </div>;
}

// Read the server preference on login / navigation. Never enable from a visit.
export function EmailReminderInvitation({ show, path }: { show: boolean; path: string }) {
  const account = useContext(Conta);
  const { tr, locale } = useLanguage();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    async function refresh() {
      try {
        // The database updates activity only for an already authorized address.
        const enabled = await reminderPreference("visit", locale);
        if (live) setVisible(show && !enabled && !invitationDismissed(account));
      } catch { if (live) setVisible(false); }
    }
    function onReturn() {
      if (document.visibilityState === "visible") void refresh();
    }
    onReturn();
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("sc-reminder-preference-changed", refresh);
    return () => { live = false; document.removeEventListener("visibilitychange", onReturn); window.removeEventListener("sc-reminder-preference-changed", refresh); };
  }, [account, locale, show, path]);
  function dismiss() { dismissInvitation(account); setVisible(false); }
  async function enable() {
    setBusy(true); setError(false);
    try {
      const actual = await reminderPreference("enable", locale);
      if (!actual) throw new Error();
      dismiss();
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  if (!show || !visible) return null;
  return <section className="panel mb-4 p-4" aria-label={tr("Email reminders (optional)")}>
    <h2 className="font-semibold">{tr("Stay connected to your study")}</h2>
    <p className="mt-1 text-sm text-muted">{tr(REMINDER_LABEL)} {tr(REMINDER_DETAIL)}</p>
    {error && <p role="alert" className="notice mt-2">{tr("Could not save your choices. Please try again.")}</p>}
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" disabled={busy} className="action action-primary" onClick={() => void enable()}>{tr("Enable email reminders")}</button>
      <button type="button" disabled={busy} className="action action-outline" onClick={dismiss}>{tr("Not now")}</button>
    </div>
  </section>;
}
