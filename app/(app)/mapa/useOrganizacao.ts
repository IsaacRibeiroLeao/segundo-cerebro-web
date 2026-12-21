import { supabase } from "@/lib/supabase";
import type { Nota } from "@/lib/types";
import { useEffect, useRef, useState, type PointerEvent } from "react";

type Ponto = { x: number; y: number };
type Posicoes = Record<string, Ponto>;
type Evento = PointerEvent<SVGGElement>;
type Arraste = {
  id: string;
  pointer: number;
  origem: Ponto;
  inicio: Ponto;
  destino?: Ponto;
};

function carregar(chave: string): Posicoes {
  try {
    const dados = JSON.parse(localStorage.getItem(chave) ?? "{}");
    return Object.fromEntries(
      Object.entries<Ponto>(dados).filter(([, p]) =>
        Number.isFinite(p?.x) && Number.isFinite(p?.y) &&
        Math.abs(p.x) < 10000 && Math.abs(p.y) < 10000
      ),
    );
  } catch {
    return {};
  }
}

function limitar(svg: SVGSVGElement, x: number, y: number) {
  const caixa = svg.viewBox.baseVal;
  const margem = Math.min(80, caixa.width * 0.22);
  return {
    x: Math.max(caixa.x + margem, Math.min(caixa.x + caixa.width - margem, x)),
    y: Math.max(caixa.y + 44, Math.min(caixa.y + caixa.height - 68, y)),
  };
}

type Pendentes = { restaurar: boolean; pontos: Posicoes };

function lerFila(chave: string): Pendentes {
  try {
    return {
      restaurar: localStorage.getItem(chave + ":reset") === "1",
      pontos: carregar(chave),
    };
  } catch {
    return { restaurar: false, pontos: {} };
  }
}

