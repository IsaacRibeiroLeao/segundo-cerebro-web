type Nome =
  | "amanhecer"
  | "filtros"
  | "ajustar"
  | "info"
  | "lista"
  | "linha"
  | "pena"
  | "camera"
  | "globo"
  | "conta"
  | "cadeado"
  | "calendario"
  | "escudo"
  | "check"
  | "avancar"
  | "pro"
  | "tag"
  | "livro"
  | "hoje"
  | "notas"
  | "conversar"
  | "mapa"
  | "tempo"
  | "microfone"
  | "baixar"
  | "refazer"
  | "sair"
  | "apagar"
  | "editar"
  | "biblia"
  | "lua"
  | "sol"
  | "busca"
  | "mais"
  | "compartilhar"
  | "seta";

const tracos: Record<Nome, string> = {
  filtros: "M2 7h4m5 0h11M2 17h11m5 0h4M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  ajustar: "M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.5",
  lista: "M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11",
  linha: "M6 15l5-5m3-1h4M6 16a2 2 0 1 1-4 0 2 2 0 1 1 4 0m8-7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m8 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  camera: "M4 6h3l2-3h6l2 3h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  globo: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z",
  conta: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2Z",
  cadeado: "M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z",
  amanhecer: "M2 19h20M6 16a6 6 0 0 1 12 0M12 3v3M3 7l2 2M21 7l-2 2M1 14h2M21 14h2",
  pena: "M3 21 16 8M5 19C4 10 11 4 22 2c-1 5-3 8-7 10l3 .2Q13 19 5 19Z",
  calendario: "M7 2v5M17 2v5M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
  escudo: "M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6",
  check: "m5 12 4 4L19 6",
  avancar: "M4 12h16m-7-7 7 7-7 7",
  pro: "M10 3C11 9 12 10 18 11C12 12 11 13 10 19C9 13 8 12 2 11C8 10 9 9 10 3ZM19 3V7M17 5H21M19 15V21M16 18H22",
  hoje: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  notas: "M6 3h12q2 0 2 2v14q0 2-2 2H6zM3 7h4M3 12h4M3 17h4M11 8h5M11 12h4",
  conversar:
    "M5 4h14q2 0 2 2v10q0 2-2 2H10l-6 4v-4q-1 0-1-2V6q0-2 2-2ZM8 9h8M8 13h5",
  mapa: "M8 11l7-5M8 13l7 5M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  tag: "M3 3h9l10 10-9 9L3 12ZM8 8h.1",
  livro: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  tempo: "M12 7v5l3 2M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4",
  microfone:
    "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6",
  baixar: "M12 4v11M7 11l5 5 5-5M5 20h14",
  refazer: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7",
  sair: "M10 4H5v16h5M15 8l4 4-4 4M19 12H9",
  apagar: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  editar: "M4 20l1-5L16 4l4 4L9 19z",
  lua: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
  sol: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  busca: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  mais: "M12 5v14M5 12h14",
  compartilhar: "M12 3v12M8 7l4-4 4 4M5 13v7h14v-7",
  seta: "M9 6l6 6-6 6",
  biblia:
    "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M10 8h5M12.5 6v5",
};

export function IconPath({ nome }: { nome: Nome }) {
  return <path d={tracos[nome]} />;
}

export function Icon({
  nome,
  className = "w-5 h-5",
}: {
  nome: Nome;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <IconPath nome={nome} />
    </svg>
  );
}
