import "server-only";

export const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "Pragma": "no-cache",
  "Vary": "Authorization",
  "X-Robots-Tag": "noindex, nofollow",
};
export const privateJson = (body: unknown,status=200) => Response.json(body,{status,headers:privateHeaders});
export const privateText = (body:string|null,status=200) => new Response(body,{status,headers:privateHeaders});

export function bearerToken(request:Request):string|null {
  const token=request.headers.get("authorization")?.match(/^Bearer ([^\s,]+)$/i)?.[1];
  return token && token.length<=16384 ? token : null;
}
export class BodyError extends Error {
  constructor(public status:number,message:string){super(message);}
}
// Stream rather than buffering an unbounded request. Do not rely on Content-Length.
export async function readJsonObject(request:Request,maxBytes=16384):Promise<Record<string,unknown>> {
  const contentType=request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if(contentType!=="application/json") throw new BodyError(415,"Expected JSON.");
  const length=request.headers.get("content-length");
  if(length!==null && (!/^\d+$/.test(length)||Number(length)>maxBytes)) throw new BodyError(413,"Request too large.");
  if(!request.body)throw new BodyError(400,"Invalid JSON.");
  const reader=request.body.getReader();let size=0;const chunks:Uint8Array[]=[];
  try {
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
      if(size>maxBytes){void reader.cancel();throw new BodyError(413,"Request too large.");}
      chunks.push(value);}
  } finally {reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  let value:unknown;
  try{value=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}catch{throw new BodyError(400,"Invalid JSON.");}
  if(!value||typeof value!=="object"||Array.isArray(value))throw new BodyError(400,"Invalid JSON.");
  return value as Record<string,unknown>;
}
