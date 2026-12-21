"use client";
import { useLanguage } from "@/components/Language";

import Link from "next/link";
import { AnimatedLandscape } from "@/components/AnimatedLandscape";
import { Icon, IconPath } from "@/components/Icon";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Conta } from "@/components/Conta";
import { useOrganizacao } from "./useOrganizacao";
import { useContext, useMemo, useRef, useState } from "react";
import { formatarData } from "@/lib/cerebro";
import { useDados } from "@/lib/dados";
import { calcularLayout, corDoTema } from "@/lib/grafo";
import {
  GRUPO,
  NOMES_LIVROS,
  passagemPrincipal,
  type Conexao,
  type GrupoConexao,
  type Nota,
} from "@/lib/types";
import { ROTULO_GRUPO } from "@/components/Conexoes";
import { Passagem } from "@/components/Passagem";
import { Pensando } from "@/components/Pensando";

const L = 900;
const A = 620;

type No = {
  nota: Nota;
  x: number;
  y: number;
  r: number;
  cor: string;
  grau: number;
  etiqueta: string;
  tema: string | null;
};
type Aresta = {
  chave: string;
  a: string;
  b: string;
  conexoes: Conexao[];
  peso: number;
  grupo: GrupoConexao;
};

const ESTILO_GRUPO: Record<GrupoConexao, { cor: string; dash?: string }> = {
  sentido: { cor: "var(--accent)" },
  passagem: { cor: "var(--sage)", dash: "7 5" },
  tema: { cor: "var(--muted)", dash: "2 5" },
};
const PRIORIDADE: GrupoConexao[] = ["passagem", "sentido", "tema"];

const PERIODOS = [
  { id: "30", nome: "30 days", dias: 30 },
  { id: "90", nome: "90 days", dias: 90 },
  { id: "365", nome: "1 year", dias: 365 },
  { id: "tudo", nome: "All time", dias: 0 },
];

function etiqueta(n: Nota) {
  const p = passagemPrincipal(n);
  if (p) return p.rotulo;
  const palavras = n.conteudo
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 3)
    .join(" ");
  return palavras.length > 22 ? `${palavras.slice(0, 21)}…` : palavras;
}

type Selecao = { tipo: "no" | "aresta"; id: string };

function Linha({ grupo }: { grupo: GrupoConexao }) {
  const { cor, dash } = ESTILO_GRUPO[grupo];
  return (
    <svg width="30" height="8" aria-hidden="true">
      <line
        x1="2"
        y1="4"
        x2="28"
        y2="4"
        stroke={cor}
        strokeWidth="2.4"
        strokeDasharray={dash}
        strokeLinecap="round"
      />
    </svg>
  );
}

// Alguns navegadores ignoram touch-action nos grupos internos do SVG.
// Preserve a rolagem da página quando o toque começar no fundo do mapa.
function prepararToque(svg: SVGSVGElement | null) {
  if (!svg) return;
  function mover(e: TouchEvent) {
    if (e.cancelable && e.target instanceof Element && e.target.closest(".map-node"))
      e.preventDefault();
  }
  svg.addEventListener("touchmove", mover, { passive: false });
  return () => svg.removeEventListener("touchmove", mover);
}

