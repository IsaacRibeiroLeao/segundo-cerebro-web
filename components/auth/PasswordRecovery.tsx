"use client";
import {useState} from "react";
import {useLanguage} from "@/components/Language";
import {supabase} from "@/lib/supabase";
import {senhaValida} from "@/lib/senha";
import {Landscape,Regras} from "./AuthPresentation";
export function NovaSenha({ aoTerminar }: { aoTerminar: () => void }) {
  const { tr } = useLanguage();
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!senhaValida(senha)) return;
    setEnviando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setEnviando(false);
    if (error) setErro(error.message);
    else aoTerminar();
  }
  return (
    <main className="auth">
      <Landscape />
      <form
        onSubmit={enviar}
        className="anim-fade-up w-full max-w-sm rounded-3xl p-7"
      >
        <h1 className="font-serif text-2xl">{tr("New password")}</h1>
        <p className="mt-1 text-sm text-muted">
          {tr("Choose the password you'll use from now on.")}
        </p>
        <div className="field mt-5">
          <input
            type="password"
            required
            minLength={12}
            aria-describedby="rules"
            aria-label={tr("New password")}
            placeholder={tr("New password")}
            autoComplete="new-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="w-full bg-transparent outline-none"
          />
        </div>
        <Regras senha={senha} />
        {erro && (
          <p role="alert" className="mt-3 notice">
            {tr(erro)}
          </p>
        )}
        <button
          disabled={enviando || !senhaValida(senha)}
          className="action action-primary mt-5 w-full"
        >
          {enviando ? tr("Saving…") : tr("Save password")}
        </button>
      </form>
    </main>
  );
}

