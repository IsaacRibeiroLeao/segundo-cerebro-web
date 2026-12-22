"use client";
import { Progress } from "@/components/Controls";
import { useLegal } from "@/components/LegalGate";
import { useLanguage } from "@/components/Language";

import { AnimatedLandscape } from "@/components/AnimatedLandscape";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState,useContext,useMemo } from "react";
import {Conta} from "@/components/Conta";
import {accountStorage,LOCAL_KEYS} from "@/lib/client/account-storage";
import { supabase } from "@/lib/supabase";
import {
  parseLista,
  processarNota,
  reprocessarPendentes,
  type ResultadoProcesso,
} from "@/lib/cerebro";
import { useDados } from "@/lib/dados";
import { passagemPrincipal } from "@/lib/types";
import { ListaFontes, TextoComCitacoes } from "@/components/Citacoes";
import { Icon } from "@/components/Icon";
import { Passagem } from "@/components/Passagem";
import { Pensando } from "@/components/Pensando";
import { RevisaoCard } from "@/components/RevisaoCard";
import { TagsSugeridas } from "@/components/TagsSugeridas";
import { usePerfil } from "@/lib/perfil";
import { useDitado } from "@/components/useDitado";

import { useLeitura } from "@/lib/leitura";
import { NOMES_LIVROS, TOTAL_CAPITULOS, proximoNaoLido } from "@/lib/livros";

function saudacao() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const RASCUNHO = LOCAL_KEYS.draft;

function estatisticas(datas: string[]) {
  const inicio = new Date();
  inicio.setDate(inicio.getDate() - 6);
  const agora = inicio.setHours(0, 0, 0, 0);
  return {
    semana: datas.filter((d) => new Date(d).getTime() >= agora).length,
    sequencia: diasSeguidos(datas),
  };
}

// Dias seguidos (até hoje ou ontem) com ao menos uma nota.
function diasSeguidos(datas: string[]) {
  const dia = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const set = new Set(datas.map((d) => dia(new Date(d))));
  const c = new Date();
  if (!set.has(dia(c))) c.setDate(c.getDate() - 1);
  let n = 0;
  while (set.has(dia(c))) {
    n++;
    c.setDate(c.getDate() - 1);
  }
  return n;
}

