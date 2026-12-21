import { useRef, useState, type PointerEvent } from "react";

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

export function useOrganizacao(conta: string) {
  const chave = "sc_mapa_v1:" + conta;
  const [salvas, setSalvas] = useState(() => carregar(chave));
  const [previa, setPrevia] = useState<{ id: string; ponto: Ponto } | null>(null);
  const [erroLocal, setErroLocal] = useState(false);
  const gesto = useRef<Arraste | null>(null);
  const ignorarClique = useRef(false);

  function salvar(posicoes: Posicoes) {
    setSalvas(posicoes);
    try {
      if (Object.keys(posicoes).length)
        localStorage.setItem(chave, JSON.stringify(posicoes));
      else localStorage.removeItem(chave);
      setErroLocal(false);
    } catch {
      setErroLocal(true);
    }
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
        if (g.destino) salvar({ ...salvas, [id]: g.destino });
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
    salvar({ ...salvas, [id]: destino });
    return true;
  }

  return { salvas, previa, erroLocal, eventos, ignorarClique, mover, restaurar: () => salvar({}) };
}
