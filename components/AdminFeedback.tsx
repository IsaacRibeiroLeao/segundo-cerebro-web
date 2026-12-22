"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "./Language";
import { supabase } from "@/lib/supabase";
import { kinds, statuses, kindLabel, statusLabel, type FeedbackKind, type FeedbackStatus, type FeedbackReport } from "@/lib/feedback";

type Inbox = { counts: Record<FeedbackStatus,number>; total: number; items: FeedbackReport[] };

export function AdminFeedback({revision}: {revision: number}) {
  const { tr, locale } = useLanguage();
  const [status,setStatus] = useState<"all"|FeedbackStatus>("all");
  const [kind,setKind] = useState<"all"|FeedbackKind>("all");
  const [page,setPage] = useState(0);
  const [refresh,setRefresh] = useState(0);
  const [result,setResult] = useState<{key:string;data:Inbox|null}|null>(null);
  const [busy,setBusy] = useState<string|null>(null);
  const [error,setError] = useState("");
  const key = JSON.stringify([status,kind,page,refresh,revision]);
  const inbox = result?.key===key ? result.data : null;

  useEffect(()=>{
    let live=true;
    void supabase.rpc("sc_admin_feedback",{p_status:status,p_kind:kind,p_offset:page*20}).then(({data,error})=>{
      if (live) setResult({ key, data:!error && data?.counts && Array.isArray(data.items)?data:null });
    },()=>{if(live)setResult({key,data:null});});
    return ()=>{live=false;};
  },[key,status,kind,page]);

  async function update(id:string,next:FeedbackStatus) {
    if(busy)return;
    setBusy(id);setError("");
    try {
      const {data,error}=await supabase.rpc("sc_admin_update_feedback",{p_id:id,p_status:next});
      if(error||data!==true)throw new Error();
      setRefresh(n=>n+1);setPage(0);
    }catch{setError("Could not update the report. Try again.");}
    finally{setBusy(null);}
  }

  return <section className="sc-admin-feedback">
    <div className="admin-kpi-grid">{statuses.map(s=><button type="button" key={s} className="panel sc-feedback-kpi" aria-pressed={s===status} onClick={()=>{setStatus(s===status?"all":s);setPage(0);}}>
      <span>{tr(statusLabel[s])}</span><strong>{inbox?.counts[s]?.toLocaleString(locale)??"–"}</strong>
    </button>)}</div>
    <section className="panel sc-feedback-inbox">
      <div className="sc-feedback-filters"><label>{tr("Status")}<select className="field" value={status} onChange={e=>{setStatus(e.target.value as typeof status);setPage(0);}}>
        <option value="all">{tr("All reports")}</option>{statuses.map(s=><option key={s} value={s}>{tr(statusLabel[s])}</option>)}
      </select></label><label>{tr("Category")}<select className="field" value={kind} onChange={e=>{setKind(e.target.value as typeof kind);setPage(0);}}>
        <option value="all">{tr("All categories")}</option>{kinds.map(k=><option key={k} value={k}>{tr(kindLabel[k])}</option>)}
      </select></label></div>
      {error && <p role="alert" className="notice">{tr(error)}</p>}
      {!inbox ? result?.key===key ? <p role="alert">{tr("Could not load reports.")} <button onClick={()=>setRefresh(n=>n+1)} className="underline">{tr("Try again")}</button></p> : <p role="status">{tr("Loading…")}</p>
        : !inbox.items.length ? <p className="sc-feedback-empty">{tr("No reports match these filters.")}</p>
        : <div className="sc-feedback-reports">{inbox.items.map(r=><article key={r.id}>
          <header><div><small>{tr(kindLabel[r.kind])} · {new Date(r.created_at).toLocaleString(locale,{timeZone:"America/Fortaleza"})}</small><h3>{r.subject}</h3></div><span className={"sc-feedback-status "+r.status}>{tr(statusLabel[r.status])}</span></header>
          <p className="sc-feedback-message">{r.message}</p>
          <footer><small>{r.allow_contact && r.email ? r.email : tr("Contact not authorized")}</small>
            <label>{tr("Status")} <select className="field" aria-label={tr("Status")} value={r.status} disabled={busy!==null} onChange={e=>void update(r.id,e.target.value as FeedbackStatus)}>
              {statuses.map(s=><option key={s} value={s}>{tr(statusLabel[s])}</option>)}
            </select></label></footer>
        </article>)}</div>}
      {inbox && <footer className="sc-feedback-pagination"><span>{inbox.total} {tr("reports")}</span><div>
        <button className="action action-outline" disabled={page===0} onClick={()=>setPage(n=>n-1)}>{tr("Previous")}</button>
        <button className="action action-outline" disabled={(page+1)*20>=inbox.total} onClick={()=>setPage(n=>n+1)}>{tr("Next")}</button>
      </div></footer>}
    </section>
  </section>;
}
