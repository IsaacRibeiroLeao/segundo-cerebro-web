"use client";
import { InvitePanel } from "@/components/InvitePanel";
import type { User } from "@supabase/supabase-js";
import { useLanguage, LanguagePicker } from "@/components/Language";
import { GoogleAccount } from "@/components/GoogleAccount";
import { HomeScreen } from "@/components/HomeScreen";
import { LegalSettings } from "@/components/LegalGate";
import { FeedbackPanel } from "@/components/FeedbackPanel";
import { BillingPanel } from "@/components/BillingPanel";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { reduzirImagem, usePerfil } from "@/lib/perfil";
import { AnimatedLandscape } from "@/components/AnimatedLandscape";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { useDados } from "@/lib/dados";
import { useLeitura } from "@/lib/leitura";

function observeSection(update: () => void) {
  window.addEventListener("hashchange", update);
  window.addEventListener("popstate", update);
  return () => {
    window.removeEventListener("hashchange", update);
    window.removeEventListener("popstate", update);
  };
}

export default function PerfilPage() {
  const section = useSyncExternalStore(observeSection, () => location.hash, () => "");
  const subscription = section === "#assinatura";
  const feedback = section === "#feedback";
  const privacy = section === "#privacidade";
  const { tr, locale } = useLanguage();
  const { perfil, salvar } = usePerfil();
  const [draft, setDraft] = useState<string | null>(null);
  const nome = draft ?? perfil?.nome ?? "";
  const [user, setUser] = useState<User | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [ok, setOk] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const { notas } = useDados();
  const { lidos } = useLeitura();
  const [desde, setDesde] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      if (data.user?.created_at) setDesde(data.user.created_at);
    });
  }, []);

  async function trocarFoto(f: File | null) {
    setErro(null);
    setOcupado(true);
    try {
      await salvar({ avatar: f ? await reduzirImagem(f) : null });
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function sair() {
    setOcupado(true);
    setErro(null);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
    } catch {
      setErro("Could not sign out. Please try again.");
    } finally {
      setOcupado(false);
    }
  }

  async function guardarNome(e: React.FormEvent) {
    e.preventDefault();
    if (ocupado || !perfil) return;
    setErro(null);
    setOcupado(true);
    try {
      await salvar({ nome: nome.trim() || null });
      setDraft(null);
      setOk(true);
      setTimeout(() => setOk(false), 1800);
    } catch (er) { setErro((er as Error).message); }
    setOcupado(false);
  }

  return (
    <div>
      <select className="field profile-picker" aria-label={tr("My profile")}
        value={subscription || feedback || privacy ? section : "#conta"}
        onChange={e => { location.hash = e.target.value; }}>
        <option value="#conta">{tr("Account details")}</option>
        <option value="#assinatura">{tr("Subscription")}</option>
        <option value="#feedback">{tr("Feedback & support")}</option>
        <option value="#privacidade">{tr("Privacy and terms")}</option>
      </select>
      <nav className="profile-tabs" aria-label={tr("My profile")}>
        <a href="#conta" aria-current={!subscription && !feedback && !privacy ? "page" : undefined}>
          <Icon nome="conta" />{tr("Account details")}
        </a>
        <a href="#assinatura" aria-current={subscription ? "page" : undefined}>
          <Icon nome="tag" />{tr("Subscription")}
        </a>
        <a href="#feedback" aria-current={feedback ? "page" : undefined}><Icon nome="conversar" />{tr("Feedback & support")}</a>
        <a href="#privacidade" aria-current={privacy ? "page" : undefined}><Icon nome="escudo" />{tr("Privacy and terms")}</a>
      </nav>
      {subscription ? <BillingPanel /> : feedback ? <FeedbackPanel /> : privacy ? <LegalSettings /> : (
        <div className="account-view">
          <div className="profile-grid">
            <section className="panel identity">
              <AnimatedLandscape variant="hills" />
              <button type="button" disabled={ocupado || !perfil} onClick={() => arquivo.current?.click()}
                className="profile-photo" aria-label={tr("Change profile photo")} title={tr("Change profile photo")}>
                <Avatar tamanho={124} />
                <span className="photo-camera"><Icon nome="camera" /></span>
              </button>
              <input ref={arquivo} type="file" accept="image/*" hidden onChange={e => {
                const file = e.target.files?.[0];
                if (file) void trocarFoto(file);
                e.target.value = "";
              }} />
              {perfil?.avatar && (
                <button type="button" disabled={ocupado} onClick={() => trocarFoto(null)} className="remove-photo">
                  {tr("Remove photo")}
                </button>
              )}
              <h2>{perfil?.nome || tr("My account")}</h2>
              {desde && <p className="member-date">
                <Icon nome="calendario" />
                {tr("Member since")} {new Date(desde).toLocaleDateString(locale, { month: "long", year: "numeric" })}
              </p>}
              <dl className="account-stats">
                {([
                  ["notas", tr("Notes"), notas?.length],
                  ["livro", tr("Chapters read"), lidos?.size],
                ] as const).map(([icon, label, value]) => (
                  <div key={icon}>
                    <dt>{label}</dt>
                    <dd><Icon nome={icon} />{value?.toLocaleString(locale) ?? "–"}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <form onSubmit={guardarNome} className="panel personal-info">
              <h2><Icon nome="conta" />{tr("Personal information")}</h2>
              <label htmlFor="nome">{tr("Display name")}</label>
              <div className="field">
                <input id="nome" value={nome} disabled={ocupado || !perfil} maxLength={60}
                  onChange={e => { setDraft(e.target.value); setOk(false); }}
                  placeholder={tr("Your name")} autoComplete="name" />
                <label htmlFor="nome" className="cursor-text" aria-hidden="true"><Icon nome="editar" /></label>
              </div>
              <label htmlFor="account-email">{tr("Email")}</label>
              <div className="field readonly-email">
                <input id="account-email" type="email" value={user?.email ?? ""} readOnly />
                <Icon nome="cadeado" />
              </div>
              <div className="account-language">
                <span><Icon nome="globo" />{tr("Site language")}</span>
                <LanguagePicker />
              </div>
              <button type="submit" disabled={ocupado || !perfil} className="action action-primary">
                {!ok && <Icon nome="check" />}
                <span aria-live="polite">{ok ? tr("Saved ✓") : tr("Save changes")}</span>
              </button>
            </form>
          </div>
          {erro && <p role="alert" className="notice mt-4">{tr(erro)}</p>}
          {user && <GoogleAccount user={user} disabled={ocupado} />}
          {user && <InvitePanel />}
          <section className="panel session-panel">
            <Icon nome="sair" />
            <div>
              <h3>{tr("Session")}</h3>
              <p>{tr("Sign out on this device.")}</p>
            </div>
            <button type="button" disabled={ocupado} className="action action-outline danger-text" onClick={sair}>
              {tr("Sign out of account")}
            </button>
          </section>
          <HomeScreen />
        </div>
      )}
    </div>
  );
}
