import { HttpError } from "./util.ts";

const MAX_BODY = 5_200_000; // 120 seconds of 16 kHz PCM WAV, base64 + envelope
const MAX_TEXT_BODY = 384_000;
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    throw new HttpError(415, "Envie JSON.");
  const length = req.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BODY))
    throw new HttpError(413, "Pedido grande demais.");
  if (!req.body) throw new HttpError(400, "JSON inválido.");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) { void reader.cancel(); throw new HttpError(413, "Pedido grande demais."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) { bytes.set(c, offset); offset += c.byteLength; }
  let body: unknown;
  try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new HttpError(400, "JSON inválido."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "JSON inválido.");
  const value = body as Record<string, unknown>;
  if (value.acao !== "transcrever" && size > MAX_TEXT_BODY) throw new HttpError(413, "Pedido grande demais.");
  return value;
}

export function boundedInt(value: unknown, fallback: number, max: number) {
  return typeof value === "number" && Number.isSafeInteger(value) ? Math.max(1, Math.min(max, value)) : fallback;
}

export type HistoryItem = { role: "user" | "assistant"; content: string };
export function readHistory(value: unknown, count: number): HistoryItem[] {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new HttpError(400, "Histórico inválido.");
  const items: HistoryItem[] = [];
  let remaining = 32_000;
  for (const h of value.slice(-count).reverse()) {
    if (!h || (h.role !== "user" && h.role !== "assistant") || typeof h.content !== "string")
      throw new HttpError(400, "Mensagem do histórico inválida.");
    const content = h.content.trim().slice(0, Math.min(6000, remaining));
    if (content) { items.unshift({ role: h.role, content }); remaining -= content.length; }
    if (!remaining) break;
  }
  return items;
}
