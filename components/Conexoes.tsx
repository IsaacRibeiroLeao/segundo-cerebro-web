"use client";
import { useLanguage } from "@/components/Language";
import { Icon } from "./Icon";
import { corDoTema } from "@/lib/grafo";
import { passagemPrincipal, GRUPO, type Conexao, type GrupoConexao, type Nota } from "@/lib/types";

export const ROTULO_GRUPO: Record<GrupoConexao, { nome: string; cor: string }> = {
  sentido: { nome: "Meaning", cor: "text-accent" },
  passagem: { nome: "Passage", cor: "text-sage" },
  tema: { nome: "Theme", cor: "text-muted" },
};

export function conexoesDaNota(id: string, conexoes: Conexao[]) {
  return conexoes
    .filter((c) => c.a === id || c.b === id)
    .map((c) => ({ ...c, outro: c.a === id ? c.b : c.a }))
    .sort((x, y) => y.peso - x.peso);
}

// Lista "por que está ligada": cada conexão com o motivo.
export function ListaConexoes({ notaId, conexoes, notas }: { notaId: string; conexoes: Conexao[]; notas: Nota[] }) {
  const { tr } = useLanguage();
  const lista = conexoesDaNota(notaId, conexoes);
  if (!lista.length) return <p className="text-sm text-muted">{tr("No connections to other notes yet.")}</p>;
  const porId = new Map(notas.map((n) => [n.id, n]));
  return (
    <ul className="space-y-2">
      {lista.map((c, i) => {
        const outra = porId.get(c.outro);
        const g = ROTULO_GRUPO[GRUPO[c.tipo]];
        return (
          <li key={c.id} className="anim-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
            <a href={`#${c.outro}`} className="note-link">
              <span className="size-3 rounded-full" style={{background: corDoTema(outra?.tags[0] ?? null)}} />
              <span>
                <strong>{(outra && passagemPrincipal(outra)?.rotulo) || outra?.conteudo.slice(0, 46) || tr("Reflection")}</strong>
                <span className="block text-xs text-muted">{tr(g.nome)} · {c.motivo}</span>
              </span>
              <Icon nome="seta" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
