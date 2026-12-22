"use client";
import {limparCacheDados} from "./dados";
import {limparPerfil} from "./perfil";
import {clearAccountStorage} from "./client/account-storage";
export function limparDadosLocais(account?:string){
  clearAccountStorage(account);
  limparPerfil(account);
  limparCacheDados(account);
}