export default function Hoje() {
  const { tr, locale } = useLanguage();
  const {state:legal}=useLegal();
  const account=useContext(Conta);const storage=useMemo(()=>accountStorage(account),[account]);
  const { notas, recarregar } = useDados();
  const [conteudo, setConteudo] = useState("");
  const [refs, setRefs] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const [tags, setTags] = useState("");
  const [fase, setFase] = useState<"livre" | "guardando">("livre");
  const [conectando, setConectando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendenteId, setPendenteId] = useState<string | null>(null);
  const [resultado, setResultado] = useState<
    (ResultadoProcesso & { notaId: string }) | null
  >(null);
  const [analisando, setAnalisando] = useState(false);
  const tentou = useRef(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const { lidos } = useLeitura();
  const rascunhoPronto = useRef(false);

  // Rascunho: o que está sendo escrito sobrevive a trocar de aba ou recarregar.
  useEffect(() => {
    try {
      const r = JSON.parse(storage.get(RASCUNHO) ?? "null");
      if (r) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setConteudo(typeof r.conteudo==="string"?r.conteudo:"");
        setRefs(typeof r.refs==="string"?r.refs:"");
        setTags(typeof r.tags==="string"?r.tags:"");
      }
    } catch {
      /* rascunho ilegível: ignora */
    }
    rascunhoPronto.current = true;
  }, [storage]);
  useEffect(() => {
    if (!rascunhoPronto.current) return;
    const t = setTimeout(() => {
      try {
        if (conteudo || refs || tags)
          storage.set(
            RASCUNHO,
            JSON.stringify({ conteudo, refs, tags }),
          );
        else storage.remove(RASCUNHO);
      } catch {
        /* sem armazenamento: tudo bem */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [conteudo, refs, tags, storage]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("novo"))
      campo.current?.focus();
  }, []);

  const ditado = useDitado((t) => setConteudo((c) => (c ? `${c} ${t}` : t)), locale);

  // Notas antigas sem análise: processa em segundo plano, poucas por vez.
  const pendentes =
    notas?.filter((n) => !n.processada_em && n.id !== pendenteId).length ?? 0;
  useEffect(() => {
    if (!legal?.ai || !pendentes || tentou.current) return;
    tentou.current = true;
    setAnalisando(true);
    reprocessarPendentes()
      .catch(() => undefined)
      .finally(async () => {
        await recarregar();
        setAnalisando(false);
      });
  }, [pendentes, recarregar, legal?.ai]);

  async function conectar(notaId: string) {
    setConectando(true);
    setResultado(null);
    try {
      const r = await processarNota(notaId);
      setResultado({ ...r, notaId });
      setPendenteId(null);
    } catch (e) {
      setPendenteId(notaId);
      setErro(`${tr("Note saved, but the analysis failed")}: ${(e as Error).message}`);
    }
    await recarregar();
    setConectando(false);
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!legal?.study || !conteudo.trim() || fase !== "livre") return;
    setErro(null);
    setResultado(null);
    setFase("guardando");
    const { data, error } = await supabase
      .from("sc_notas")
      .insert({
        conteudo: conteudo.trim(),
        referencias: parseLista(refs),
        tags: parseLista(tags, true),
      })
      .select("id")
      .single();
    if (error || !data) {
      setErro(error?.message ?? tr("Couldn't save."));
      setFase("livre");
      return;
    }
    setConteudo("");
    setRefs("");
    setTags("");
    try {
      storage.remove(RASCUNHO);
    } catch {
      /* sem armazenamento: tudo bem */
    }
    await recarregar();
    // Libera o formulário já: a análise chega em seguida, sem prender a pessoa.
    setFase("livre");
    if (legal.ai) void conectar(data.id);
  }

  const notaResultado = resultado
    ? notas?.find((n) => n.id === resultado.notaId)
    : undefined;
  const recentes = notas?.slice(0, 3) ?? [];
  const firstReflection = notas !== null && notas !== undefined && notas.length === 0;
  const { perfil } = usePerfil();
  const hoje = new Date();
  const ontem = new Date(hoje);
  ontem.setDate(hoje.getDate() - 1);

  function dataNota(timestamp: string) {
    const data = new Date(timestamp);
    if (data.toDateString() === hoje.toDateString()) return tr("Today");
    if (data.toDateString() === ontem.toDateString()) return tr("Yesterday");
    return data.toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: data.getFullYear() === hoje.getFullYear() ? undefined : "numeric",
    });
  }

  const nomeUsuario = perfil?.nome?.split(" ")[0];
  const { semana, sequencia } = estatisticas(
    notas?.map((n) => n.created_at) ?? [],
  );
  const lidosN = lidos?.size ?? 0;
  const proximo = lidos ? proximoNaoLido(lidos) : null;

  return (
    <div>
      <header className="welcome">
        <p>
          <Icon nome="amanhecer" />
          <span>{hoje.toLocaleDateString(locale, {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}</span>
        </p>
        <h1>
          {tr(saudacao())}
          {nomeUsuario ? `, ${nomeUsuario}` : ""}.
        </h1>
      </header>
      {lidosN > 0 && proximo && <Link className="resume-reading" href={`/biblia?livro=${proximo.livro}&capitulo=${proximo.capitulo}`}>
        <Icon nome="livro" />{tr("Continue reading")}
        <strong>{NOMES_LIVROS[proximo.livro]} {proximo.capitulo}</strong><Icon nome="avancar" />
      </Link>}
      <div className="study">
        <div className="study-writing min-w-0">
          <form className="panel journal" onSubmit={salvar}>
            <div className="flex items-center justify-between">
              <h2>
                <Icon nome="pena" />
                {tr(firstReflection ? "Your first reflection" : "New reflection")}
              </h2>
              {legal?.study && ditado.suportado && (
                <button
                  type="button"
                  onClick={ditado.alternar}
                  aria-pressed={ditado.ativo}
                  aria-label={
                    ditado.ativo ? tr("Stop listening") : tr("Dictate by voice")
                  }
                  title={ditado.ativo ? tr("Stop listening") : tr("Dictate by voice (your browser may process the audio)")}
                  className={`press relative size-10 justify-center rounded-full ${ditado.ativo ? "bg-accent text-paper" : "bg-accent-soft text-accent hover:text-ink"}`}
                >
                  {ditado.ativo && (
                    <span
                      className="anim-breathe absolute inset-0 rounded-full bg-accent"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative">
                    <Icon nome="microfone" className="h-5 w-5" />
                  </span>
                </button>
              )}
            </div>
            {firstReflection && <p className="text-muted text-xs mb-2">{tr("Just write a few sentences about what you learned. Passages and tags are optional.")}</p>}
            <div className="relative">
              <textarea
                ref={campo}
                value={conteudo}
                onChange={(e) => setConteudo(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                aria-label={tr("Your note")}
                placeholder={tr("What did the Holy Spirit bring to mind today?")}
                rows={4}
                className="w-full resize-y bg-transparent font-serif text-lg leading-relaxed outline-none placeholder:text-muted/70"
              />
            </div>
            {ditado.erro && <p className="text-xs text-muted">{ditado.erro}</p>}

            {firstReflection && !showDetails && !refs && !tags && <button type="button" className="press text-xs text-accent py-3" onClick={() => setShowDetails(true)}><Icon nome="mais" className="size-4" />{tr("Add passages or tags (optional)")}</button>}
            {(!firstReflection || showDetails || !!refs || !!tags) && <div className="details">
              <label>
                <Icon nome="livro" />
                <input
                  value={refs}
                  onChange={(e) => setRefs(e.target.value)}
                  aria-label={tr("Bible passages, separated by commas")}
                  placeholder={tr("Add passage")}
                />
              </label>
              <label>
                <Icon nome="tag" />
                <input
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  aria-label={tr("Tags, separated by commas")}
                  placeholder={tr("Add tags")}
                />
              </label>
            </div>}
            <footer>
              <span><kbd>Ctrl</kbd> + <kbd>Enter</kbd> {tr("to save")}</span>
              <button
                disabled={!legal?.study || fase !== "livre" || !conteudo.trim()}
                className="action action-primary"
              >
                <Icon nome="mapa" className="size-4" />
                {fase === "guardando" ? tr("Saving…") : tr(legal?.ai?"Save and connect":"Save note")}
              </button>
            </footer>
          </form>

          {conectando && (
            <p className="anim-fade-in mt-5 text-sm">
              <Pensando texto={tr("Looking for links to what you've already written")} />
            </p>
          )}
          {analisando && !conectando && (
            <p className="anim-fade-in mt-5 text-sm">
              <Pensando texto={tr("Analyzing your older notes")} />
            </p>
          )}
          {erro && (
            <div role="alert" className="notice anim-fade-up mt-4">
              {erro}
              {pendenteId && (
                <button
                  onClick={() => {
                    setErro(null);
                    conectar(pendenteId);
                  }}
                  className="press ml-3 font-medium text-accent underline-offset-4 hover:underline"
                >
                  {tr("Try again")}
                </button>
              )}
            </div>
          )}

          {resultado && (
            <section className="study-result anim-fade-up mt-6 space-y-4 rounded-2xl border border-accent/40 bg-accent-soft p-5">
              <div className="flex items-center gap-2">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5 text-accent"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path className="anim-check" d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
                <p className="text-xs font-medium uppercase tracking-wide text-accent">
                  {tr("Note saved and connected")}
                </p>
              </div>

              {resultado.passagem && (
                <div>
                  <p className="mb-1.5 text-xs text-muted">
                    {tr("To give your note context:")}
                  </p>
                  <Passagem
                    rotulo={resultado.passagem.ref}
                    sugerida
                    motivo={resultado.passagem.motivo}
                  />
                </div>
              )}

              <div>
                <TextoComCitacoes
                  texto={resultado.reflexao}
                  fontes={resultado.fontes}
                />
                <ListaFontes
                  fontes={resultado.fontes.filter((f) => f.motivo)}
                />
              </div>

              {notaResultado && (
                <TagsSugeridas nota={notaResultado} aoMudar={recarregar} />
              )}

              <Link
                href="/conversar"
                className="press inline-block text-sm font-medium text-accent underline-offset-4 hover:underline"
              >
                {tr("I want to think more about this →")}
              </Link>
            </section>
          )}

        </div>
        {lidos && notas && (
          <section className="panel journey">
            <AnimatedLandscape variant="hills">
              <p>
                <Icon nome="livro" />
                {proximo ? tr("Continue reading") : tr("Reading complete")}
              </p>
              {proximo ? (
                <Link
                  href={`/biblia?livro=${proximo.livro}&capitulo=${proximo.capitulo}`}
                >
                  {NOMES_LIVROS[proximo.livro]} {proximo.capitulo}
                  <Icon nome="seta" />
                </Link>
              ) : (
                <Link href="/biblia">
                  {tr("Bible")} <Icon nome="seta" />
                </Link>
              )}
            </AnimatedLandscape>
            <div className="progress">
              <p>
                {lidosN} {tr("of")} {TOTAL_CAPITULOS.toLocaleString(locale)}{" "}
                {tr("chapters")}{" "}
                <b>{Math.round((100 * lidosN) / TOTAL_CAPITULOS)}%</b>
              </p>
              <Progress
                value={lidosN}
                max={TOTAL_CAPITULOS}
                label={tr("Chapters read")}
              />
            </div>
          </section>
        )}
        <section className="panel recent">
          <div className="flex items-center justify-between">
            <h2><Icon nome="notas" />{tr("Latest notes")}</h2>
            <Link href="/notas" className="text-sm text-muted hover:text-ink">
              {tr("View all →")}
            </Link>
          </div>
          {notas && recentes.length === 0 ? (
            <div className="mt-4 flex flex-col items-center text-center">
              <Image
                src="/icons/ilustracao-vazio.png"
                alt=""
                width={220}
                height={220}
                className="anim-fade-up"
              />
              <p className="mt-2 text-muted">{tr("Your first note starts here.")}</p>
              <button className="action action-outline mt-4" onClick={() => campo.current?.focus()}>{tr("New note")}</button>
            </div>
          ) : (
            <ul className="entries">
              {recentes.map((n, i) => {
                const p = passagemPrincipal(n);
                return (
                  <li
                    key={n.id}
                    className="anim-fade-up"
                    style={{ animationDelay: `${i * 60}ms` }}
                  >
                    <Link href={`/notas#${n.id}`}>
                      <span className="entry-meta">
                        <strong>
                          {p
                            ? p.rotulo + (p.sugerida ? ` (${tr("suggested")})` : "")
                            : tr("Reflection")}
                        </strong>
                        <time dateTime={n.created_at}>{dataNota(n.created_at)}</time>
                      </span>
                      <span className="truncate block">{n.conteudo}</span>
                      {n.tags.length > 0 && (
                        <span className="topics">
                          {n.tags.slice(0, 3).map((t) => (
                            <span key={t}>#{t}</span>
                          ))}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <aside className="reading">
          {lidos && notas && (
            <>
              <section className="panel week">
                <h2><Icon nome="calendario" />{tr("Last 7 days")}</h2>
                <div className="days">
                  {Array.from({ length: 7 }, (_, i) => {
                    const d = new Date(hoje);
                    d.setDate(d.getDate() - 6 + i);
                    const marked = notas.some(
                      (n) =>
                        new Date(n.created_at).toDateString() ===
                        d.toDateString(),
                    );
                    return (
                      <span
                        key={i}
                        aria-label={
                          d.toLocaleDateString(locale, { dateStyle: "full" }) +
                          (marked ? tr(", note written") : tr(", no note"))
                        }
                      >
                        {d.toLocaleDateString(locale, { weekday: "narrow" })}
                        <i className={marked ? "marked" : ""}>
                          {marked ? <Icon nome="check" className="size-5" /> : d.getDate()}
                        </i>
                      </span>
                    );
                  })}
                </div>
                <div className="stats">
                  <span>
                    <b>{semana}</b> {semana === 1 ? tr("note") : tr("notes")}
                  </span>
                  <span>
                    <b>{sequencia}</b> {sequencia === 1 ? tr("day in a row") : tr("day streak")}
                  </span>
                </div>
              </section>
            </>
          )}
          <RevisaoCard />
        </aside>
      </div>
    </div>
  );
}