export function useOrganizacao(conta: string, notas: Nota[] | null) {
  const antiga = "sc_mapa_v1:" + conta;
  const chave = "sc_mapa_fila:" + conta;
  const [fila, setFila] = useState(() => lerFila(chave));
  const [remotas, setRemotas] = useState(() => carregar(antiga));
  const salvas = { ...(fila.restaurar ? {} : remotas), ...fila.pontos };
  const [previa, setPrevia] = useState<{ id: string; ponto: Ponto } | null>(null);
  const [erroSync, setErroSync] = useState(false);
  const [tentativa, tentar] = useState(0);
  const gesto = useRef<Arraste | null>(null);
  const ignorarClique = useRef(false);
  const sequencia = useRef(Promise.resolve());
  const pendente = fila.restaurar || Object.keys(fila.pontos).length > 0;

  useEffect(() => {
    const atualizar = () => tentar((n) => n + 1);
    window.addEventListener("online", atualizar);
    window.addEventListener("focus", atualizar);
    return () => {
      window.removeEventListener("online", atualizar);
      window.removeEventListener("focus", atualizar);
    };
  }, []);

  useEffect(() => {
    if (!notas) return;
    let ativo = true;
    const ids = new Set(notas.map((n) => n.id));
    const linhas = (pontos: Posicoes) => Object.entries(pontos)
      .filter(([id]) => ids.has(id))
      .map(([nota_id, { x, y }]) => ({ nota_id, user_id: conta, x, y }));

    async function sincronizar() {
      if (!ativo) return;
      const tabela = () => supabase.from("sc_mapa_posicoes");
      // Nunca sobrescrever uma posição mais recente (inclusive um reset).
      const antigas = linhas(carregar(antiga));
      if (antigas.length) {
        await tabela().upsert(antigas, { onConflict: "nota_id", ignoreDuplicates: true }).throwOnError();
      }
      if (fila.restaurar) {
        await tabela().update({ x: null, y: null }).eq("user_id", conta).throwOnError();
      }
      const mudancas = linhas(fila.pontos);
      if (mudancas.length) {
        await tabela().upsert(mudancas, { onConflict: "nota_id" }).throwOnError();
      }
      if (!ativo) return;
      try {
        localStorage.removeItem(antiga);
        localStorage.removeItem(chave);
        localStorage.removeItem(chave + ":reset");
      } catch { /* A gravação na conta já foi confirmada. */ }
      if (pendente) {
        // Confirme as alterações antes da releitura. Uma falha de leitura
        // não deve repetir um reset nem sobrescrever outro dispositivo.
        setRemotas((atuais) => ({ ...(fila.restaurar ? {} : atuais), ...fila.pontos }));
        setFila({ restaurar: false, pontos: {} });
        setErroSync(false);
        return;
      }
      const posicoes: Posicoes = {};
      const lote = 500;
      for (let inicio = 0; ativo; inicio += lote) {
        const { data } = await tabela().select("nota_id,x,y")
          .eq("user_id", conta).not("x", "is", null)
          .order("nota_id").range(inicio, inicio + lote - 1).throwOnError();
        if (!ativo) return;
        for (const { nota_id, x, y } of data) {
          if (x !== null && y !== null) posicoes[nota_id] = { x, y };
        }
        if (data.length < lote) break;
      }
      setRemotas(posicoes);
      setErroSync(false);
    }

    // Uma gravação de cada vez, mesmo se o usuário mover várias notas seguidas.
    sequencia.current = sequencia.current.then(sincronizar).catch(() => {
      if (ativo) setErroSync(true);
    });
    return () => { ativo = false; };
  }, [antiga, chave, conta, fila, notas, pendente, tentativa]);

  function salvar(id?: string, ponto?: Ponto) {
    const proxima = id && ponto
      ? { ...fila, pontos: { ...fila.pontos, [id]: ponto } }
      : { restaurar: true, pontos: {} };
    setFila(proxima);
    try {
      localStorage.setItem(chave, JSON.stringify(proxima.pontos));
      if (proxima.restaurar) localStorage.setItem(chave + ":reset", "1");
    } catch { /* A fila em memória funciona sem armazenamento local. */ }
  }

  function eventos(id: string, origem: Ponto) {
    function cancelar(e: Evento) {
      if (gesto.current?.pointer !== e.pointerId) return;
      gesto.current = null;
      setPrevia(null);
    }

    return {
      onPointerDown(e: Evento) {
        if (!e.isPrimary || e.button !== 0 || gesto.current) return;
        ignorarClique.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
        gesto.current = {
          id, origem, pointer: e.pointerId,
          inicio: { x: e.clientX, y: e.clientY },
        };
      },
      onPointerMove(e: Evento) {
        const g = gesto.current;
        if (!g || g.pointer !== e.pointerId || g.id !== id) return;
        const dx = e.clientX - g.inicio.x;
        const dy = e.clientY - g.inicio.y;
        if (!g.destino && Math.hypot(dx, dy) < 5) return;
        const svg = e.currentTarget.ownerSVGElement!;
        const matriz = svg.getScreenCTM();
        if (!matriz) return;
        // Converte o deslocamento da tela sem perder o ponto de pega no rótulo.
        const delta = new DOMPoint(dx, dy, 0, 0).matrixTransform(matriz.inverse());
        g.destino = limitar(svg, g.origem.x + delta.x, g.origem.y + delta.y);
        ignorarClique.current = true;
        setPrevia({ id, ponto: g.destino });
      },
      onPointerUp(e: Evento) {
        const g = gesto.current;
        if (!g || g.pointer !== e.pointerId) return;
        if (g.destino) salvar(id, g.destino);
        cancelar(e);
      },
      onPointerCancel: cancelar,
      onLostPointerCapture: cancelar,
    };
  }

  function mover(id: string, ponto: Ponto, svg: SVGSVGElement, tecla: string) {
    const dx = Number(tecla === "ArrowRight") - Number(tecla === "ArrowLeft");
    const dy = Number(tecla === "ArrowDown") - Number(tecla === "ArrowUp");
    if (!dx && !dy) return false;
    const destino = limitar(svg, ponto.x + dx * 10, ponto.y + dy * 10);
    salvar(id, destino);
    return true;
  }

  return {
    salvas, previa, eventos, ignorarClique, mover, erroSync, pendente,
    restaurar: () => salvar(), repetir: () => tentar((n) => n + 1),
  };
}
