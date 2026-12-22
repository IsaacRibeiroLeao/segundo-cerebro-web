"use client";
import {Cartao} from "@/components/notes/NoteCard";
import { useLanguage } from "@/components/Language";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { buscar } from "@/lib/cerebro";
import { baixar, exportarMarkdown, useDados } from "@/lib/dados";
import { montarCofre } from "@/lib/obsidian";
import { criarZip } from "@/lib/zip";
import type { Nota } from "@/lib/types";
import { Icon } from "@/components/Icon";
import { Pensando } from "@/components/Pensando";
import { ModoNotas } from "@/components/ModoNotas";
import { passagemPrincipal } from "@/lib/types";

function useLargo() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia("(min-width: 1024px)"); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false,
  );
}

export default function Notas() {
  const { tr, locale } = useLanguage();
  const { notas, conexoes, erro, recarregar } = useDados();
  // Apagar com desfazer: a nota some da lista na hora e só é apagada de verdade depois de 6 s.
  const [ocultas, setOcultas] = useState<Set<string>>(new Set());
  const [desfazer, setDesfazer] = useState<string | null>(null);
  const [erroApagar, setErroApagar] = useState<string | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const apagarDeVez = useCallback(async (id: string) => {
    timers.current.delete(id);
    const { error } = await supabase.from("sc_notas").delete().eq("id", id);
    if (error) setErroApagar(error.message);
    setOcultas((o) => { const n = new Set(o); n.delete(id); return n; });
    setDesfazer((d) => (d === id ? null : d));
    await recarregar();
  }, [recarregar]);

  function agendarExclusao(id: string) {
    setOcultas((o) => new Set(o).add(id));
    setDesfazer(id);
    timers.current.set(id, setTimeout(() => apagarDeVez(id), 6000));
  }
  function desfazerExclusao(id: string) {
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
    setOcultas((o) => { const n = new Set(o); n.delete(id); return n; });
    setDesfazer(null);
  }
  // Ao sair da tela, o que já foi apagado e não foi desfeito é concluído.
  useEffect(() => {
    const pendentes = timers.current;
    return () => {
      for (const [id, t] of pendentes) {
        clearTimeout(t);
        supabase.from("sc_notas").delete().eq("id", id).then(() => {});
      }
      pendentes.clear();
    };
  }, []);
  const [busca, setBusca] = useState("");
  const [achados, setAchados] = useState<{ ids: string[]; semantica: boolean } | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [tag, setTag] = useState<string | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const [ordem, setOrdem] = useState("auto");
  const [menuExport, setMenuExport] = useState(false);
  const largo = useLargo();
  const campoBusca = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("busca")) campoBusca.current?.focus();
  }, []);
  const rolou = useRef(false);
  const notasRef = useRef<Nota[] | null>(null);
  useEffect(() => { notasRef.current = notas; }, [notas]);

  // Busca híbrida (texto + sentido), com pequeno atraso para não gastar cota a cada tecla.
  useEffect(() => {
    const q = busca.trim();
    if (q.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAchados(null);
      setBuscando(false);
      return;
    }
    let cancelada = false;
    const t = setTimeout(async () => {
      setBuscando(true);
      try {
        const r = await buscar(q);
        if (cancelada) return;
        setAchados({ ids: r.resultados.map((x) => x.id), semantica: r.semantica });
      } catch {
        if (cancelada) return;
        const min = q.toLowerCase();
        setAchados({ ids: (notasRef.current ?? []).filter((n) => n.conteudo.toLowerCase().includes(min)).map((n) => n.id), semantica: false });
      }
      setBuscando(false);
    }, 600);
    return () => { cancelada = true; clearTimeout(t); };
  }, [busca]);

  // Abre e rola até a nota indicada em #id.
  const irParaHash = useCallback(() => {
    const id = window.location.hash.replace("#", "");
    if (!id) return;
    setAberta(id);
    setBusca("");
    setTag(null);
    setAchados(null);
    requestAnimationFrame(() => {
      document.querySelector(".library")?.scrollIntoView({ block: "start" });
      document.querySelector('.note-index [aria-current="true"]')?.scrollIntoView({block: "nearest"});
    });

  }, []);
  useEffect(() => {
    if (notas && !rolou.current) {
      rolou.current = true;
      irParaHash();
    }
  }, [notas, irParaHash]);
  useEffect(() => {
    window.addEventListener("hashchange", irParaHash);
    return () => window.removeEventListener("hashchange", irParaHash);
  }, [irParaHash]);

  const todasTags = useMemo(() => {
    const f = new Map<string, number>();
    for (const n of notas ?? []) for (const t of n.tags) f.set(t, (f.get(t) ?? 0) + 1);
    return [...f.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  }, [notas]);

  const lista = useMemo(() => {
    let base = notas ?? [];
    if (achados) {
      const ordem = new Map(achados.ids.map((id, i) => [id, i]));
      base = base.filter((n) => ordem.has(n.id)).sort((a, b) => ordem.get(a.id)! - ordem.get(b.id)!);
    }
    const visiveis = base.filter(n => !ocultas.has(n.id) && (!tag || n.tags.includes(tag)));
    if (ordem !== "auto") {
      const sentido = ordem === "asc" ? 1 : -1;
      visiveis.sort((a,b) => sentido * (Date.parse(a.created_at) - Date.parse(b.created_at)));
    }
    return visiveis;
  }, [notas, achados, tag, ocultas, ordem]);

  const sel = lista.find(n => n.id === aberta) ?? (largo ? lista[0] : undefined);
  const hoje = new Date();
  const ontem = new Date(hoje);
  ontem.setDate(hoje.getDate()-1);
  function dataCurta(valor: string) {
    const data = new Date(valor);
    if (data.toDateString() === hoje.toDateString()) return tr("Today");
    if (data.toDateString() === ontem.toDateString()) return tr("Yesterday");
    return data.toLocaleDateString(locale, {day:"numeric", month:"short", year:data.getFullYear() === hoje.getFullYear() ? undefined : "numeric"});
  }

  function selecionar(id: string | null) {
    setAberta(id);
    window.history.replaceState(null, "", location.pathname + location.search + (id ? "#" + id : ""));
    requestAnimationFrame(() => {
      const alvo = document.querySelector(".library");
      if (alvo && (!largo || alvo.getBoundingClientRect().top < 0)) alvo.scrollIntoView({block:"start"});
    });
  }

  function exportar(formato: "md" | "json" | "obsidian") {
    const dia = new Date().toISOString().slice(0, 10);
    if (formato === "md") baixar(`second-brain-${dia}.md`, exportarMarkdown(notas ?? [], locale), "text/markdown");
    else if (formato === "obsidian") baixar(`second-brain-obsidian-${dia}.zip`, criarZip(montarCofre(notas ?? [], conexoes, locale)), "application/zip");
    else baixar(`second-brain-${dia}.json`, JSON.stringify({ notas, conexoes }, null, 2), "application/json");
    setMenuExport(false);
  }

  return (
    <div>
      <header className="page-head">
        <h1>{tr("My notes")}</h1>
        <div className="relative">
          <button onClick={() => setMenuExport((v) => !v)} disabled={!notas?.length} aria-expanded={menuExport} className="action action-outline">
            <Icon nome="baixar" className="h-4 w-4" /> {tr("Export")}
          </button>
          {menuExport && (
            <div className="anim-fade-up absolute right-0 z-10 mt-2 w-48 overflow-hidden rounded-xl border border-line bg-card text-sm shadow-lg">
              <button onClick={() => exportar("md")} className="block w-full px-4 py-2.5 text-left hover:bg-accent-soft">Markdown (.md)</button>
              <button onClick={() => exportar("obsidian")} className="block w-full px-4 py-2.5 text-left hover:bg-accent-soft">Obsidian (.zip)</button>
              <button onClick={() => exportar("json")} className="block w-full px-4 py-2.5 text-left hover:bg-accent-soft">{tr("Full (.json)")}</button>
            </div>
          )}
        </div>
        <Link className="action action-primary" href="/?novo=1"><Icon nome="mais" className="size-4" />{tr("New note")}</Link>
      </header>
      <div className="view-tools">
        <ModoNotas atual="lista" />
      <div className="note-search relative"><Icon nome="busca" className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted"/>
        <input ref={campoBusca} aria-label={tr("Search notes")} value={busca} onChange={(e) => {setBusca(e.target.value); if (!largo) setAberta(null);}} placeholder={tr("Search by word or by idea…")}
          className="field w-full" />
        {buscando && <span className="absolute right-4 top-3.5 text-xs text-muted">{tr("searching…")}</span>}
      </div>
      </div>
      {achados && !achados.semantica && <p className="mt-2 text-xs text-muted">{tr("Searching by words only for now (search by meaning is unavailable at the moment).")}</p>}

      {todasTags.length > 0 && (
        <>
        <select className="field tag-picker" aria-label={tr("Filter by tag")} value={tag ?? ""}
          onChange={e => { setTag(e.target.value || null); if (!largo) setAberta(null); }}>
          <option value="">{tr("All notes")} · {tr("Filter by tag")}</option>
          {todasTags.map(t => <option key={t} value={t}>#{t}</option>)}
        </select>
        <div className="note-filters mt-3 flex flex-wrap gap-2">
          <button className="filter-chip" aria-pressed={!tag} onClick={() => {setTag(null); if (!largo) setAberta(null);}}>{tr("All notes")}</button>
          {todasTags.map((t) => (
            <button key={t} onClick={() => {setTag(tag === t ? null : t); if (!largo) setAberta(null);}}
              className="filter-chip" aria-pressed={tag === t}>#{t}</button>
          ))}
        </div>
        </>
      )}

      {erro && <p role="alert" className="mt-4 notice">{erro}</p>}
      {!notas && <p className="mt-8 text-muted"><Pensando texto={tr("Loading")} /></p>}
      {notas && lista.length === 0 && (
        <div className="empty-action">
          <Icon nome="notas" />
          <p>{notas.length === 0 ? tr("You haven't written any notes yet.") : tr("Nothing found.")}</p>
          {notas.length === 0 ? <Link className="action action-primary" href="/?novo=1">{tr("New note")}</Link> :
            <button className="action action-outline" onClick={() => {setTag(null); setBusca("");}}>{tr("Clear filters")}</button>}
        </div>
      )}

      {lista.length > 0 && (
        <div className="library">
          {(largo || !sel) && (
            <section className="panel note-index">
              <header>
                <strong><Icon nome="livro" />{lista.length} {tr(lista.length === 1 ? "note" : "notes")}</strong>
                <label><Icon nome="filtros" className="size-4" />
                  <select aria-label={tr("Sort notes")} data-sort="" value={!achados && ordem === "desc" ? "auto" : ordem} onChange={e => setOrdem(e.target.value)}>
                    {achados && <option value="auto">{tr("Relevance")}</option>}
                    <option value={achados ? "desc" : "auto"}>{tr("Newest first")}</option>
                    <option value="asc">{tr("Oldest first")}</option>
                  </select>
                </label>
              </header>
              <ul>
                {lista.map(n => (
                  <li key={n.id}>
                    <button onClick={() => selecionar(n.id)} aria-current={sel?.id === n.id}>
                      <span className="entry-meta">
                        <strong>{passagemPrincipal(n)?.rotulo ?? tr("Reflection")}</strong>
                        <time dateTime={n.created_at}>{dataCurta(n.created_at)}</time>
                      </span>
                      <span className="line-clamp-2 text-sm leading-relaxed">{n.conteudo}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {sel && <div className="min-w-0">
            {!largo && <button className="note-back" onClick={() => selecionar(null)}>← {tr("Back to list")}</button>}
            <Cartao key={sel.id} nota={sel} notas={notas ?? []} conexoes={conexoes}
              aoApagar={() => agendarExclusao(sel.id)} recarregar={recarregar} />
          </div>}
        </div>
      )}
      {erroApagar && <p role="alert" className="mt-4 notice">{erroApagar}</p>}
      {desfazer && (
        <div role="status" className="anim-fade-up fixed bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-4 rounded-2xl px-4 py-3 text-sm shadow-lg md:bottom-8">
          <span>{tr("Note deleted.")}</span>
          <button onClick={() => desfazerExclusao(desfazer)} className="press font-medium text-accent">{tr("Undo")}</button>
        </div>
      )}
    </div>
  );
}
