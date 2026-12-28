"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/Icon";
import { useLanguage } from "@/components/Language";
import { useLegal } from "@/components/LegalGate";
import { summarizeForSharing } from "@/lib/cerebro";
import { supabase } from "@/lib/supabase";
import { excerpt, limit, renderCard, themes, type Theme } from "@/lib/client/reflection-card";
import { passagemPrincipal, type Nota } from "@/lib/types";
import "./share.css";

const site = "https://segundo-cerebro-web-psi.vercel.app/";

export function ShareReflection({ note }: { note: Nota }) {
  const { tr } = useLanguage();
  const [open, setOpen] = useState(false);
  return <>
    <button className="share-trigger" aria-label={tr("Share reflection")} title={tr("Share reflection")}
      aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon nome="compartilhar" className="size-5" /></button>
    {open && createPortal(<Editor note={note} close={() => setOpen(false)} />, document.body)}
  </>;
}

function Editor({ note, close }: { note: Nota; close: () => void }) {
  const { tr, locale } = useLanguage();
  const { state: legal } = useLegal();
  const dialog = useRef<HTMLDialogElement>(null);
  const passage = passagemPrincipal(note);
  const reference = passage?.rotulo || note.referencias[0];
  const [withRef, setWithRef] = useState(!passage?.sugerida);
  const [withLink, setWithLink] = useState(false);
  const [theme, setTheme] = useState<Theme>("Forest");
  const [text, setText] = useState(() => excerpt(note.conteudo));
  const [pro, setPro] = useState(false);
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState<{ key: string; url: string; file: File; native: boolean }>();
  const [failed, setFailed] = useState("");
  const ref = withRef && reference ? tr("On {reference}").replace("{reference}", reference) : "";
  const key = JSON.stringify([theme, text, ref, locale]);
  const ready = preview?.key === key ? preview : undefined;
  const caption = tr("A reflection I saved in Second Brain.") + "\n" + site;

  useEffect(() => {
    dialog.current?.showModal();
    void supabase.rpc("sc_billing_status").then(({ data }) => setPro(data?.pro === true));
  }, []);

  useEffect(() => {
    if (!text.trim()) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const file = await renderCard(theme, text, ref, tr("Personal reflection"), tr("Saved with Second Brain"));
        if (!active) return;
        const url = URL.createObjectURL(file);
        const native = !!navigator.share && !!navigator.canShare?.({ files: [file] });
        setPreview({ key, url, file, native });
      } catch {
        if (active) setFailed(key);
      }
    }, 125);
    return () => { active = false; clearTimeout(timer); };
  }, [theme, text, ref, key, tr]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  async function suggest() {
    setError("");
    setBusy(true);
    try {
      const result = await summarizeForSharing(note.id, locale);
      if (!result.text?.trim()) throw Error();
      setSuggestion(excerpt(result.text));
    } catch {
      setError(tr("Could not summarize. Check your quota or edit the text manually."));
    } finally { setBusy(false); }
  }

  async function share() {
    if (!ready) return;
    setError("");
    try {
      await navigator.share({ files: [ready.file], ...(withLink ? { text: caption } : {}) });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(tr("Could not share. Download the image instead."));
    }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(caption); setCopied(true); }
    catch { setError(caption); }
  }

  return <dialog ref={dialog} className="share-sheet" aria-labelledby="share-title" onClose={close}
    onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
    <div className="share-inner">
      <header>
        <h2 id="share-title">{tr("Share reflection")}</h2>
        <button aria-label={tr("Close")} onClick={() => dialog.current?.close()}>×</button>
      </header>
      <div className="share-content">
        <div className="share-preview" aria-busy={!ready && failed !== key}>
          {ready ? <picture><img alt={[text,ref].join(" ")} src={ready.url} /></picture>
            : <p>{!text.trim() ? tr("Write an excerpt") : failed === key ? tr("Choose another style or shorten the text.") : tr("Loading…")}</p>}
        </div>
        <div className="share-controls">
          <div role="group" aria-label={tr("Card style")} className="share-styles">
            {themes.filter(t => t !== "Night" || pro).map(t =>
              <button key={t} aria-pressed={theme === t} onClick={() => setTheme(t)}>
                <i data-style={t} />{tr(t)}
              </button>)}
          </div>
          <label className="share-text">
            <span>{tr("Excerpt")} <small>{text.length}/{limit}</small></span>
            <textarea rows={3} maxLength={limit} value={text} onChange={e => setText(e.target.value)} />
          </label>
          {note.conteudo.trim().replace(/\s+/g," ").length > limit && text === excerpt(note.conteudo) &&
            <small>{tr("Only the beginning is shown. Edit it before sharing.")}</small>}
          {pro && legal?.ai && !suggestion && <button className="share-ai" disabled={busy} onClick={suggest}>
            <Icon nome="pro" />{tr(busy ? "Summarizing…" : "Summarize original note · 1 AI question")}
          </button>}
          {legal?.ai && suggestion && <div className="share-suggestion">
            <strong>{tr("Review AI suggestion")}</strong>
            <p>{suggestion}</p>
            <button onClick={() => { setText(suggestion); setSuggestion(""); }}>{tr("Use suggestion")}</button>
            <button onClick={() => setSuggestion("")}>{tr("Cancel")}</button>
          </div>}
          {reference && <label className="share-check"><input type="checkbox" checked={withRef}
            onChange={e => setWithRef(e.target.checked)} />{reference}{passage?.sugerida && " (" + tr("suggested") + ")"}</label>}
          {preview?.native && <label className="share-check"><input type="checkbox" checked={withLink}
            onChange={e => setWithLink(e.target.checked)} />{tr("Include a link to Second Brain")}</label>}
          {withLink && preview?.native && <small>{caption}</small>}
          <small>{tr("Your original note stays private and unchanged.")}</small>
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
      <footer>
        {preview && !preview.native && <button className="action action-outline" onClick={copy}>{tr(copied ? "Copied" : "Copy invitation")}</button>}
        <a className={preview?.native ? "action action-outline" : "action action-primary"}
          href={ready?.url} download="second-brain.png" aria-disabled={!ready}>
          <Icon nome="baixar" />{tr("Download image")}
        </a>
        {preview?.native && <button className="action action-primary" disabled={!ready} onClick={share}><Icon nome="compartilhar" />{tr("Share")}</button>}
      </footer>
    </div>
  </dialog>;
}
