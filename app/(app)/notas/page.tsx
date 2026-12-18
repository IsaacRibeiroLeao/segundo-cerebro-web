"use client";
import { useLanguage } from "@/components/Language";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { buscar, formatarData, parseLista, processarNota } from "@/lib/cerebro";
import { baixar, exportarMarkdown, useDados } from "@/lib/dados";
import { montarCofre } from "@/lib/obsidian";
import { criarZip } from "@/lib/zip";
import type { Conexao, Nota, Reflexao } from "@/lib/types";
import { ListaConexoes } from "@/components/Conexoes";
import { Icon } from "@/components/Icon";
import { Passagem } from "@/components/Passagem";
import { Pensando } from "@/components/Pensando";
import { ModoNotas } from "@/components/ModoNotas";
import { passagemPrincipal } from "@/lib/types";
import { TagsSugeridas } from "@/components/TagsSugeridas";
import { TextoComCitacoes } from "@/components/Citacoes";
import { limparCitacoes } from "@/lib/texto";

function useLargo() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia("(min-width: 1024px)"); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false,
  );
}

const ORIGEM: Record<Reflexao["origem"], string> = { auto: "On save", edicao: "After editing", manual: "Requested by you" };

function Cartao({
  nota, notas, conexoes, aberta, destaque, aoAlternar, aoApagar, recarregar, indice,
}: {
  nota: Nota; notas: Nota[]; conexoes: Conexao[]; aberta: boolean; destaque: boolean;
  aoAlternar: () => void; aoApagar: () => void; recarregar: () => Promise<void>; indice: number;
}) {
  const { tr, locale } = useLanguage();
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  const [refs, setRefs] = useState("");
  const [tags, setTags] = useState("");
  const [ocupado, setOcupado] = useState<null | "salvando" | "refletindo">(null);
  const [erro, setErro] = useState<string | null>(null);
  const [versoes, setVersoes] = useState<Reflexao[] | null>(null);
  const [confirmaApagar, setConfirmaApagar] = useState(false);

  const nConexoes = conexoes.filter((c) => c.a === nota.id || c.b === nota.id).length;
  const refsIa = nota.sc_nota_refs.filter((r) => r.origem === "ia");
  const refsUsuario = nota.sc_nota_refs.filter((r) => r.origem === "usuario");

  // Os campos são preenchidos ao abrir a edição, com o que a nota tem agora (tags confirmadas inclusive).
  function abrirEdicao() {
    setTexto(nota.conteudo);
    setRefs(nota.referencias.join(", "));
    setTags(nota.tags.join(", "));
    setEditando(true);
  }

  async function carregarVersoes() {
    const { data } = await supabase
      .from("sc_reflexoes").select("id, texto, origem, created_at, fontes").eq("nota_id", nota.id).order("created_at", { ascending: false });
    setVersoes((data ?? []) as Reflexao[]);
  }

  async function salvarEdicao() {
    if (!texto.trim()) return;
    setErro(null);
    setOcupado("salvando");
    const { error } = await supabase
      .from("sc_notas")
      .update({ conteudo: texto.trim(), referencias: parseLista(refs), tags: parseLista(tags, true), processada_em: null })
      .eq("id", nota.id);
    if (error) {
      setErro(error.message);
      setOcupado(null);
      return;
    }
    setEditando(false);
    setOcupado("refletindo");
    try {
      await processarNota(nota.id, "edicao");
    } catch (e) {
      setErro(`${tr("Changes saved, but the new reflection failed")}: ${(e as Error).message}`);
    }
    setVersoes(null);
    await recarregar();
    setOcupado(null);
  }

  async function novaReflexao() {
    setErro(null);
    setOcupado("refletindo");
    try {
      await processarNota(nota.id, "manual");
      setVersoes(null);
    } catch (e) {
      setErro((e as Error).message);
    }
    await recarregar();
    setOcupado(null);
  }

  return (
    <li
      id={nota.id}
      className={`note-sheet anim-fade-up scroll-mt-6 rounded-2xl border bg-card transition-colors ${destaque ? "border-accent shadow-[0_0_0_3px_var(--accent-soft)]" : "border-line"}`}
      style={{ animationDelay: `${Math.min(indice, 8) * 40}ms` }}
    >
      <button onClick={aoAlternar} aria-expanded={aberta} className="block w-full p-4 text-left">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span>{formatarData(nota.created_at, locale)}</span>
          {refsUsuario.map((r) => <span key={r.rotulo} className="rounded-full bg-accent-soft px-2 py-0.5 text-accent">{r.rotulo}</span>)}
          {refsIa.map((r) => <span key={r.rotulo} className="rounded-full border border-dashed border-sage px-2 py-0.5 text-sage">✦ {r.rotulo}</span>)}
          {nConexoes > 0 && <span className="ml-auto">{nConexoes} {nConexoes === 1 ? "connection" : tr("connections")}</span>}
        </div>
        <p className={`mt-2 whitespace-pre-wrap font-serif leading-relaxed ${aberta ? "" : "line-clamp-3"}`}>{nota.conteudo}</p>
        {nota.tags.length > 0 && (
          <p className="mt-2 flex flex-wrap gap-1.5 text-xs text-muted">{nota.tags.map((t) => <span key={t}>#{t}</span>)}</p>
        )}
      </button>

      {aberta && (
        <div className="anim-expand space-y-5 border-t border-line p-4">
          {editando ? (
            <div className="space-y-2">
              <textarea aria-label={tr("Note text")} value={texto} onChange={(e) => setTexto(e.target.value)} rows={6}
                className="w-full resize-y rounded-xl border border-line bg-paper p-3 font-serif leading-relaxed outline-none focus:border-accent" />
              <div className="grid gap-2 sm:grid-cols-2">
                <input aria-label={tr("Passage")} value={refs} onChange={(e) => setRefs(e.target.value)} placeholder={tr("Passage (optional)")}
                  className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent" />
                <input aria-label={tr("Tags")} value={tags} onChange={(e) => setTags(e.target.value)} placeholder={tr("Tags")}
                  className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent" />
              </div>
              <div className="flex gap-2">
                <button onClick={salvarEdicao} disabled={!texto.trim() || ocupado !== null} className="press btn-accent rounded-xl px-4 py-2 text-sm font-medium text-paper disabled:opacity-50">{tr("Save and redo reflection")}</button>
                <button onClick={() => setEditando(false)} className="press rounded-xl px-4 py-2 text-sm text-muted hover:text-ink">{tr("Cancel")}</button>
              </div>
            </div>
          ) : (
            <>
              {(refsUsuario.length > 0 || refsIa.length > 0) && (
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted">{tr("Passage and context")}</p>
                  <div className="flex flex-wrap gap-2">
                    {refsUsuario.map((r) => <Passagem key={r.rotulo} rotulo={r.rotulo} />)}
                    {refsIa.map((r) => <Passagem key={r.rotulo} rotulo={r.rotulo} sugerida motivo={nota.passagem_ia?.motivo} />)}
                  </div>
                </div>
              )}

              <TagsSugeridas nota={nota} aoMudar={recarregar} />

              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">{tr("Reflection")}</p>
                {ocupado === "refletindo" ? (
                  <p className="mt-2"><Pensando texto={tr("Thinking again about this note")} /></p>
                ) : nota.reflexao ? (
                  nota.reflexao_fontes?.length ? <div className="mt-2"><TextoComCitacoes texto={nota.reflexao} fontes={nota.reflexao_fontes} /></div> : <p className="mt-2 whitespace-pre-wrap leading-relaxed">{limparCitacoes(nota.reflexao)}</p>
                ) : (
                  <p className="mt-2 text-sm text-muted">{tr("No reflection yet.")}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-3 text-sm">
                  <button onClick={novaReflexao} disabled={ocupado !== null} className="press inline-flex items-center gap-1.5 text-accent hover:underline disabled:opacity-50">
                    <Icon nome="refazer" className="h-4 w-4" /> {tr("Generate new reflection")}
                  </button>
                  <button onClick={() => (versoes ? setVersoes(null) : carregarVersoes())} className="press text-muted hover:text-ink">
                    {versoes ? tr("Hide versions") : tr("See versions")}
                  </button>
                </div>
                {versoes && (
                  <ul className="anim-fade-up mt-3 space-y-2">
                    {versoes.length === 0 && <li className="text-sm text-muted">{tr("No saved versions yet.")}</li>}
                    {versoes.map((v, i) => (
                      <li key={v.id} className="rounded-xl border border-line bg-paper p-3 text-sm">
                        <p className="text-xs text-muted">{i === 0 ? tr("Current ·") + " " : ""}{tr(ORIGEM[v.origem])} · {formatarData(v.created_at, locale)}</p>
                        <div className="mt-1">{v.fontes?.length ? <TextoComCitacoes texto={v.texto} fontes={v.fontes} /> : <p className="whitespace-pre-wrap">{limparCitacoes(v.texto)}</p>}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{tr("Why it's linked to other notes")}</p>
                <ListaConexoes notaId={nota.id} conexoes={conexoes} notas={notas} />
              </div>

              <div className="flex items-center gap-4 border-t border-line pt-3 text-sm">
                <button onClick={abrirEdicao} className="press inline-flex items-center gap-1.5 text-muted hover:text-ink"><Icon nome="editar" className="h-4 w-4" /> {tr("Edit")}</button>
                {confirmaApagar ? (
                  <span className="anim-fade-in inline-flex items-center gap-3">
                    <button onClick={aoApagar} className="press font-medium text-red-700 dark:text-red-300">{tr("Delete for good")}</button>
                    <button onClick={() => setConfirmaApagar(false)} className="press text-muted">{tr("Cancel")}</button>
                  </span>
                ) : (
                  <button onClick={() => setConfirmaApagar(true)} className="press inline-flex items-center gap-1.5 text-muted hover:text-ink"><Icon nome="apagar" className="h-4 w-4" /> {tr("Delete")}</button>
                )}
              </div>
            </>
          )}
          {erro && <p className="rounded-xl bg-accent-soft p-3 text-sm">{erro}</p>}
        </div>
      )}
    </li>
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
  const [destaque, setDestaque] = useState<string | null>(null);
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
      return;
    }
    const t = setTimeout(async () => {
      setBuscando(true);
      try {
        const r = await buscar(q);
        setAchados({ ids: r.resultados.map((x) => x.id), semantica: r.semantica });
      } catch {
        const min = q.toLowerCase();
        setAchados({ ids: (notasRef.current ?? []).filter((n) => n.conteudo.toLowerCase().includes(min)).map((n) => n.id), semantica: false });
      }
      setBuscando(false);
    }, 600);
    return () => clearTimeout(t);
  }, [busca]);

  // Abre e rola até a nota indicada em #id.
  const irParaHash = useCallback(() => {
    const id = window.location.hash.replace("#", "");
    if (!id) return;
    setAberta(id);
    setDestaque(id);
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    setTimeout(() => setDestaque(null), 2500);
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
    return tag ? base.filter((n) => n.tags.includes(tag)) : base;
  }, [notas, achados, tag]);

  function exportar(formato: "md" | "json" | "obsidian") {
    const dia = new Date().toISOString().slice(0, 10);
    if (formato === "md") baixar(`second-brain-${dia}.md`, exportarMarkdown(notas ?? [], locale), "text/markdown");
    else if (formato === "obsidian") baixar(`second-brain-obsidian-${dia}.zip`, criarZip(montarCofre(notas ?? [], conexoes, locale)), "application/zip");
    else baixar(`second-brain-${dia}.json`, JSON.stringify({ notas, conexoes }, null, 2), "application/json");
    setMenuExport(false);
  }

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <ModoNotas atual="lista" />
        </div>
        <div className="relative">
          <button onClick={() => setMenuExport((v) => !v)} disabled={!notas?.length} className="press inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink disabled:opacity-40">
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
      </div>

      <div className="note-search relative mt-5"><Icon nome="busca" className="absolute left-4 top-4 size-5 text-muted"/>
        <input ref={campoBusca} aria-label={tr("Search notes")} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={tr("Search by word or by idea…")}
          className="w-full rounded-xl border border-line bg-card px-4 py-3 outline-none transition focus:border-accent" />
        {buscando && <span className="absolute right-4 top-3.5 text-xs text-muted">{tr("searching…")}</span>}
      </div>
      {achados && !achados.semantica && <p className="mt-2 text-xs text-muted">{tr("Searching by words only for now (search by meaning is unavailable at the moment).")}</p>}

      {todasTags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {todasTags.map((t) => (
            <button key={t} onClick={() => setTag(tag === t ? null : t)}
              className={`press rounded-full border px-3 py-1 text-sm ${tag === t ? "border-accent bg-accent text-paper" : "border-line text-muted hover:text-ink"}`}>#{t}</button>
          ))}
        </div>
      )}

      {erro && <p className="mt-4 rounded-xl bg-accent-soft p-3 text-sm">{erro}</p>}
      {!notas && <p className="mt-8 text-muted"><Pensando texto={tr("Loading")} /></p>}
      {notas && lista.length === 0 && (
        <p className="anim-fade-in mt-8 text-center text-muted">{notas.length === 0 ? tr("You haven't written any notes yet.") : tr("Nothing found.")}</p>
      )}

      {(() => {
        const visiveis = lista.filter((n) => !ocultas.has(n.id));
        if (!largo) return (
          <ul className="mt-5 space-y-3">
            {visiveis.map((n, i) => (
              <Cartao key={n.id} nota={n} notas={notas ?? []} conexoes={conexoes} indice={i}
                aberta={aberta === n.id} destaque={destaque === n.id}
                aoAlternar={() => setAberta(aberta === n.id ? null : n.id)} aoApagar={() => agendarExclusao(n.id)} recarregar={recarregar} />
            ))}
          </ul>
        );
        const sel = visiveis.find((n) => n.id === aberta) ?? visiveis[0];
        return (
          <div className="library mt-5 grid grid-cols-[19rem_minmax(0,1fr)] items-start gap-6">
            <ul className="max-h-[calc(100vh-14rem)] space-y-2 overflow-y-auto pr-1">
              {visiveis.map((n) => (
                <li key={n.id}>
                  <button onClick={() => setAberta(n.id)} aria-current={sel?.id === n.id}
                    className={`press flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition ${sel?.id === n.id ? "item-ativo border-transparent" : "border-line bg-card hover:border-accent/50"}`}>

                    <span className="min-w-0 flex-1">
                      <span className="entry-meta"><strong>{passagemPrincipal(n)?.rotulo ?? tr("Reflection")}</strong>{formatarData(n.created_at, locale)}</span>
                      <span className="line-clamp-2 text-sm leading-relaxed">{n.conteudo}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {sel && (
              <ul className="sticky top-6">
                <Cartao key={sel.id} nota={sel} notas={notas ?? []} conexoes={conexoes} indice={0}
                  aberta destaque={destaque === sel.id} aoAlternar={() => undefined}
                  aoApagar={() => agendarExclusao(sel.id)} recarregar={recarregar} />
              </ul>
            )}
          </div>
        );
      })()}
      {erroApagar && <p className="mt-4 rounded-xl bg-accent-soft p-3 text-sm">{erroApagar}</p>}
      {desfazer && (
        <div role="status" className="anim-fade-up glass fixed bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-4 rounded-2xl px-4 py-3 text-sm shadow-lg md:bottom-8">
          <span>{tr("Note deleted.")}</span>
          <button onClick={() => desfazerExclusao(desfazer)} className="press font-medium text-accent">{tr("Undo")}</button>
        </div>
      )}
    </div>
  );
}
