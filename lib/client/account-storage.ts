// Namespaced local-only data. Do not adopt old, ownerless values into a
// different account: they cannot prove who wrote them.
export const LOCAL_KEYS = {
  draft:"sc_rascunho_v1", chat:"sc_chat_v1", prose:"sc_prosa_v1",
  chatMode:"sc_chat_modo_v1", biblePosition:"sc_biblia_pos_v1",
} as const;
type LocalKey=typeof LOCAL_KEYS[keyof typeof LOCAL_KEYS];
export function accountKey(account:string,key:LocalKey){
  return account ? "sc_account:"+account+":"+key : null;
}
export function accountStorage(account:string){
  return {
    get(key:LocalKey){try{const scoped=accountKey(account,key);return scoped?localStorage.getItem(scoped):null;}catch{return null;}},
    set(key:LocalKey,value:string){try{const scoped=accountKey(account,key);if(scoped)localStorage.setItem(scoped,value);}catch{/* storage disabled */}},
    remove(key:LocalKey){try{const scoped=accountKey(account,key);if(scoped)localStorage.removeItem(scoped);}catch{/* storage disabled */}},
  };
}
export function clearAccountStorage(account?:string){
  if(account)for(const key of Object.values(LOCAL_KEYS))accountStorage(account).remove(key);
  // These were already removed on logout in previous releases; don't move them
  // into an account when their owner is unknown.
  try{for(const key of Object.values(LOCAL_KEYS))localStorage.removeItem(key);}catch{/* storage disabled */}
}
