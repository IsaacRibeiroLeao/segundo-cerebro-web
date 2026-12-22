"use client";

import {useCallback,useContext,useEffect,useSyncExternalStore} from "react";
import {Conta} from "@/components/Conta";
import {supabase} from "./supabase";
import {createAccountCache} from "./client/account-cache";

export type Perfil={nome:string|null;avatar:string|null};
const cache=createAccountCache<Perfil|null>(null);
export function limparPerfil(account?:string){cache.clear(account);}
export function avatarSeguro(value:unknown):value is string{
  return typeof value==="string"&&value.length<=500000&&/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(value);
}
async function carregar(account:string):Promise<Perfil|null>{
  const {data,error}=await supabase.from("sc_perfil").select("nome,avatar").eq("user_id",account).maybeSingle();
  if(error)return cache.get(account);
  return {nome:data?.nome??null,avatar:avatarSeguro(data?.avatar)?data.avatar:null};
}
export function usePerfil(){
  const account=useContext(Conta);
  const perfil=useSyncExternalStore(useCallback(f=>cache.subscribe(account,f),[account]),useCallback(()=>cache.get(account),[account]),()=>null);
  useEffect(()=>{if(!cache.get(account))void cache.load(account,()=>carregar(account));},[account]);
  const salvar=useCallback(async(novo:Partial<Perfil>)=>{
    const {data:u}=await supabase.auth.getUser();
    if(!account||u.user?.id!==account)throw new Error("Session expired. Please sign in again.");
    if(novo.avatar!==undefined&&novo.avatar!==null&&!avatarSeguro(novo.avatar))throw new Error("Invalid profile photo.");
    // Write only edited fields; a slow profile load must not clear another field.
    const {data:prox,error}=await supabase.from("sc_perfil").upsert({user_id:account,...novo,atualizado_em:new Date().toISOString()},{onConflict:"user_id",defaultToNull:false}).select("nome,avatar").single();
    if(error)throw new Error(error.message);
    // A completed write must not recreate a cache for a session that left.
    const {data:session}=await supabase.auth.getSession();
    if(session.session?.user.id===account&&prox)cache.update(account,{nome:prox.nome??null,avatar:avatarSeguro(prox.avatar)?prox.avatar:null});
  },[account]);
  return {perfil,salvar};
}

// Recorta o centro em quadrado, reduz para 256px e devolve JPEG em data URL (cabe folgado na coluna).
export function reduzirImagem(arquivo: File, lado = 256): Promise<string> {
  return new Promise((ok, falha) => {
    if(arquivo.size>10*1024*1024||!/^image\/(jpeg|png|webp|gif|heic|heif)$/.test(arquivo.type)){falha(new Error("Choose a valid image up to 10 MB."));return;}
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const m = Math.min(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = c.height = lado;
      try {
        const ctx=c.getContext("2d");if(!ctx||m<1||img.width*img.height>40_000_000)throw new Error();
        ctx.drawImage(img,(img.width-m)/2,(img.height-m)/2,m,m,0,0,lado,lado);
        ok(c.toDataURL("image/jpeg",0.82));
      }catch{falha(new Error("I couldn't read that image."));}finally{URL.revokeObjectURL(url);}
    };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error("I couldn't read that image.")); };
    img.src = url;
  });
}
