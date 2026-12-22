import { HttpError } from "./util.ts";

export function validateAudio(body: Record<string, unknown>) {
  const audio = typeof body.audio === "string" ? body.audio : "";
  const mime = typeof body.mime === "string" ? body.mime.split(";")[0].trim() : "";
  if (!audio) throw new HttpError(400, "audio obrigatório.");
  if (audio.length > 5_120_100) throw new HttpError(413, "Áudio grande demais (máximo de cerca de 2 minutos).");
  // Browser sends canonical 16 kHz mono PCM WAV. Verify payload, do not trust client duration.
  if (!["audio/wav","audio/x-wav"].includes(mime)) throw new HttpError(400,"Use a gravação de áudio WAV do navegador.");
  let raw:string;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(audio) || audio.length % 4 !== 0) throw new HttpError(400,"Áudio inválido.");
  try {raw=atob(audio);} catch {throw new HttpError(400,"Áudio inválido.");}
  if(raw.length<46) throw new HttpError(400,"Áudio inválido.");
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  const view=new DataView(bytes.buffer);
  if(raw.slice(0,4)!=="RIFF"||raw.slice(8,16)!=="WAVEfmt "||raw.slice(36,40)!=="data"||
    view.getUint32(4,true)!==bytes.length-8||view.getUint32(16,true)!==16||view.getUint16(20,true)!==1||
    view.getUint16(22,true)!==1||view.getUint32(24,true)!==16000||view.getUint32(28,true)!==32000||
    view.getUint16(32,true)!==2||view.getUint16(34,true)!==16||view.getUint32(40,true)!==bytes.length-44||
    (bytes.length-44)%2!==0) throw new HttpError(400,"Formato WAV inválido.");
  const seconds=Math.ceil((bytes.length-44)/32000);
  if(seconds>120) throw new HttpError(413,"Áudio muito longo.");
  return { audio, mime, seconds };
}
