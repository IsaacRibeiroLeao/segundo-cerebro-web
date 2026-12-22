"use client";

import { useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import {Conta} from "@/components/Conta";
import {supabase} from "./supabase";
import {COLUNAS_NOTA,type Conexao,type Nota} from "./types";
import {createAccountCache} from "./client/account-cache";

type Dados={notas:Nota[]|null;conexoes:Conexao[];erro:string|null};
const cache=createAccountCache<Dados>({notas:null,conexoes:[],erro:null});
export function limparCacheDados(account?:string){cache.clear(account);}

async function fetchDados(account:string):Promise<Dados>{
  // Stable ordering and pagination so export/map do not silently stop at
  // PostgREST's 1000-row default. Ownership is also enforced by database RLS.
  async function fetchNotas(){
    const all:Nota[]=[];const batch=500;
    for(let offset=0;;offset+=batch){
      const {data,error}=await supabase.from("sc_notas").select(COLUNAS_NOTA).eq("user_id",account).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+batch-1);
      if(error)throw new Error(error.message);
      all.push(...(data??[]) as unknown as Nota[]);
      if(!data||data.length<batch)return all;
    }
  }
  async function fetchConexoes(){
    const all:Conexao[]=[];const batch=500;
    for(let offset=0;;offset+=batch){
      const {data,error}=await supabase.from("sc_conexoes").select("id,a,b,tipo,peso,motivo").eq("user_id",account).order("id").range(offset,offset+batch-1);
      if(error)throw new Error(error.message);
      all.push(...(data??[]) as Conexao[]);
      if(!data||data.length<batch)return all;
    }
  }
  try{const [notas,conexoes]=await Promise.all([fetchNotas(),fetchConexoes()]);return {notas,conexoes,erro:null};}
  catch{return {...cache.get(account),erro:"Could not load your notes. Please try again."};}
}
export function useDados(){
  const account=useContext(Conta);
  const snapshot=useSyncExternalStore(
    useCallback(f=>cache.subscribe(account,f),[account]),
    useCallback(()=>cache.get(account),[account]),
    ()=>cache.empty,
  );
  const recarregar=useCallback(()=>cache.load(account,()=>fetchDados(account),true),[account]);
  useEffect(()=>{void cache.load(account,()=>fetchDados(account));},[account]);
  return {...snapshot,recarregar};
}

export function baixar(nome: string, conteudo: string | Uint8Array<ArrayBuffer>, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportarMarkdown(notas: Nota[], locale = "en-US") {
  return [...notas]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((n) => {
      const data = new Date(n.created_at).toLocaleDateString(locale);
      const refs = n.sc_nota_refs.map((r) => (r.origem === "ia" ? `${r.rotulo} (${locale === "pt-BR" ? "sugerida" : "suggested"})` : r.rotulo)).join(", ");
      const tags = n.tags.map((t) => `#${t}`).join(" ");
      return [
        `## ${data}${refs ? ` — ${refs}` : ""}`,
        tags,
        "",
        n.conteudo,
        n.reflexao ? `\n> ${locale === "pt-BR" ? "Reflexão" : "Reflection"}: ${n.reflexao.replace(/\n/g, "\n> ")}` : "",
      ]
        .filter((l) => l !== "")
        .join("\n");
    })
    .join("\n\n---\n\n");
}
