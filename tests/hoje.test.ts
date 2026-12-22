import { expect, it } from "vitest";
import { extrairRefs } from "../supabase/functions/cerebro/biblia";
import { diaLocal, lembrancaDoDia, versiculoDoDia } from "../lib/hoje";

const hoje = diaLocal(new Date(2026, 11, 22, 10));
const nota = (dia: number) => ({ created_at: new Date(2026, 11, dia, 23, 59).toISOString(), conteudo: "Minha reflexão" });

it("mantém o versículo ao longo do dia e usa a mesma referência ao trocar o idioma", () => {
  const pt = versiculoDoDia(hoje, "pt-BR");
  expect(pt.rotulo).toBe("Lamentações 3:21");
  expect(versiculoDoDia(diaLocal(new Date(2026, 11, 22, 23, 59)), "pt-BR")).toEqual(pt);
  expect(versiculoDoDia(hoje, "en-US")).toMatchObject({ref: pt.ref, rotulo: "Lamentations 3:21"});
  const refs = Array.from({length: 31}, (_, i) => versiculoDoDia(hoje+i, "pt-BR").ref);
  expect(new Set(refs).size).toBe(31);
  for (const ref of refs) expect.soft(extrairRefs(ref, true)[0]?.rotulo).toBe(ref);
  expect(versiculoDoDia(hoje+31, "pt-BR")).toEqual(pt);
});

it("não apresenta textos fictícios, vazios, futuros ou de hoje", () => {
  expect(lembrancaDoDia([], hoje)).toBeNull();
  expect(lembrancaDoDia([nota(22), nota(23), {...nota(10), conteudo: " "}], hoje)).toBeNull();
});

it("conta dias locais e mantém a lembrança quando uma nova nota é escrita", () => {
  const ontem = nota(21);
  expect(lembrancaDoDia([ontem],hoje)).toEqual({nota: ontem, dias: 1});
  const notas = [ontem, nota(10), nota(-8)];
  const memoria = lembrancaDoDia(notas,hoje);
  expect(lembrancaDoDia([nota(22),...notas],hoje)).toEqual(memoria);
  expect(lembrancaDoDia(notas,hoje+1)?.nota).not.toBe(memoria?.nota);
});
