import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { TextoComCitacoes } from "../components/Citacoes";

function render(texto: string) {
  const fontes = [{ n: 4, id: "nota-4", trecho: "Uma nota", referencias: [], created_at: "2026-12-24" }];
  return renderToStaticMarkup(createElement(TextoComCitacoes, { texto, fontes }));
}

it("destaca as palavras entre asteriscos, inclusive com aspas e acentos", () => {
  const html = render('A tag **"confiança"** e o tema **provisão**.\n\n**Novo parágrafo**');
  expect(html).toContain("<strong>&quot;confiança&quot;</strong>");
  expect(html).toContain("<strong>provisão</strong>.\n\n<strong>Novo parágrafo</strong>");
  expect(html).not.toContain("**");
});

it("preserva links de notas dentro e fora do negrito", () => {
  const html = render("**Uma nota [4]** e outra referência [4].");
  expect(html).toContain('<strong>Uma nota <a');
  expect(html.match(/href="\/notas#nota-4"/g)).toHaveLength(2);
  expect(html).toContain("</a></strong>");
});

it("mantém texto incompleto, referências desconhecidas e HTML como texto", () => {
  const html = render("**<b>texto</b>** [9] e **sem fechamento");
  expect(html).toContain("<strong>&lt;b&gt;texto&lt;/b&gt;</strong>");
  expect(html).toContain("[9]");
  expect(html).toContain("**sem fechamento");
});
