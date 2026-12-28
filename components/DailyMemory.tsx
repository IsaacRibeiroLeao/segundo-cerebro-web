"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { useLanguage } from "./Language";
import { supabase } from "@/lib/supabase";
import { prepareMemoryDraft } from "@/lib/client/memory-draft";
import { diaLocal } from "@/lib/hoje";
import type { Nota } from "@/lib/types";

type Memory = {
  day: string;
  noteId: string;
  relatedId: string | null;
  context: string;
  question: string;
  useful: boolean | null;
};

export function useDailyMemory(account: string, day: number, enabled: boolean, notes: Nota[] | null) {
  const { locale } = useLanguage();
  const key = JSON.stringify([account, day, locale]);
  const [result, setResult] = useState<{ key: string; memory: Memory }>();
  useEffect(() => {
    if (!enabled || !account) return;
    let active = true;
    async function load() {
      const plan = await supabase.rpc("sc_billing_status");
      if (!active || plan.data?.pro !== true) return;
      const body = { action: "get", locale, offset: new Date().getTimezoneOffset() };
      for (const delay of [0, 1800, 4500, 8000]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        if (!active) return;
        const { data } = await supabase.functions.invoke("sc-daily-memory", { body });
        if (!active) return;
        if (data?.pending) continue;
        if (data?.memory?.day === new Date(day * 86400000).toISOString().slice(0,10)) {
          setResult({ key, memory: data.memory });
        }
        return;
      }
    }
    void load().catch(() => { /* Keep the offline rotation. */ });
    return () => { active = false; };
  }, [account, day, enabled, key, locale]);
  if (!enabled || result?.key !== key) return null;
  const { memory } = result;
  const nota = notes?.find(n => n.id === memory.noteId);
  if (!nota || (memory.relatedId && !notes?.some(n => n.id === memory.relatedId))) return null;
  return { nota, dias: day - diaLocal(new Date(nota.created_at)), memory };
}

export function MemoryActions({ account, memory, quote, passage }: { account: string; memory: Memory; quote: string; passage?: string }) {
  const { locale, tr } = useLanguage();
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [useful, setUseful] = useState(memory.useful);
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");

  async function rate(value: boolean) {
    setStatus("busy");
    try {
      const { data } = await supabase.functions.invoke("sc-daily-memory", {
        body: { action: "feedback", locale, offset: new Date().getTimezoneOffset(),
          day: memory.day, noteId: memory.noteId, useful: value },
      });
      if (!data?.saved) throw Error();
      setUseful(value);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  function reflect() {
    const excerpt = quote.length > 260 ? quote.slice(0, 260) + "…" : quote;
    prepareMemoryDraft(account, [tr("Help me reflect on this note."), "“" + excerpt + "”", memory.context, memory.question].join("\n"));
    router.push("/conversar");
  }

  return <div className="memory-actions">
    <button className="action action-primary" onClick={reflect}>{tr("Keep reflecting")}</button>
    <button className="memory-toggle" aria-expanded={expanded} aria-controls="memory-context"
      onClick={() => setExpanded(!expanded)}>
      {tr(expanded ? "Hide context" : "Show context")} <Icon nome="seta" />
    </button>
    <div id="memory-context" hidden={!expanded}>
      {passage && <p className="memory-passage">{passage}</p>}
      <p>{memory.context}</p>
      <div role="group" aria-label={tr("Was this helpful?")}>
        {tr("Was this helpful?")}
        {[true, false].map(value => <button key={String(value)} aria-pressed={useful === value}
          disabled={status === "busy"} onClick={() => rate(value)}>{tr(value ? "Yes" : "No")}</button>)}
      </div>
      {status === "error" && <p role="alert">{tr("Could not save your feedback. Try again.")}</p>}
    </div>
  </div>;
}
