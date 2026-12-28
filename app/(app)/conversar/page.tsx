"use client";
import Link from "next/link";
import { useLegal } from "@/components/LegalGate";
import { ChoiceGroup } from "@/components/Controls";
import { useLanguage } from "@/components/Language";

import { useEffect,useMemo,useContext, useRef, useState } from "react";
import { takeMemoryDraft } from "@/lib/client/memory-draft";
import { conversar, processarNota, prosear, transcrever } from "@/lib/cerebro";
import {Conta} from "@/components/Conta";
import {accountStorage,LOCAL_KEYS} from "@/lib/client/account-storage";
import { supabase } from "@/lib/supabase";
import type { Mensagem, Percepcao } from "@/lib/types";
import { fontesCitadas, ListaFontes, TextoComCitacoes } from "@/components/Citacoes";
import { Mark } from "@/components/Mark";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { useDitado } from "@/components/useDitado";
import { useGravador } from "@/components/useGravador";

const SUGESTOES = [
  "What repeats the most in my notes?",
  "What themes has God been dealing with me about lately?",
  "How does what I wrote about faith connect to what I wrote about obedience?",
  "Where do I see tension or contradiction in my notes?",
];

const CHAVE=LOCAL_KEYS.chat;
const CHAVE_PROSA=LOCAL_KEYS.prose;
const CHAVE_MODO=LOCAL_KEYS.chatMode;
function lerMensagens(raw:string):Mensagem[]{
  const value:unknown=JSON.parse(raw);
  if(!Array.isArray(value))return [];
  return value.filter((m):m is Mensagem=>!!m&&typeof m==="object"&&["user","assistant"].includes(m.role)&&typeof m.content==="string").slice(-40);
}
const ABERTURAS = ["Help me reflect on my day.", "I’d like to talk through a concern.", "A passage stayed with me today."];

