"use client";
import { useLegal } from "@/components/LegalGate";
import { useLanguage } from "@/components/Language";

import { useState } from "react";
import { AnimatedLandscape } from "@/components/AnimatedLandscape";
import { supabase } from "@/lib/supabase";
import { formatarData, parseLista, processarNota } from "@/lib/cerebro";
import type { Conexao, Nota, Reflexao } from "@/lib/types";
import { ListaConexoes } from "@/components/Conexoes";
import { Icon } from "@/components/Icon";
import { ShareReflection } from "./ShareReflection";
import { Passagem } from "@/components/Passagem";
import { Pensando } from "@/components/Pensando";
import { passagemPrincipal } from "@/lib/types";
import { TagsSugeridas } from "@/components/TagsSugeridas";
import { TextoComCitacoes } from "@/components/Citacoes";
import { limparCitacoes } from "@/lib/texto";

const ORIGEM: Record<Reflexao["origem"], string> = { auto: "On save", edicao: "After editing", manual: "Requested by you" };

export function Cartao({
  nota, notas, conexoes, aoApagar, recarregar,
}: {
  nota: Nota; notas: Nota[]; conexoes: Conexao[];
  aoApagar: () => void; recarregar: () => Promise<void>;
}) {
  const { tr, locale } = useLanguage();
  const {state:legal}=useLegal();
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  const [refs, setRefs] = useState("");
  const [tags, setTags] = useState("");
  const [ocupado, setOcupado] = useState<null | "salvando" | "refletindo">(null);
  const [erro, setErro] = useState<string | null>(null);
  const [versoes, setVersoes] = useState<Reflexao[] | null>(null);
  const [confirmaApagar, setConfirmaApagar] = useState(false);

  const principal = passagemPrincipal(nota);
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
    if (!legal?.study || !texto.trim()) return;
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
      if (legal.ai) await processarNota(nota.id, "edicao");
    } catch (e) {
      setErro(`${tr("Changes saved, but the new reflection failed")}: ${(e as Error).message}`);
    }
    setVersoes(null);
    await recarregar();
    setOcupado(null);
  }

  async function novaReflexao() {
    if(!legal?.ai)return;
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
    <article className="panel note-sheet" id={nota.id}>
      <AnimatedLandscape variant="hills">
        <div className="note-top">
          <time dateTime={nota.created_at}><Icon nome="calendario" />
            {new Date(nota.created_at).toLocaleDateString(locale, {dateStyle: "long"})}
          </time>
          {!editando && (
            <div className="note-actions">
              <ShareReflection note={nota} />
              <button onClick={abrirEdicao} disabled={!legal?.study || !!ocupado} aria-label={tr("Edit")}>
                <Icon nome="editar" className="size-4" /><span>{tr("Edit")}</span>
              </button>
              <details onToggle={e => {if (!e.currentTarget.open) setConfirmaApagar(false);}}
                onKeyDown={e => {if(e.key === "Escape") e.currentTarget.open = false;}}
                onBlur={e => {if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;}}>
                <summary aria-label={tr("More options")}>•••</summary>
                <div>
                  {confirmaApagar ? <>
                    <button onClick={aoApagar} className="danger-text">{tr("Delete for good")}</button>
                    <button onClick={() => setConfirmaApagar(false)}>{tr("Cancel")}</button>
                  </> : <button disabled={!!ocupado} onClick={() => setConfirmaApagar(true)} className="danger-text"><Icon nome="apagar" />{tr("Delete")}</button>}
                </div>
              </details>
            </div>
          )}
        </div>
        <h2>{principal?.rotulo ?? tr("Reflection")}</h2>
        {principal?.sugerida && <span className="text-xs">✦ {tr("suggested")}</span>}
      </AnimatedLandscape>
      <div className="note-body">
          {editando ? (
            <div className="space-y-2">
              <textarea aria-label={tr("Note text")} value={texto} onChange={(e) => setTexto(e.target.value)} rows={6}
                className="field w-full resize-y" />
              <div className="grid gap-2 sm:grid-cols-2">
                <input aria-label={tr("Passage")} value={refs} onChange={(e) => setRefs(e.target.value)} placeholder={tr("Passage (optional)")}
                  className="field" />
                <input aria-label={tr("Tags")} value={tags} onChange={(e) => setTags(e.target.value)} placeholder={tr("Tags")}
                  className="field" />
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={salvarEdicao} disabled={!texto.trim() || ocupado !== null} className="action action-primary">{tr(legal?.ai?"Save and redo reflection":"Save note")}</button>
                <button onClick={() => setEditando(false)} className="action action-outline">{tr("Cancel")}</button>
              </div>
            </div>
          ) : (
            <>
              <p className="note-text">{nota.conteudo}</p>
              {nota.tags.length > 0 && <div className="note-tags">{nota.tags.map(t => <span key={t}>#{t}</span>)}</div>}
              {nota.sc_nota_refs.length > 0 && (
                <details className="note-context">
                  <summary><Icon nome="livro" />{tr("Passage and context")}<Icon nome="seta" /></summary>
                  <div className="flex flex-wrap gap-2">
                    {refsUsuario.map((r) => <Passagem key={r.rotulo} rotulo={r.rotulo} />)}
                    {refsIa.map((r) => <Passagem key={r.rotulo} rotulo={r.rotulo} sugerida motivo={nota.passagem_ia?.motivo} />)}
                  </div>
                </details>
              )}

              <TagsSugeridas nota={nota} aoMudar={recarregar} />

              <section className="reflection-box">
                <h3><Icon nome="pro" />{tr("Reflection")}</h3>
                {ocupado === "refletindo" ? (
                  <p className="mt-2"><Pensando texto={tr("Thinking again about this note")} /></p>
                ) : nota.reflexao ? (
                  nota.reflexao_fontes?.length ? <div className="mt-2"><TextoComCitacoes texto={nota.reflexao} fontes={nota.reflexao_fontes} /></div> : <p className="mt-2 whitespace-pre-wrap leading-relaxed">{limparCitacoes(nota.reflexao)}</p>
                ) : (
                  <p className="mt-2 text-sm text-muted">{tr("No reflection yet.")}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-3 text-sm">
                  <button onClick={novaReflexao} disabled={!legal?.ai || ocupado !== null} className="press inline-flex items-center gap-1.5 text-accent hover:underline disabled:opacity-50">
                    <Icon nome="refazer" className="h-4 w-4" /> {tr("Generate new reflection")}
                  </button>
                  <button onClick={() => (versoes ? setVersoes(null) : carregarVersoes())} className="inline-flex items-center gap-1.5 text-accent hover:underline">
                    <Icon nome="tempo" className="size-4" />{versoes ? tr("Hide versions") : tr("See versions")}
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
              </section>
              <section className="note-links">
                <h3><Icon nome="mapa" />{tr("Connections to this note")}</h3>
                <ListaConexoes notaId={nota.id} conexoes={conexoes} notas={notas} />
              </section>
            </>
          )}
          {erro && <p role="alert" className="notice">{erro}</p>}
      </div>
    </article>
  );
}

