import { extrairRefs, type Ref } from "./biblia.ts";
import { embed, gerar, lerJson, SISTEMA } from "./gemini.ts";
import { HttpError, type Supa } from "./util.ts";
import { conexoesEstruturais, par, trocarConexoes, type NovaConexao } from "./connections.ts";

export type Nota = {
  id: string;
  conteudo: string;
  referencias: string[];
  tags: string[];
  created_at: string;
  similaridade?: number;
  passagens?: string[];
};

export async function anexarPassagens(supabase: Supa, notas: Nota[]) {
  if (!notas.length) return notas;
  const { data } = await supabase
    .from("sc_nota_refs")
    .select("nota_id, rotulo, origem")
    .in("nota_id", notas.map((n) => n.id));
  const porNota = new Map<string, string[]>();
  for (const r of data ?? []) {
    const lista = porNota.get(r.nota_id) ?? [];
    lista.push(r.origem === "ia" ? `${r.rotulo} (sugerida)` : r.rotulo);
    porNota.set(r.nota_id, lista);
  }
  return notas.map((n) => ({ ...n, passagens: porNota.get(n.id) ?? [] }));
}

export function formatarNotas(notas: Nota[]) {
  return notas
    .map((n, i) => {
      const data = new Date(n.created_at).toLocaleDateString("pt-BR");
      const refs = n.passagens?.length ? ` | Passagens: ${n.passagens.slice(0, 20).join(", ").slice(0, 600)}` : n.referencias?.length ? ` | Refs: ${n.referencias.slice(0, 20).join(", ").slice(0, 600)}` : "";
      const tags = n.tags?.length ? ` | Tags: ${n.tags.slice(0, 20).join(", ").slice(0, 300)}` : "";
      return `[${i + 1}] (${data}${refs}${tags})\n${n.conteudo.slice(0, 2000)}`;
    })
    .join("\n\n");
}

export function fontes(notas: Nota[], motivos?: Map<string, string>) {
  return notas.map((n, i) => ({
    n: i + 1,
    id: n.id,
    trecho: n.conteudo.slice(0, 160),
    referencias: n.passagens?.length ? n.passagens : n.referencias,
    created_at: n.created_at,
    similaridade: n.similaridade,
    motivo: motivos?.get(n.id),
  }));
}

function textoParaEmbedding(n: { conteudo: string; referencias?: string[]; tags?: string[] }, extras: string[] = []) {
  const partes = [n.conteudo];
  const refs = [...(n.referencias ?? []), ...extras];
  if (refs.length) partes.push(`Referências: ${refs.join(", ")}`);
  if (n.tags?.length) partes.push(`Tags: ${n.tags.slice(0, 20).join(", ").slice(0, 300)}`);
  return partes.join("\n");
}

// ---------- Referências estruturadas ----------
function refsDaNota(nota: { conteudo: string; referencias: string[] }): Ref[] {
  const mapa = new Map<string, Ref>();
  for (const r of extrairRefs((nota.referencias ?? []).join("\n"), true)) mapa.set(r.rotulo, r);
  for (const r of extrairRefs(nota.conteudo, false)) if (!mapa.has(r.rotulo)) mapa.set(r.rotulo, r);
  return [...mapa.values()];
}

async function salvarRefs(supabase: Supa, notaId: string, refs: Ref[], origem: "usuario" | "ia") {
  // Troca atômica (uma transação no banco): nunca fica sem referências no meio do caminho.
  const { error } = await supabase.rpc("sc_salvar_refs", { p_nota: notaId, p_origem: origem, p_refs: refs });
  if (error) throw new HttpError(500, "Não foi possível concluir a operação.");
}

// ---------- Processamento de uma nota ----------
type NotaDb = { id: string; conteudo: string; referencias: string[]; tags: string[]; created_at: string };

export async function carregarNota(supabase: Supa, id: string): Promise<NotaDb> {
  const { data, error } = await supabase
    .from("sc_notas")
    .select("id, conteudo, referencias, tags, created_at")
    .eq("id", id)
    .single();
  if (error || !data) throw new HttpError(404, "Nota não encontrada.");
  return data as NotaDb;
}

