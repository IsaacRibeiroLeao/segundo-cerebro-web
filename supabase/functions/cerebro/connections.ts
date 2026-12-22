import { NOMES } from "./biblia.ts";
import { HttpError, type Supa } from "./util.ts";

// ---------- Conexões ----------
export type NovaConexao = { a: string; b: string; tipo: string; peso: number; motivo: string };

export function par(x: string, y: string) {
  return x < y ? { a: x, b: y } : { a: y, b: x };
}

export async function trocarConexoes(supabase: Supa, notaId: string, tipos: string[], novas: NovaConexao[]) {
  const { error } = await supabase.rpc("sc_trocar_conexoes", { p_nota: notaId, p_tipos: tipos, p_novas: novas });
  if (error) throw new HttpError(500, "Não foi possível concluir a operação.");
}

type LinhaRef = { nota_id: string; livro: number; capitulo: number; v_ini: number | null; v_fim: number | null; rotulo: string; origem: string };

function nivelRef(x: LinhaRef, y: LinhaRef): "versiculo" | "capitulo" | "livro" | null {
  if (x.livro !== y.livro) return null;
  if (x.capitulo !== y.capitulo) return "livro";
  if (x.v_ini && y.v_ini) {
    const xf = x.v_fim ?? x.v_ini;
    const yf = y.v_fim ?? y.v_ini;
    if (x.v_ini <= yf && y.v_ini <= xf) return "versiculo";
  }
  return "capitulo";
}

const PESO_NIVEL = { versiculo: 1, capitulo: 0.7, livro: 0.35 } as const;
const ORDEM_NIVEL = { versiculo: 3, capitulo: 2, livro: 1 } as const;

export async function conexoesEstruturais(supabase: Supa, notaId: string, tags: string[]) {
  const { data: minhas } = await supabase
    .from("sc_nota_refs")
    .select("nota_id, livro, capitulo, v_ini, v_fim, rotulo, origem")
    .eq("nota_id", notaId);
  const meus: LinhaRef[] = minhas ?? [];

  const novas: NovaConexao[] = [];
  if (meus.length) {
    const livros = [...new Set(meus.map((r) => r.livro))];
    const { data: outras } = await supabase
      .from("sc_nota_refs")
      .select("nota_id, livro, capitulo, v_ini, v_fim, rotulo, origem")
      .in("livro", livros)
      .neq("nota_id", notaId)
      .limit(2000);

    const melhor = new Map<string, { nivel: "versiculo" | "capitulo" | "livro"; a: LinhaRef; b: LinhaRef }>();
    for (const o of (outras ?? []) as LinhaRef[]) {
      for (const m of meus) {
        const nivel = nivelRef(m, o);
        if (!nivel) continue;
        const atual = melhor.get(o.nota_id);
        if (!atual || ORDEM_NIVEL[nivel] > ORDEM_NIVEL[atual.nivel]) melhor.set(o.nota_id, { nivel, a: m, b: o });
      }
    }

    // No nível "livro" só as 4 notas mais recentes, para o mapa não virar um emaranhado.
    const idsLivro = [...melhor.entries()].filter(([, v]) => v.nivel === "livro").map(([id]) => id);
    let permitidos = new Set<string>();
    if (idsLivro.length) {
      const { data: datas } = await supabase
        .from("sc_notas")
        .select("id, created_at")
        .in("id", idsLivro)
        .order("created_at", { ascending: false })
        .limit(4);
      permitidos = new Set((datas ?? []).map((d: { id: string }) => d.id));
    }

    for (const [outroId, v] of melhor) {
      if (v.nivel === "livro" && !permitidos.has(outroId)) continue;
      const sugerida = v.a.origem === "ia" || v.b.origem === "ia" ? " (passagem sugerida)" : "";
      let motivo: string;
      if (v.nivel === "versiculo") {
        motivo = v.a.rotulo === v.b.rotulo
          ? `Ambas citam ${v.a.rotulo}${sugerida}`
          : `${v.a.rotulo} e ${v.b.rotulo} se sobrepõem${sugerida}`;
      } else if (v.nivel === "capitulo") {
        motivo = v.a.rotulo === v.b.rotulo
          ? `Ambas citam ${v.a.rotulo}${sugerida}`
          : `Ambas estão em ${NOMES[v.a.livro]} ${v.a.capitulo}: ${v.a.rotulo} e ${v.b.rotulo}${sugerida}`;
      } else {
        motivo = `Ambas partem de ${NOMES[v.a.livro]} (${v.a.rotulo} e ${v.b.rotulo})${sugerida}`;
      }
      novas.push({ ...par(notaId, outroId), tipo: v.nivel, peso: PESO_NIVEL[v.nivel], motivo });
    }
  }
  await trocarConexoes(supabase, notaId, ["versiculo", "capitulo", "livro"], novas);

  // Tags em comum
  const novasTags: NovaConexao[] = [];
  if (tags.length) {
    const { data: comTag } = await supabase
      .from("sc_notas")
      .select("id, tags")
      .overlaps("tags", tags)
      .neq("id", notaId)
      .limit(60);
    for (const o of comTag ?? []) {
      const comuns = (o.tags as string[]).filter((t) => tags.includes(t));
      if (!comuns.length) continue;
      novasTags.push({
        ...par(notaId, o.id),
        tipo: "tag",
        peso: Math.min(1, 0.4 + 0.15 * comuns.length),
        motivo: `Mesma tag: ${comuns.map((t) => `#${t}`).join(", ")}`,
      });
    }
  }
  await trocarConexoes(supabase, notaId, ["tag"], novasTags);
  return novas.length + novasTags.length;
}

