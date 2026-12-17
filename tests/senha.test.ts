import { expect, test } from "vitest";
import { senhaValida } from "@/lib/senha";

test.each([
  "Aa1!curta",
  "frasesemcaixa2!",
  "SEMCAIXABAIXA2!",
  "SemNumerosAqui!",
  "SemSimbolo12 ",
  "SemSimbolo12🌳",
  "Árvoreazul123!",
  "Alfabetoazul١!",
  "",
])("rejects incomplete passwords (%s)", (senha) => {
  expect(senhaValida(senha)).toBe(false);
});
test.each(["Abcdefg1234!", "Lírio azul 7!", "Caminho:2026"])(
  "accepts a strong password (%s)",
  (senha) => {
    expect(senhaValida(senha)).toBe(true);
  },
);