// Índice, referências e conexões por passagem/tag (sem gerar texto com IA).
async function indexar(supabase: Supa, nota: NotaDb) {
  const refsUsuario = refsDaNota(nota);
  await salvarRefs(supabase, nota.id, refsUsuario, "usuario");

  const { data: ia } = await supabase.from("sc_nota_refs").select("rotulo").eq("nota_id", nota.id).eq("origem", "ia");
  const extras = refsUsuario.length ? [] : (ia ?? []).map((r: { rotulo: string }) => r.rotulo);
  const vetor = await embed(textoParaEmbedding(nota, extras), "doc");
  const vetorStr = `[${vetor.join(",")}]`;
  const { error } = await supabase.from("sc_notas").update({ embedding: vetorStr }).eq("id", nota.id);
  if (error) throw new HttpError(500, "Não foi possível concluir a operação.");

  if (refsUsuario.length) {
    await salvarRefs(supabase, nota.id, [], "ia");
    await supabase.from("sc_notas").update({ passagem_ia: null }).eq("id", nota.id);
  }
  return { refsUsuario, vetorStr };
}

async function refletir(
  supabase: Supa,
  nota: NotaDb,
  refsUsuario: Ref[],
  vetorStr: string,
  origem: "auto" | "edicao" | "manual",
) {
  const { data: rel, error: relErr } = await supabase.rpc("sc_buscar_notas", {
    consulta: vetorStr,
    limite: 6,
    excluir: nota.id,
  });
  if (relErr) throw new HttpError(500, "Não foi possível buscar notas relacionadas.");
  const relacionadas = await anexarPassagens(supabase, (rel ?? []) as Nota[]);

  const { data: todasTags } = await supabase.from("sc_notas").select("tags").limit(300);
  const freq = new Map<string, number>();
  for (const l of todasTags ?? []) for (const t of l.tags ?? []) freq.set(t, (freq.get(t) ?? 0) + 1);
  const tagsExistentes = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([t]) => t);

  const pedePassagem = refsUsuario.length === 0;
  const prompt = `${relacionadas.length ? `<notas>\n${formatarNotas(relacionadas)}\n</notas>\n\n` : "(Ainda não há anotações relacionadas.)\n\n"}Tags já usadas por mim: ${tagsExistentes.join(", ").slice(0, 900) || "(nenhuma)"}

Nota nova que acabei de escrever:
${nota.conteudo.slice(0, 12000)}
${nota.referencias?.length ? `Referências que informei: ${nota.referencias.slice(0, 20).join(", ").slice(0, 600)}` : ""}

Responda SOMENTE com um JSON com estas chaves:
- "reflexao": ${relacionadas.length
    ? "até 120 palavras: (1) diga como a nota nova se liga às anteriores, citando [n]; (2) aponte uma repetição, tensão ou progressão se houver; (3) termine com UMA pergunta para eu pensar."
    : "UMA pergunta curta e boa que me ajude a aprofundar o que percebi (máximo 40 palavras)."}
- "tags": de 2 a 4 tags curtas, minúsculas, sem "#", sem acento quando possível; reaproveite as minhas tags existentes quando servirem.
- "passagem": ${pedePassagem
    ? `um objeto {"ref": "Livro capítulo:versículo", "motivo": "..."} com UMA passagem bíblica real que traga contexto maior para o tema desta nota (a passagem que ela parece comentar ou uma passagem paralela). Use o nome do livro em português (ex.: "Romanos 8:26-27"). O "motivo" tem no máximo 25 palavras e deve soar como sugestão ("talvez", "pode ajudar"). Não escreva o texto do versículo.`
    : "null (eu já informei a passagem)"}
- "conexoes": lista de {"n": número da nota relacionada, "motivo": "..."} só para as notas relacionadas que realmente têm ligação com a nota nova; o motivo é UMA frase curta (até 22 palavras) dizendo o que liga as duas. Se não houver notas relacionadas, use [].`;

  const bruto = await gerar(SISTEMA, [{ role: "user", parts: [{ text: prompt }] }], { json: true, tokens: 1500 });
  const dados = lerJson(bruto);

  let reflexao = typeof dados?.reflexao === "string" ? dados.reflexao.trim() : "";
  if (!reflexao) reflexao = dados ? "" : bruto;
  if (!reflexao) throw new HttpError(502, "O Gemini não retornou uma reflexão.");

  const tagsJa = new Set(nota.tags ?? []);
  const sugeridas = Array.isArray(dados?.tags)
    ? [...new Set((dados!.tags as unknown[]).map((t) => String(t).toLowerCase().replace(/^#/, "").trim()).filter((t) => t && t.length <= 30 && !tagsJa.has(t)))].slice(0, 4)
    : [];

  let passagemIa: { ref: string; motivo: string } | null = null;
  if (pedePassagem && dados?.passagem && typeof dados.passagem === "object") {
    const p = dados.passagem as { ref?: string; motivo?: string };
    const refIa = extrairRefs(String(p.ref ?? ""), true)[0];
    if (refIa) {
      await salvarRefs(supabase, nota.id, [refIa], "ia");
      passagemIa = { ref: refIa.rotulo, motivo: String(p.motivo ?? "").slice(0, 240) };
    }
  }
  if (!passagemIa) await salvarRefs(supabase, nota.id, [], "ia");

  await supabase
    .from("sc_notas")
    .update({ reflexao, tags_sugeridas: sugeridas, passagem_ia: passagemIa, processada_em: new Date().toISOString() })
    .eq("id", nota.id);
  // guardada depois que as conexões definem os motivos (ver abaixo)

  // Conexões semânticas, sempre com motivo
  const motivosIa = new Map<number, string>();
  if (Array.isArray(dados?.conexoes)) {
    for (const c of dados!.conexoes as { n?: number; motivo?: string }[]) {
      if (c && Number.isInteger(c.n) && typeof c.motivo === "string" && c.motivo.trim()) {
        motivosIa.set(Number(c.n), c.motivo.trim().slice(0, 240));
      }
    }
  }
  const semanticas: NovaConexao[] = [];
  const motivosPorNota = new Map<string, string>();
  relacionadas.forEach((r, i) => {
    const sim = r.similaridade ?? 0;
    const motivo = motivosIa.get(i + 1) ?? (sim >= 0.72 ? `Anotações muito próximas no sentido (${Math.round(sim * 100)}% de semelhança)` : null);
    if (!motivo || sim < 0.5) return;
    motivosPorNota.set(r.id, motivo);
    semanticas.push({ ...par(nota.id, r.id), tipo: "semantica", peso: Math.max(0.3, Math.min(1, sim)), motivo });
  });
  await trocarConexoes(supabase, nota.id, ["semantica"], semanticas);

  const fontesRef = fontes(relacionadas, motivosPorNota);
  await supabase.from("sc_reflexoes").insert({ nota_id: nota.id, texto: reflexao, origem, fontes: fontesRef });
  await supabase.from("sc_notas").update({ reflexao_fontes: fontesRef }).eq("id", nota.id);

  return { reflexao, tagsSugeridas: sugeridas, passagem: passagemIa, fontes: fontesRef };
}

export async function processarNota(supabase: Supa, notaId: string, origem: "auto" | "edicao" | "manual") {
  const nota = await carregarNota(supabase, notaId);
  const { refsUsuario, vetorStr } = await indexar(supabase, nota);
  await conexoesEstruturais(supabase, notaId, nota.tags ?? []);
  const r = await refletir(supabase, nota, refsUsuario, vetorStr, origem);
  // Depois de sugerir a passagem da IA, as conexões por passagem podem mudar.
  await conexoesEstruturais(supabase, notaId, nota.tags ?? []);
  return r;
}