export default function Conversar(){
  const {tr}=useLanguage();const {state:legal}=useLegal();
  return legal?.ai?<ChatContent/>:<section className="panel sc-privacy-settings"><h2>{tr("AI is disabled")}</h2><p>{tr("AI is disabled until you authorize it in Privacy.")}</p><Link href="/perfil#privacidade" className="action action-primary">{tr("Review privacy")}</Link></section>;
}
function ChatContent() {
  const account=useContext(Conta);const storage=useMemo(()=>accountStorage(account),[account]);
  const { tr, locale } = useLanguage();
  const [modo, setModo] = useState<"conversa" | "notas">("conversa");
  const [carregado, setCarregado] = useState(false);
  const [msgs, setMsgs] = useState<Mensagem[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const draft = useRef("");
  const composer = useRef<HTMLTextAreaElement>(null);
  const fim = useRef<HTMLDivElement>(null);
  const [voz, setIdioma] = useState<"en-US" | "pt-BR">();
  const idioma = voz ?? locale;
  const [transcrevendo, setTranscrevendo] = useState(false);
  const ditado = useDitado((t) => setTexto((x) => (x ? `${x} ${t}` : t)), idioma);
  const gravador = useGravador(async (wav) => {
    setTranscrevendo(true);
    setErro(null);
    try {
      const { texto: falado } = await transcrever(wav, "audio/wav");
      await enviar(falado, true);
    } catch (e) {
      setErro((e as Error).message);
    }
    setTranscrevendo(false);
  });

  useEffect(() => {
    try {
      draft.current ||= takeMemoryDraft(account);
      const m = (draft.current || storage.get(CHAVE_MODO) === "notas") ? "notas" : "conversa";
      const salvo = storage.get(m === "notas" ? CHAVE : CHAVE_PROSA);
      /* eslint-disable react-hooks/set-state-in-effect */
      setModo(m);
      if (draft.current) {
        const prompt = draft.current;
        setTexto(current => current && !current.includes(prompt) ? current + "\n" + prompt : prompt);
      }
      setMsgs(salvo ? lerMensagens(salvo) : []);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {
      /* ignora */
    }
    setCarregado(true);
  }, [storage, account]);

  useEffect(() => {
    const field = composer.current;
    if (!carregado || !draft.current || !field) return;
    draft.current = "";
    field.style.height = Math.min(field.scrollHeight, 160) + "px";
    field.focus();
  }, [carregado]);

  useEffect(() => {
    if (!carregado) return;
    try {
      storage.set(modo === "notas" ? CHAVE : CHAVE_PROSA, JSON.stringify(msgs.slice(-40)));
    } catch {
      /* ignora */
    }
    if (msgs.length) fim.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, modo, carregado, storage]);

  function trocarModo(novo: "conversa" | "notas") {
    if (novo === modo) return;
    try {
      storage.set(CHAVE_MODO, novo);
      const salvo = storage.get(novo === "notas" ? CHAVE : CHAVE_PROSA);
      setMsgs(salvo ? lerMensagens(salvo) : []);
    } catch {
      setMsgs([]);
    }
    setErro(null);
    setModo(novo);
  }

  async function decidirPercepcao(i: number, p: Percepcao, guardar: boolean) {
    if (guardar) {
      const { data, error } = await supabase
        .from("sc_notas")
        .insert({ conteudo: `${tr("Insight from a conversation")}: ${p.texto}`, referencias: p.passagem ? [p.passagem] : [], tags: ["insight"] })
        .select("id")
        .single();
      if (error || !data) { setErro(error?.message ?? tr("Couldn't save.")); return; }
      void processarNota(data.id).catch(() => undefined);
    }
    setMsgs((m) => m.map((x, j) => (j === i && x.percepcao ? { ...x, percepcao: { ...x.percepcao, estado: guardar ? "guardada" : "dispensada" } } : x)));
  }

  async function enviar(pergunta: string, voz = false) {
    const q = pergunta.trim();
    if (!q || enviando) return;
    if (ditado.ativo) ditado.alternar();
    setErro(null);
    setTexto("");
    const historico = msgs.map((m) => ({ role: m.role, content: m.content }));
    setMsgs((m) => [...m, { role: "user", content: q, voz }]);
    setEnviando(true);
    try {
      if (modo === "conversa") {
        const r = await prosear(q, historico);
        setMsgs((m) => [...m, { role: "assistant", content: r.resposta, fontes: r.fontes, percepcao: r.percepcao }]);
      } else {
        const r = await conversar(q, historico);
        setMsgs((m) => [...m, { role: "assistant", content: r.resposta, fontes: r.fontes }]);
      }
    } catch (e) {
      setErro((e as Error).message);
    }
    setEnviando(false);
  }

  return (
    <div className="chat-room">
      <div className="chat-reset">
        {msgs.length > 0 && (
          <button onClick={() => setMsgs([])} className="text-sm text-muted hover:text-ink">
            {tr("New conversation")}
          </button>
        )}
      </div>
      <ChoiceGroup<"conversa" | "notas">
        label={tr("Chat")}
        options={[["conversa", tr("Talk")], ["notas", tr("Ask my notes")]]}
        value={modo}
        onChange={trocarModo}
      />
      <p className="sr-only">{modo === "conversa" ? tr("Talk like you would with a friend. If I notice something, I'll tell you.") : tr("Think alongside your notes.")}</p>

      <div className="messages space-y-5">{!msgs.length && <div className="chat-intro"><Mark/><h2>{modo==="conversa"?tr("What’s on your heart?"):tr("Explore your notes")}</h2></div>}
        {msgs.length === 0 && modo === "conversa" && (
          <div className="prompts">
            {ABERTURAS.map((s) => (
              <button key={s} onClick={() => enviar(tr(s))} className="press lift rounded-2xl border border-line bg-card px-4 py-3 text-left text-sm hover:border-accent/60">{tr(s)}</button>
            ))}
            <p className="mt-2 text-xs text-muted">{tr("AI can draw on your notes. Consider its suggestions in prayer.")}</p>
          </div>
        )}
        {msgs.length === 0 && modo === "notas" && (
          <div className="prompts">
            {SUGESTOES.map((s) => (
              <button
                key={s}
                onClick={() => enviar(tr(s))}
                className="press lift rounded-2xl border border-line bg-card px-4 py-3 text-left text-sm hover:border-accent/60"
              >
                {tr(s)}
              </button>
            ))}
            <p className="mt-2 text-xs text-muted">
              {tr("I answer based on what you wrote, and raise connections and questions. The interpretation is still yours.")}
            </p>
          </div>
        )}

        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="chat-message chat-user anim-fade-up ml-auto flex max-w-[88%] items-end gap-2">
              <div className="rounded-2xl rounded-br-md bg-accent px-4 py-3 text-paper shadow-sm">
                <p className="whitespace-pre-wrap">{m.voz && <span aria-label={tr("Voice message")} className="mr-1">🎤</span>}{m.content}</p>
              </div>
              <Avatar tamanho={28} />
            </div>
          ) : (
            <div key={i} className="chat-message chat-answer anim-fade-up flex max-w-[94%] items-end gap-2">
              <span className="shrink-0 text-accent"><Mark/></span>
              <div className="min-w-0 rounded-2xl rounded-bl-md border border-line bg-card px-4 py-3 shadow-sm">
                <TextoComCitacoes texto={m.content} fontes={m.fontes ?? []} />
                <ListaFontes fontes={fontesCitadas(m.content, m.fontes ?? [])} />
                {m.percepcao && m.percepcao.estado !== "dispensada" && (
                  <div className="cartao-ouro anim-fade-up mt-3 rounded-xl p-3 text-sm">
                    <p className="text-xs font-medium uppercase tracking-wide text-accent">{tr("✦ I noticed something")}</p>
                    <p className="mt-1 font-serif leading-relaxed">{m.percepcao.texto}</p>
                    {m.percepcao.passagem && <p className="mt-1 text-xs text-muted">{m.percepcao.passagem}</p>}
                    {m.percepcao.estado === "guardada" ? (
                      <p className="mt-2 text-xs text-accent">{tr("✓ Saved to your notes")}</p>
                    ) : (
                      <div className="mt-2 flex gap-3">
                        <button onClick={() => decidirPercepcao(i, m.percepcao!, true)} className="press font-medium text-accent">{tr("Save as note")}</button>
                        <button onClick={() => decidirPercepcao(i, m.percepcao!, false)} className="press text-muted hover:text-ink">{tr("Dismiss")}</button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ),
        )}

        {enviando && (
          <div className="anim-fade-up flex items-end gap-2" role="status" aria-label={tr("Second Brain is typing")}>
            <span className="shrink-0 text-accent"><Mark/></span>
            <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-line bg-card px-4 py-3.5 shadow-sm" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-2 w-2 rounded-full bg-accent" style={{ animation: "pulo 1s infinite ease-in-out", animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          </div>
        )}
        {(erro ?? gravador.erro ?? ditado.erro) && <p role="alert" className="notice">{erro ?? gravador.erro ?? ditado.erro}</p>}
        <div ref={fim} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar(texto);
        }}
        className="composer flex gap-2"
      >
        {gravador.gravando ? (
          <div className="flex flex-1 items-center justify-between rounded-xl border border-accent bg-card px-4 py-3 shadow-sm">
            <span className="flex items-center gap-2 text-sm"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />{tr("Recording…")} {Math.floor(gravador.segundos / 60)}:{String(gravador.segundos % 60).padStart(2, "0")}</span>
            <button type="button" onClick={gravador.cancelar} className="press text-sm text-muted hover:text-ink">{tr("Cancel")}</button>
          </div>
        ) : (
          <textarea
            ref={composer}
            value={texto}
            rows={1}
            aria-label={tr("Message")}
            onChange={(e) => { setTexto(e.target.value); e.currentTarget.style.height = "auto"; e.currentTarget.style.height = `${Math.min(e.currentTarget.scrollHeight, 160)}px`; }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
            placeholder={transcrevendo ? tr("Transcribing your voice message…") : ditado.ativo ? tr("Listening… speak now") : modo === "conversa" ? tr("Tell me what's on your heart…") : tr("Ask something about your notes…")}
            className="flex-1 resize-none rounded-xl border border-line bg-card px-4 py-3 shadow-sm outline-none focus:border-accent"
          />
        )}
        {!gravador.gravando && ditado.suportado && (
          <>
            <button type="button" onClick={() => setIdioma(idioma === "en-US" ? "pt-BR" : "en-US")} disabled={ditado.ativo} aria-label={tr("Dictation language")} title={tr("Dictation language")}
              className="press self-end rounded-xl border border-line bg-card px-2 py-3 text-xs font-medium text-muted disabled:opacity-50">{idioma === "en-US" ? "EN" : "PT"}</button>
            <button type="button" onClick={ditado.alternar} aria-label={ditado.ativo ? tr("Stop dictation") : tr("Dictate (speech to text)")} title={tr("Dictate: speech becomes text you can edit")}
              className={`press self-end rounded-xl border px-3 py-3 ${ditado.ativo ? "border-accent bg-accent-soft text-accent" : "border-line bg-card text-muted"}`}><Icon nome="microfone" /></button>
          </>
        )}
        {gravador.suportado && (
          <button type="button" onClick={gravador.gravando ? gravador.parar : gravador.iniciar} disabled={enviando || transcrevendo}
            aria-label={gravador.gravando ? tr("Stop and send voice message") : tr("Record a voice message")} title={gravador.gravando ? tr("Stop and send") : tr("Record a voice message")}
            className={`press self-end rounded-xl px-3 py-3 disabled:opacity-50 ${gravador.gravando ? "action action-primary" : "border border-line bg-card text-muted"}`}>
            {gravador.gravando ? <span className="block h-5 w-5 rounded-sm bg-current" /> : <svg width="20" height="20" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M2 8v4M6 5v10M10 2v16M14 6v8M18 8v4"/></svg>}
          </button>
        )}
        {!gravador.gravando && (
          <button
            disabled={enviando || transcrevendo || !texto.trim()}
            className="action action-primary self-end"
          >
            {tr("Send")}
          </button>
        )}
      </form>
    </div>
  );
}
