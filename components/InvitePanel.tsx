"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useLanguage } from "./Language";
import { Icon } from "./Icon";

type Profile = { code: string; balance: number; invited: number; qualified: number; notes: number | null; next_expiry: string | null };

export function InvitePanel() {
  const { tr, locale } = useLanguage();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied,setCopied] = useState(false);
  const [revision,setRevision] = useState(0);
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) return;
        const response = await fetch("/api/invites", { headers: { Authorization: "Bearer "+data.session.access_token },
          cache:"no-store", signal:controller.signal });
        if (!response.ok) throw new Error("Unavailable");
        const result = await response.json();
        if (!alive) return;
        setProfile(result.enabled ? result.profile : null);
        setFailed(false);
        // Account registration can be completing on the first profile view.
        if (result.enabled && !result.profile && revision===0) setTimeout(() => { if (alive) setRevision(1); }, 1200);
      } catch { if (alive) setFailed(true); }
    })();
    return () => { alive=false; controller.abort(); };
  },[revision]);
  if (!profile) return null;
  const url = new URL("/convite/"+profile.code,window.location.origin).href;
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); }
    catch { setCopied(false); }
  }
  const whatsapp = "https://wa.me/?text="+encodeURIComponent(tr("Join me on Second Brain!")+" "+url);
  return <section className="panel p-5 mt-4 space-y-4" aria-labelledby="invite-title">
    <div className="flex items-center gap-2"><Icon nome="conta" /><h2 id="invite-title">{tr("Invite a friend")}</h2></div>
    <p className="text-muted text-sm">{tr("When a new friend creates three notes, you both earn 10 bonus tokens. Earn 60 more when a friend subscribes monthly, or 120 annually, after eight days without a refund.")}</p>
    <dl className="grid grid-cols-2 gap-3">
      <div className="panel p-3"><dt className="text-xs text-muted">{tr("Bonus tokens available")}</dt><dd className="text-2xl font-semibold">{profile.balance.toLocaleString(locale)}</dd></div>
      <div className="panel p-3"><dt className="text-xs text-muted">{tr("Rewarded invitations this month")}</dt><dd className="text-2xl font-semibold">{profile.qualified}/10</dd></div>
    </dl>
    <p className="text-sm">{tr("Invited accounts")}: {profile.invited.toLocaleString(locale)}{profile.notes!==null && <> · {tr("Your first three notes")}: {profile.notes}/3</>}</p>
    {profile.next_expiry && <p className="text-sm text-muted">{tr("Next token expiry")}: {new Date(profile.next_expiry).toLocaleDateString(locale)}</p>}
    <label className="block text-sm" htmlFor="invite-link">{tr("Your invitation link")}</label>
    <input id="invite-link" className="field w-full" value={url} readOnly onFocus={e=>e.target.select()} />
    <div className="flex flex-wrap gap-2">
      <button className="action action-primary" onClick={()=>void copy()}>{tr(copied?"Link copied":"Copy link")}</button>
      <a className="action action-outline" href={whatsapp} target="_blank" rel="noopener noreferrer">{tr("Share on WhatsApp")}</a>
    </div>
    <p className="text-xs text-muted">{tr("New accounts only. Invitations last 30 days. Tokens are used after your monthly AI allowance, expire in 90 days, and do not unlock voice or Pro-only features. Rewards are processed daily. Up to 10 rewarded friends per month for the inviter.")}</p>
    {failed && <p role="alert" className="text-sm">{tr("Invitations temporarily unavailable.")}</p>}
    <button className="action action-outline" onClick={()=>setRevision(n=>n+1)}>{tr("Refresh")}</button>
  </section>;
}
