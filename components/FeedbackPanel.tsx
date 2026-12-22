"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "./Language";
import { SUPPORT_EMAIL } from "@/lib/legal";
import { Icon } from "./Icon";
import { supabase } from "@/lib/supabase";
import { kinds, kindLabel, statusLabel, validFeedback, type FeedbackKind, type FeedbackSummary } from "@/lib/feedback";

export function FeedbackPanel() {
  const { tr, locale } = useLanguage();
  const [kind, setKind] = useState<FeedbackKind>("suggestion");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<FeedbackSummary[] | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [revision, setRevision] = useState(0);
  const intent = useRef<{ key: string; content: string } | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    let live = true;
    void supabase.rpc("sc_my_feedback").then(({ data, error }) => {
      if (!live) return;
      if (error || !Array.isArray(data)) setHistoryError(true);
      else { setHistory(data); setHistoryError(false); }
    }, () => { if (live) setHistoryError(true); });
    return () => { live = false; };
  }, [revision]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current || !validFeedback(subject,message)) return;
    sending.current = true; setBusy(true); setError(""); setSuccess(false);
    try {
      const content = JSON.stringify([kind,subject.trim(),message.trim(),contact]);
      if (intent.current?.content !== content) intent.current = { key: crypto.randomUUID(), content };
      const { data, error } = await supabase.rpc("sc_submit_feedback", {
        p_request_id: intent.current.key, p_kind: kind,
        p_subject: subject.trim(), p_message: message.trim(), p_allow_contact: contact,
      });
      if (error?.code === "54000") { setError("Daily report limit reached. Try again tomorrow."); return; }
      if (error || typeof data !== "string") throw new Error();
      intent.current = null;
      setSubject(""); setMessage(""); setContact(false); setSuccess(true); setRevision(n=>n+1);
    } catch { setError("Could not send your report. Please try again."); }
    finally { sending.current=false; setBusy(false); }
  }

  return <div className="sc-feedback-layout">
    <form className="panel sc-feedback-form" onSubmit={submit}>
      <div className="sc-feedback-heading"><span className="sc-feedback-symbol"><Icon nome="conversar" /></span>
        <div><h2>{tr("Help us improve Second Brain")}</h2><p className="text-muted text-sm">{tr("We are in beta. Your feedback helps us make the app better.")}</p></div>
      </div>
      <fieldset disabled={busy} className="sc-feedback-fields">
        <label>{tr("What would you like to send?")}<select className="field" value={kind} onChange={e=>setKind(e.target.value as FeedbackKind)}>
          {kinds.map(k=><option key={k} value={k}>{tr(kindLabel[k])}</option>)}
        </select></label>
        <label>{tr("Subject")}<input className="field" value={subject} onChange={e=>setSubject(e.target.value)} minLength={3} maxLength={100} required placeholder={tr("Summarize in a few words")} /></label>
        <label>{tr("Description")}<textarea className="field" value={message} onChange={e=>setMessage(e.target.value)} minLength={10} maxLength={2000} required rows={5}
          placeholder={tr(kind==="bug"?"What happened? What did you expect to happen?":"Tell us how we can help or improve.")}/><small className="text-muted self-end">{message.length}/2000</small></label>
        <p className="sc-feedback-notice"><Icon nome="cadeado" />{tr("Your message goes to the app's administrators. Do not include passwords, payment details, private reflections or sensitive information.")}</p>
        <label className="sc-feedback-check"><input type="checkbox" checked={contact} onChange={e=>setContact(e.target.checked)}/><span>{tr("Allow the team to contact me at my account email about this report.")}</span></label>
      </fieldset>
      <p className="text-xs text-muted">{tr("You can also contact support by email:")} <a className="underline" href={"mailto:"+SUPPORT_EMAIL}>{SUPPORT_EMAIL}</a></p>
      {error && <p className="notice" role="alert">{tr(error)}</p>}
      {success && <p className="sc-feedback-success" role="status"><Icon nome="check"/>{tr("Report received. Thank you for helping us improve!")}</p>}
      <button className="action action-primary" disabled={busy || !validFeedback(subject,message)}>{tr(busy?"Sending…":"Send report")}<Icon nome="avancar"/></button>
    </form>
    <section className="panel sc-feedback-history">
      <h2>{tr("My reports")}</h2><p className="text-muted text-sm">{tr("Follow the status of your latest reports.")}</p>
      {historyError ? <p role="alert">{tr("Could not load reports.")} <button className="underline" onClick={()=>setRevision(n=>n+1)}>{tr("Try again")}</button></p>
        : history===null ? <p role="status">{tr("Loading…")}</p>
        : !history.length ? <p className="sc-feedback-empty">{tr("You haven't sent any reports yet.")}</p>
        : <ul>{history.map(r=><li key={r.id}><div><small>{tr(kindLabel[r.kind])} · {new Date(r.created_at).toLocaleDateString(locale)}</small><strong>{r.subject}</strong></div><span className={"sc-feedback-status "+r.status}>{tr(statusLabel[r.status])}</span></li>)}</ul>}
    </section>
  </div>;
}
