"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { AuthGate } from "./AuthGate";
import { useLanguage } from "./Language";
import { isAdminStats, type AdminStats } from "@/lib/admin-stats";

import {Dashboard,type View} from "./admin/AdminDashboard";
import {AccessPage} from "./admin/AdminChrome";
import {MfaPage} from "./admin/AdminMfa";
type Access = "granted" | "mfa_required" | "denied" | "unavailable";
type Result = { token: string; days: number; revision: number; access: Access; stats?: AdminStats };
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

