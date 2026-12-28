type Note = {
  id: string;
  created_at: string;
  tags: string[];
  referencias: string[];
};
type Edge = { a: string; b: string; tipo: string; peso: number };
type History = { note_id: string; day: string; useful: boolean | null };

export function dateKey(time: number, offset: number) {
  return new Date(time - offset * 60000).toISOString().slice(0, 10);
}

export function selectMemory(
  notes: Note[],
  edges: Edge[],
  history: History[],
  day: string,
  offset: number,
) {
  const age = (date: string) => (Date.parse(day) - Date.parse(date)) / 86400000;
  const days = new Map(
    notes.map((n) => [n.id, age(dateKey(Date.parse(n.created_at), offset))]),
  );
  const previous = notes.filter((n) => days.get(n.id)! > 0);
  const seen = new Map<string, History>();
  for (const h of history) {
    if (age(h.day) > 30 || age(h.day) < 1) continue;
    if ((seen.get(h.note_id)?.day ?? "") < h.day) seen.set(h.note_id, h);
  }
  // Only relax the cooldown when every eligible note has already appeared.
  const fresh = previous.filter((n) => !seen.has(n.id));
  const pool = fresh.length ? fresh : previous;
  const recent = notes.filter((n) =>
    days.get(n.id)! >= 0 && days.get(n.id)! < 7
  );
  const links = new Map<string, Map<string, number>>();
  for (const e of edges) {
    const weight = e.tipo === "semantica"
      ? 5 * Math.min(1, Math.max(0, e.peso))
      : e.tipo === "versiculo"
      ? 5
      : e.tipo === "capitulo"
      ? 2
      : 0;
    if (!weight) continue;
    for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) {
      if (!links.has(a)) links.set(a, new Map());
      const row = links.get(a)!;
      row.set(b, Math.max(row.get(b) ?? 0, weight));
    }
  }
  const themes = new Set(
    notes.filter((n) => {
      const h = seen.get(n.id);
      return h && (age(h.day) <= 3 || h.useful === false);
    }).flatMap((n) => n.tags),
  );
  let best: { note_id: string; related_id: string | null } | null = null;
  let max = -Infinity;
  for (const n of pool) {
    const daysOld = days.get(n.id)!;
    let affinity = 0, related: string | null = null;
    for (const r of recent) {
      if (days.get(r.id)! >= daysOld) continue;
      const match = (links.get(n.id)?.get(r.id) ?? 0) +
        (n.tags.some((t) => r.tags.includes(t)) ? 3 : 0) +
        (n.referencias.some((v) => r.referencias.includes(v)) ? 4 : 0);
      if (match > affinity) {
        affinity = match;
        related = r.id;
      }
    }
    const last = seen.get(n.id);
    const score = affinity + Math.min(daysOld / 7, 1) +
      Math.min(daysOld / 180, 1) -
      (n.tags.some((t) => themes.has(t)) ? 1.5 : 0) +
      (last ? age(last.day) * 20 - (last.useful === false ? 25 : 0) : 0);
    if (score > max) {
      max = score;
      best = { note_id: n.id, related_id: related };
    }
  }
  return best;
}

export function validReflection(
  value: unknown,
): value is { context: string; question: string } {
  if (!value || typeof value !== "object") return false;
  const { context, question } = value as Record<string, unknown>;
  return typeof context === "string" && !!context.trim() &&
    context.length <= 200 &&
    typeof question === "string" && question.length <= 180 &&
    /^[^?]+\?$/.test(question) &&
    !/[<>*\n]/.test(context + question);
}
