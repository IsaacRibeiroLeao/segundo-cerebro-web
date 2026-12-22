// A bounded, account-keyed external store with in-flight deduplication and
// generation guards. Requests begun for an old account cannot repopulate its
// cache after logout, and an older refresh cannot overwrite a newer one.
export function createAccountCache<T>(empty:T){
  type Entry={value:T;sequence:number;pending:Promise<void>|null;listeners:Set<()=>void>;disposed:boolean};
  const entries=new Map<string,Entry>();
  function entry(account:string):Entry {
    let e=entries.get(account);
    if(!e){e={value:empty,sequence:0,pending:null,listeners:new Set(),disposed:false};entries.set(account,e);}
    return e;
  }
  function get(account:string){return entries.get(account)?.value??empty;}
  function subscribe(account:string,listener:()=>void){
    if(!account)return ()=>{};
    const e=entry(account);e.listeners.add(listener);return ()=>{e.listeners.delete(listener);};
  }
  function update(account:string,value:T){
    if(!account)return;
    const e=entry(account);e.sequence++;e.pending=null;e.value=value;e.listeners.forEach(f=>f());
  }
  async function load(account:string,fetcher:()=>Promise<T>,force=false){
    if(!account)return;
    const e=entry(account);
    if(e.pending&&!force)return e.pending;
    const sequence=++e.sequence;
    const pending=Promise.resolve().then(fetcher).then(value=>{
      if(e.disposed||e.sequence!==sequence)return;
      e.value=value;e.listeners.forEach(f=>f());
    }).finally(()=>{if(e.sequence===sequence)e.pending=null;});
    e.pending=pending;
    return pending;
  }
  function clear(account?:string){
    for(const [id,e] of entries){
      if(account&&account!==id)continue;
      e.disposed=true;e.sequence++;e.value=empty;entries.delete(id);e.listeners.forEach(f=>f());
    }
  }
  return {get,subscribe,load,update,clear,empty};
}
