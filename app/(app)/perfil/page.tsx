"use client";
import { useLanguage, LanguagePicker } from "@/components/Language";
import { HomeScreen } from "@/components/HomeScreen";
import { BillingPanel } from "@/components/BillingPanel";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { reduzirImagem, usePerfil } from "@/lib/perfil";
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
  const subscription = useSyncExternalStore(observeSection, () => location.hash === "#assinatura", () => false);
  const { tr, locale } = useLanguage();
  const { perfil, salvar } = usePerfil();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [ok, setOk] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const { notas } = useDados();
  const { lidos } = useLeitura();
  const [desde, setDesde] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? "");
      if (data.user?.created_at) setDesde(data.user.created_at);
    });
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (perfil) setNome(perfil.nome ?? "");
  }, [perfil]);

  async function trocarFoto(f?: File) {
    if (!f) return;
    setErro(null);
    setOcupado(true);
    try { await salvar({ avatar: await reduzirImagem(f) }); } catch (e) { setErro((e as Error).message); }
    setOcupado(false);
  }

  async function guardarNome(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setOcupado(true);
    try {
      await salvar({ nome: nome.trim() || null });
      setOk(true);
      setTimeout(() => setOk(false), 1800);
    } catch (er) { setErro((er as Error).message); }
    setOcupado(false);
  }

  return (
    <div>
      <nav className="profile-tabs" aria-label={tr("My profile")}>
        <a href="#conta" aria-current={!subscription ? "page" : undefined}>
          <Icon nome="conta" />{tr("Account details")}
        </a>
        <a href="#assinatura" aria-current={subscription ? "page" : undefined}>
          <Icon nome="tag" />{tr("Subscription")}
        </a>
      </nav>
      {subscription ? <BillingPanel /> : <>
      <div className="profile-grid" style={{ animationDelay: "60ms" }}>
        <section className="panel identity"><button onClick={() => arquivo.current?.click()} className="press group relative rounded-full" aria-label={tr("Change profile photo")}>
          <Avatar tamanho={90} className="anim-pop" />
          <span className="absolute inset-0 grid place-items-center rounded-full bg-ink/45 text-paper opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            <Icon nome="editar" />
          </span>
        </button>
        <input ref={arquivo} type="file" accept="image/*" hidden onChange={(e) => { trocarFoto(e.target.files?.[0]); e.target.value = ""; }} />
        <h2>{perfil?.nome || tr("My account")}</h2><p className="mt-3 text-sm text-muted">{ocupado ? tr("Saving…") : tr("Tap the photo to change it")}</p>
        {perfil?.avatar && (
          <button onClick={() => salvar({ avatar: null })} className="mt-1 text-xs text-muted underline-offset-4 hover:underline">{tr("Remove photo")}</button>
        )}

        <div className="mt-6 grid w-full max-w-sm grid-cols-2 gap-3">
          {[
            [tr("Notes"), notas ? notas.length : "–"],
            [tr("Chapters read"), lidos ? lidos.size : "–"],
          ].map(([r, v]) => (
            <div key={r} className="rounded-2xl border border-line bg-card px-3 py-3">
              <p className="font-serif text-2xl text-accent">{v}</p>
              <p className="text-xs text-muted">{r}</p>
            </div>
          ))}
        </div>
        {desde && <p className="mt-3 text-xs text-muted">{tr("Member since")} {new Date(desde).toLocaleDateString(locale, { month: "long", year: "numeric" })}</p>}

        </section><form onSubmit={guardarNome} className="panel text-left">
          <h2>{tr("Account details")}</h2><label className="text-sm text-muted" htmlFor="nome">{tr("Display name")}</label>
          <div className="field mt-1.5">
            <input id="nome" value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} placeholder={tr("Your name")} className="w-full bg-transparent outline-none" />
          </div>
          <p className="mt-5 text-sm text-muted">{tr("Email")}</p><p className="mt-1 text-sm">{email}</p>
          <button disabled={ocupado} className="action action-primary mt-5 w-full">
            {ok ? tr("Saved ✓") : tr("Save changes")}
          </button>
        </form>
        {erro && <p role="alert" className="mt-3 text-sm danger-text anim-fade-in">{tr(erro)}</p>}
      </div>

      <div className="language-row"><span>{tr("Site language")}</span><LanguagePicker /></div>
      <HomeScreen />
      <button onClick={() => supabase.auth.signOut()} className="press anim-fade-up mt-6 flex items-center gap-2 text-muted hover:text-ink" style={{ animationDelay: "120ms" }}>
        <Icon nome="sair" /> {tr("Sign out")}
      </button>
      </>}
    </div>
  );
}
