import {calcularLayout,corDoTema} from "./grafo";
import {GRUPO,NOMES_LIVROS,passagemPrincipal,type Nota,type Conexao,type GrupoConexao} from "./types";
export const L = 900;
export const A = 620;

export type No = {
  nota: Nota;
  x: number;
  y: number;
  r: number;
  cor: string;
  grau: number;
  etiqueta: string;
  tema: string | null;
};
export type Aresta = {
  chave: string;
  a: string;
  b: string;
  conexoes: Conexao[];
  peso: number;
  grupo: GrupoConexao;
};

export const ESTILO_GRUPO: Record<GrupoConexao, { cor: string; dash?: string }> = {
  sentido: { cor: "var(--accent)" },
  passagem: { cor: "var(--sage)", dash: "7 5" },
  tema: { cor: "var(--muted)", dash: "2 5" },
};
const PRIORIDADE: GrupoConexao[] = ["passagem", "sentido", "tema"];

export const PERIODOS = [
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

export function projetarMapa(notas:Nota[]|null,conexoes:Conexao[],periodo:string,tag:string|null,grupos:Record<GrupoConexao,boolean>,soConectadas:boolean,agora:number) {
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
}