export default function Mapa() {
  const { tr, locale } = useLanguage();
  const { notas, conexoes, erro } = useDados();
  const [periodo, setPeriodo] = useState("tudo");
  const [tag, setTag] = useState<string | null>(null);
  const [grupos, setGrupos] = useState<Record<GrupoConexao, boolean>>({
    sentido: true,
    passagem: true,
    tema: true,
  });
  const [soConectadas, setSoConectadas] = useState(false);
  const [escolha, setEscolha] = useState<Selecao | null>();
  const painel = useRef<HTMLElement>(null);
  const mapa = useRef<HTMLDivElement>(null);

  function selecionar(valor: Selecao | null) {
    setEscolha(valor);
    requestAnimationFrame(() => {
      const alvo = valor ? painel.current : mapa.current;
      if (!alvo) return;
      alvo.focus({ preventScroll: true });
      if (window.matchMedia("(max-width: 1099px)").matches) {
        alvo.scrollIntoView({ block: "start" });
      }
    });
  }
  const [hover, setHover] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  const todasTags = useMemo(() => {
    const f = new Map<string, number>();
    for (const n of notas ?? [])
      for (const t of n.tags) f.set(t, (f.get(t) ?? 0) + 1);
    return [...f.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([t]) => t);
  }, [notas]);

  const [agora] = useState(() => Date.now());
  const layout = useOrganizacao(useContext(Conta), notas);
  const { nos: automaticos, arestas, temas } = useMemo(() => {
    const dias = PERIODOS.find((p) => p.id === periodo)?.dias ?? 0;
    const corte = dias ? agora - dias * 86400000 : 0;
    let base = (notas ?? []).filter(
      (n) => new Date(n.created_at).getTime() >= corte,
    );
    if (tag) base = base.filter((n) => n.tags.includes(tag));
    const ids = new Set(base.map((n) => n.id));

    // Uma aresta por par, guardando todos os motivos.
    const porPar = new Map<string, Aresta>();
    for (const c of conexoes) {
      if (!grupos[GRUPO[c.tipo]] || !ids.has(c.a) || !ids.has(c.b)) continue;
      const chave = `${c.a}|${c.b}`;
      const atual = porPar.get(chave) ?? {
        chave,
        a: c.a,
        b: c.b,
        conexoes: [],
        peso: 0,
        grupo: GRUPO[c.tipo],
      };
      atual.conexoes.push(c);
      atual.peso = Math.max(atual.peso, c.peso);
      if (PRIORIDADE.indexOf(GRUPO[c.tipo]) < PRIORIDADE.indexOf(atual.grupo))
        atual.grupo = GRUPO[c.tipo];
      porPar.set(chave, atual);
    }
    const arestasTodas = [...porPar.values()];
    const grau = new Map<string, number>();
    for (const e of arestasTodas) {
      grau.set(e.a, (grau.get(e.a) ?? 0) + 1);
      grau.set(e.b, (grau.get(e.b) ?? 0) + 1);
    }
    if (soConectadas) base = base.filter((n) => grau.get(n.id));
    const idx = new Map(base.map((n, i) => [n.id, i]));
    const arestasVisiveis = arestasTodas.filter(
      (e) => idx.has(e.a) && idx.has(e.b),
    );
    const pos = calcularLayout(
      base.length,
      arestasVisiveis.map((e) => ({
        a: idx.get(e.a)!,
        b: idx.get(e.b)!,
        s: e.peso,
      })),
      L,
      A,
    );

    const nosCalc: No[] = base.map((n, i) => {
      const p = passagemPrincipal(n);
      const livro = n.sc_nota_refs[0]
        ? NOMES_LIVROS[n.sc_nota_refs[0].livro]
        : null;
      const tema = n.tags[0] ?? livro;
      const g = grau.get(n.id) ?? 0;
      return {
        nota: n,
        x: pos[i].x,
        y: pos[i].y,
        r: Math.min(26, 11 + 3.2 * Math.sqrt(g)),
        cor: corDoTema(tema),
        grau: g,
        etiqueta: etiqueta(n),
        tema: p || tema ? tema : null,
      };
    });
    // Em mapas pequenos, distribui as notas ao redor do ponto central.
    if (nosCalc.length >= 4 && nosCalc.length <= 6) {
      const centro = nosCalc.reduce((a, b) => (a.grau >= b.grau ? a : b));
      if (centro.grau >= nosCalc.length - 2) {
        centro.x = L / 2;
        centro.y = A / 2;
        const anel = nosCalc.filter((n) => n !== centro);
        anel.forEach((n, i) => {
          const angulo = ((i * 2 + 1) * Math.PI) / anel.length;
          n.x = centro.x + 195 * Math.cos(angulo);
          n.y = centro.y + 195 * Math.sin(angulo);
        });
      }
    }
    const t = new Map<string, string>();
    for (const n of nosCalc) if (n.tema && !t.has(n.tema)) t.set(n.tema, n.cor);
    return {
      nos: nosCalc,
      arestas: arestasVisiveis,
      temas: [...t.entries()].slice(0, 8),
    };
  }, [agora, notas, conexoes, periodo, tag, grupos, soConectadas]);

  const nos = automaticos.map((n) => {
    const id = n.nota.id;
    const ponto = layout.previa?.id === id ? layout.previa.ponto : layout.salvas[id];
    return ponto ? { ...n, x: ponto.x, y: ponto.y } : n;
  });
  const porId = new Map(nos.map((n) => [n.nota.id, n]));
  // undefined escolhe a nota mais conectada. null mantém o painel fechado.
  const inicial = nos.reduce<No | undefined>(
    (melhor, n) => (!melhor || n.grau > melhor.grau ? n : melhor),
    undefined,
  );
  const arestaSel =
    escolha?.tipo === "aresta"
      ? arestas.find((e) => e.chave === escolha.id)
      : undefined;
  const noSel =
    escolha === undefined
      ? inicial
      : escolha?.tipo === "no"
        ? porId.get(escolha.id)
        : undefined;
  const foco = layout.previa?.id ?? hover ?? noSel?.nota.id;
  const vizinhos = new Set<string>();
  if (foco) {
    vizinhos.add(foco);
    for (const e of arestas) {
      if (e.a === foco) vizinhos.add(e.b);
      if (e.b === foco) vizinhos.add(e.a);
    }
  }
  const mostrarRotulos = nos.length <= 36;
  // A prévia do arraste não altera a câmera. Ao soltar, só expandir
  // o enquadramento se a nota ultrapassou a área original.
  const xs = automaticos.map((n) => n.x);
  const ys = automaticos.map((n) => n.y);
  const left = nos.length ? Math.min(...xs) : 0;
  const right = nos.length ? Math.max(...xs) : L;
  const top = nos.length ? Math.min(...ys) : 0;
  const bottom = nos.length ? Math.max(...ys) : A;
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  let lado = Math.max(415, right - left + 180, bottom - top + 154);
  for (const n of automaticos) {
    const p = layout.salvas[n.nota.id];
    if (p) lado = Math.max(lado, 2 * (Math.abs(p.x - cx) + 80),
      2 * (cy - p.y + 44), 2 * (p.y - cy + 68));
  }
  const w = lado / zoom;
  const viewBox = [cx - w / 2, cy - w / 2, w, w].join(" ");

  function conexoesDoNo(id: string) {
    return arestas
      .filter((e) => e.a === id || e.b === id)
      .map((e) => ({ aresta: e, outro: e.a === id ? e.b : e.a }))
      .sort((x, y) => y.aresta.peso - x.aresta.peso);
  }

  return (
    <div>
      <div className="map-heading">
        <span>
          {nos.length} {tr(nos.length === 1 ? "note" : "notes")} ·{" "}
          {arestas.length}{" "}
          {tr(arestas.length === 1 ? "connection" : "connections")}
        </span>
        {nos.length > 0 && (
          <span id="map-help" role="status">
            {layout.pendente && !layout.erroSync
              ? tr("Saving positions…")
              : tr("Drag notes to organize the map.")}
          </span>
        )}
      </div>

      <div className="map-tools">
        <div className="periods">
          <div className="flex flex-wrap gap-2">
            {PERIODOS.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  setPeriodo(p.id);
                  setZoom(1);
                }}
                className="filter-chip"
                aria-pressed={periodo === p.id}
              >
                {tr(p.nome)}
              </button>
            ))}
          </div>
        </div>
        <details>
          <summary>
            <Icon nome="filtros" />
            {tr("Filters")}
            {tag ? " · #" + tag : ""}
          </summary>
          {todasTags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setTag(null)}
                className="filter-chip"
                aria-pressed={!tag}
              >
                {tr("All tags")}
              </button>
              {todasTags.map((t) => (
                <button
                  key={t}
                  onClick={() => setTag(tag === t ? null : t)}
                  className="filter-chip"
                  aria-pressed={tag === t}
                >
                  #{t}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {(Object.keys(ROTULO_GRUPO) as GrupoConexao[]).map((g) => (
              <button
                key={g}
                onClick={() => setGrupos((s) => ({ ...s, [g]: !s[g] }))}
                aria-pressed={grupos[g]}
                className={`press inline-flex items-center gap-2 rounded-full border px-3 py-1 ${grupos[g] ? "border-line text-ink" : "border-line text-muted opacity-60"}`}
              >
                <Linha grupo={g} />
                {tr(ROTULO_GRUPO[g].nome)}
              </button>
            ))}
            <label className="ml-1 inline-flex items-center gap-2 text-muted">
              <input
                type="checkbox"
                checked={soConectadas}
                onChange={(e) => setSoConectadas(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              {tr("Connected notes only")}
            </label>
          </div>
        </details>
      </div>

      {erro && (
        <p role="alert" className="mt-4 notice">
          {erro}
        </p>
      )}
      {!notas && (
        <p className="mt-8">
          <Pensando texto={tr("Building the map")} />
        </p>
      )}

      {notas && (
        <div className={noSel || arestaSel ? "map-grid selected" : "map-grid"}>
          <div className="panel graph overflow-hidden" ref={mapa} tabIndex={-1}>
            <div className="map-stage">
              {nos.some((n) => layout.salvas[n.nota.id]) && (
                <ConfirmAction
                  icon="mapa"
                  className="map-reset"
                  label={tr("Reset layout")}
                  title={tr("Reset the map on all devices?")}
                  description={tr("All notes will return to their automatic positions, including hidden notes. Your notes and connections will stay intact.")}
                  dismiss={tr("Keep layout")}
                  onConfirm={() => {
                    layout.restaurar();
                    setZoom(1);
                  }}
                />
              )}
              {nos.length === 0 ? (
                <p className="p-10 text-center text-muted">
                  {notas.length === 0
                    ? tr("The map appears once you write your first notes.")
                    : tr("Nothing in this selection.")}
                </p>
              ) : (
                <svg
                  ref={prepararToque}
                  viewBox={viewBox}
                  className="touch-manipulation"
                  role="group"
                  aria-label={tr("Map of connections between your notes")}
                  onClick={() => setEscolha(null)}
                >
                  <g>
                    {arestas.map((e) => {
                      const a = porId.get(e.a)!;
                      const b = porId.get(e.b)!;
                      const est = ESTILO_GRUPO[e.grupo];
                      const ativa = arestaSel === e;
                      const dim = foco
                        ? !(e.a === foco || e.b === foco)
                        : arestaSel
                          ? !ativa
                          : false;
                      return (
                        <g
                          key={e.chave}
                          style={{
                            opacity: dim ? 0.42 : 1,
                            transition: "opacity .2s",
                          }}
                        >
                          <line
                            x1={a.x}
                            y1={a.y}
                            x2={b.x}
                            y2={b.y}
                            stroke={est.cor}
                            strokeDasharray={est.dash}
                            strokeLinecap="round"
                            strokeWidth={(ativa ? 2 : 1) + 2.2 * e.peso}
                            opacity={ativa ? 1 : 0.75}
                          />
                          <line
                            x1={a.x}
                            y1={a.y}
                            x2={b.x}
                            y2={b.y}
                            stroke="transparent"
                            strokeWidth={16}
                            className="map-link cursor-pointer"
                            role="button"
                            tabIndex={0}
                            aria-label={a.etiqueta + " ↔ " + b.etiqueta}
                            onKeyDown={(ev) => {
                              if (ev.key === "Enter" || ev.key === " ") {
                                ev.preventDefault();
                                selecionar({ tipo: "aresta", id: e.chave });
                              }
                            }}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              selecionar({ tipo: "aresta", id: e.chave });
                            }}
                          >
                            <title>
                              {e.conexoes.map((c) => c.motivo).join(" · ")}
                            </title>
                          </line>
                          {e.conexoes.length > 1 && (
                            <g
                              transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2})`}
                              pointerEvents="none"
                            >
                              <circle
                                r="8"
                                fill="var(--card)"
                                stroke={est.cor}
                              />
                              <text
                                textAnchor="middle"
                                dy="3.5"
                                fontSize="10"
                                fill="var(--ink)"
                              >
                                {e.conexoes.length}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}
                  </g>
                  <g>
                    {nos.map((n, i) => {
                      const p = passagemPrincipal(n.nota);
                      const ativo = noSel === n;
                      const dim = foco ? !vizinhos.has(n.nota.id) : false;
                      const mostra =
                        mostrarRotulos || vizinhos.has(n.nota.id) || ativo;
                      const raio = n.r * (ativo ? 1.65 : 1.24);
                      const texto =
                        n.etiqueta.length > 19
                          ? n.etiqueta.slice(0, 18) + "…"
                          : n.etiqueta;
                      const largura = 18 + texto.length * 7.8;
                      return (
                        <g
                          key={n.nota.id}
                          transform={`translate(${n.x} ${n.y})`}
                          style={{
                            opacity: dim ? 0.6 : 1,
                            transition: "opacity .2s",
                          }}
                          className="map-node"
                          data-moving={layout.previa?.id === n.nota.id}
                          {...layout.eventos(n.nota.id, n)}
                          aria-describedby="map-help"
                          role="button"
                          tabIndex={0}
                          aria-label={n.etiqueta}
                          onKeyDown={(ev) => {
                            if (layout.mover(n.nota.id, n, ev.currentTarget.ownerSVGElement!, ev.key)) {
                              ev.preventDefault();
                            } else if (ev.key === "Enter" || ev.key === " ") {
                              ev.preventDefault();
                              selecionar({ tipo: "no", id: n.nota.id });
                            }
                          }}
                          onMouseEnter={() => setHover(n.nota.id)}
                          onMouseLeave={() => setHover(null)}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            if (ev.detail && layout.ignorarClique.current) return;
                            selecionar({ tipo: "no", id: n.nota.id });
                          }}
                        >
                          <g
                            className="anim-pop"
                            style={{
                              animationDelay: `${Math.min(i, 30) * 25}ms`,
                            }}
                          >
                            {ativo && (
                              <>
                                <circle
                                  r={raio + 17}
                                  fill="var(--accent)"
                                  opacity=".09"
                                />
                                <circle
                                  r={raio + 8}
                                  fill="var(--accent)"
                                  opacity=".15"
                                />
                              </>
                            )}
                            {p?.sugerida && (
                              <circle
                                r={raio + 4}
                                fill="none"
                                stroke={n.cor}
                                strokeDasharray="3 3"
                                strokeWidth="1.4"
                              />
                            )}
                            <circle
                              r={raio}
                              fill={ativo ? "#205e4e" : n.cor}
                              stroke="var(--card)"
                              strokeWidth="2"
                            />
                            <g
                              transform={`translate(${-raio / 2} ${-raio / 2}) scale(${raio / 24})`}
                              fill="none"
                              stroke="white"
                              strokeWidth="1.7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              pointerEvents="none"
                            >
                              <IconPath
                                nome={
                                  p?.sugerida ? "pro" : p ? "livro" : "notas"
                                }
                              />
                            </g>
                            {mostra && (
                              <g transform={`translate(0 ${raio + 12})`}>
                                <g
                                  className={
                                    texto.length <= 15 && nos.length <= 6
                                      ? "map-caption"
                                      : undefined
                                  }
                                >
                                  <rect
                                    x={-largura / 2}
                                    y="-11"
                                    width={largura}
                                    height="23"
                                    rx="11"
                                    fill="var(--card)"
                                    stroke="var(--line)"
                                  />
                                  <text
                                    y="5"
                                    textAnchor="middle"
                                    fontSize="14"
                                    fill="var(--ink)"
                                  >
                                    {texto}
                                  </text>
                                </g>
                              </g>
                            )}
                            <title>{n.nota.conteudo.slice(0, 120)}</title>
                          </g>
                        </g>
                      );
                    })}
                  </g>
                </svg>
              )}

              {nos.length > 0 && (
                <div className="map-zoom">
                  <button
                    onClick={() => setZoom((z) => Math.min(2.2, z + 0.25))}
                    disabled={zoom >= 2.2}
                    aria-label={tr("Zoom in")}
                  >
                    +
                  </button>
                  <button
                    onClick={() => setZoom((z) => Math.max(0.8, z - 0.25))}
                    disabled={zoom <= 0.8}
                    aria-label={tr("Zoom out")}
                  >
                    −
                  </button>
                  <button onClick={() => setZoom(1)} aria-label={tr("Fit map")}>
                    <Icon nome="ajustar" />
                  </button>
                </div>
              )}
            </div>
            {nos.length > 0 && (
              <footer className="map-key">
                {layout.erroSync && (
                  <p role="alert">
                    {tr("Could not sync the map.")}{" "}
                    <button className="underline" onClick={layout.repetir}>
                      {tr("Retry sync")}
                    </button>
                  </p>
                )}
                <div>
                  {(Object.keys(ROTULO_GRUPO) as GrupoConexao[]).map((g) => (
                    <span key={g}>
                      <Linha grupo={g} />
                      {tr(ROTULO_GRUPO[g].nome)}
                    </span>
                  ))}
                </div>
                <details>
                  <summary>
                    <Icon nome="info" />
                    {tr("How to read the map")}
                    <Icon nome="seta" />
                  </summary>
                  <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    <li>
                      <Icon nome="livro" className="inline size-4" />{" "}
                      {tr("note with your passage ·")}{" "}
                      <span aria-hidden="true">✦</span>{" "}
                      {tr("suggested passage (dashed ring)")}
                    </li>
                    <li>{tr("Drag a note or use the arrow keys. Positions are saved to your account.")}</li>
                    <li>{tr("Size = how many links the note has")}</li>
                    <li>{tr("Color = main theme (first tag or book)")}</li>
                    <li>
                      {tr(
                        "Solid line = meaning · dashed = passage · dotted = theme",
                      )}
                    </li>
                  </ul>
                  {temas.length > 0 && (
                    <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
                      {temas.map(([t, c]) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1.5"
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ background: c }}
                            aria-hidden="true"
                          />
                          {t}
                        </span>
                      ))}
                    </p>
                  )}
                </details>
              </footer>
            )}
          </div>

          {(noSel || arestaSel) && (
            <aside
              ref={painel}
              tabIndex={-1}
              className="panel map-detail anim-panel"
              aria-label={noSel ? noSel.etiqueta : tr("Why these notes link")}
              onKeyDown={(e) => {
                if (e.key === "Escape") selecionar(null);
              }}
            >
              <AnimatedLandscape variant="hills">
                <button
                  className="map-close"
                  onClick={() => selecionar(null)}
                  aria-label={tr("Close")}
                >
                  ×
                </button>
                <p>
                  <Icon nome={noSel ? "livro" : "mapa"} />
                  {noSel ? tr("Selected note") : tr("Connection")}
                </p>
                {noSel ? (
                  <Link href={`/notas#${noSel.nota.id}`}>
                    {noSel.etiqueta}
                    <Icon nome="seta" />
                  </Link>
                ) : (
                  <h2>{tr("Why these notes link")}</h2>
                )}
              </AnimatedLandscape>
              {noSel && (
                <div key={noSel.nota.id} className="map-content">
                  <p className="whitespace-pre-wrap">{noSel.nota.conteudo}</p>
                  {noSel.nota.tags.length > 0 && (
                    <div className="map-tags">
                      {noSel.nota.tags.map((t) => (
                        <span key={t}>#{t}</span>
                      ))}
                    </div>
                  )}
                  <div className="map-meta">
                    {noSel.nota.sc_nota_refs.length > 0 && (
                      <details>
                        <summary>{tr("Passages")}</summary>
                        {noSel.nota.sc_nota_refs.map((r) => (
                          <Passagem
                            key={r.rotulo}
                            rotulo={r.rotulo}
                            sugerida={r.origem === "ia"}
                            motivo={noSel.nota.passagem_ia?.motivo}
                          />
                        ))}
                      </details>
                    )}
                    <time dateTime={noSel.nota.created_at}>
                      {formatarData(noSel.nota.created_at, locale)}
                    </time>
                  </div>
                  <h2>
                    <Icon nome="mapa" />
                    {tr("Connections to this note")}
                  </h2>
                  {!noSel.grau && (
                    <p className="text-sm text-muted">
                      {tr("No connections in this selection.")}
                    </p>
                  )}
                  <ul>
                    {conexoesDoNo(noSel.nota.id).map(({ aresta, outro }) => {
                      const o = porId.get(outro)!;
                      return (
                        <li key={aresta.chave}>
                          <button
                            className="map-row"
                            onClick={() =>
                              selecionar({ tipo: "aresta", id: aresta.chave })
                            }
                          >
                            <span
                              className="size-3 rounded-full"
                              style={{ background: o.cor }}
                            />
                            <span>
                              <strong>{o.etiqueta}</strong>
                              <span className="line-clamp-2">
                                {aresta.conexoes
                                  .map((c) => c.motivo)
                                  .join(" · ") || o.nota.conteudo}
                              </span>
                            </span>
                            <Icon nome="seta" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {noSel && (
                <Link
                  href={`/notas#${noSel.nota.id}`}
                  className="action action-primary map-open"
                >
                  {tr("Open note →")}
                </Link>
              )}
              {arestaSel && (
                <div className="map-content space-y-4">
                  <ul className="space-y-2">
                    {arestaSel.conexoes.map((c) => (
                      <li
                        key={c.id}
                        className="rounded-xl bg-accent-soft p-3 text-sm"
                      >
                        <span
                          className={`text-xs font-medium uppercase tracking-wide ${ROTULO_GRUPO[GRUPO[c.tipo]].cor}`}
                        >
                          {tr(ROTULO_GRUPO[GRUPO[c.tipo]].nome)}
                        </span>
                        <span className="block">{c.motivo}</span>
                      </li>
                    ))}
                  </ul>
                  {[arestaSel.a, arestaSel.b].map((id) => {
                    const n = porId.get(id);
                    if (!n) return null;
                    return (
                      <button
                        key={id}
                        onClick={() => selecionar({ tipo: "no", id })}
                        className="press block w-full rounded-xl border border-line p-3 text-left text-sm hover:border-accent/50"
                      >
                        <span className="text-xs text-muted">
                          {formatarData(n.nota.created_at, locale)} ·{" "}
                          {n.etiqueta}
                        </span>
                        <span className="mt-1 line-clamp-3 block font-serif">
                          {n.nota.conteudo}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
