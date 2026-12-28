export const themes = ["Forest", "Sunrise", "Paper", "Night"] as const;
export type Theme = typeof themes[number];
export const limit = 220;

export function excerpt(text: string) {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= limit) return clean;
  const start = clean.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, "");
  const cut = start.lastIndexOf(" ");
  return (cut > limit * .7 ? start.slice(0, cut) : start) + "…";
}

export function wrap(text: string, fits: (s: string) => boolean) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (fits(next)) { line = next; continue; }
    if (line) lines.push(line);
    line = "";
    for (const char of word) {
      if (line && !fits(line + char)) { lines.push(line); line = ""; }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

type Context = CanvasRenderingContext2D;
function landscape(ctx: Context, night: boolean) {
  const sky = ctx.createLinearGradient(0, 0, 0, 1090);
  sky.addColorStop(0, night ? "#101c37" : "#fff8e6");
  sky.addColorStop(.68, night ? "#293556" : "#ffedcb");
  sky.addColorStop(1, night ? "#957898" : "#ffa970");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1080, 1350);
  if (night) {
    ctx.fillStyle = "#f4dbba";
    for (let i = 1; i < 110; i++) {
      ctx.beginPath();
      ctx.arc((i * 419) % 1080, (i * i * 53) % 1050, 1 + i % 3 / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = "#fff9df";
  ctx.beginPath();
  ctx.arc(794, 910, night ? 57 : 103, 0, Math.PI * 2);
  ctx.fill();
  const colors = night ? ["#695f85","#514c74","#303857","#141e3b"] : ["#e99969","#c67050","#964e40","#66382f"];
  colors.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0,1350);
    for (let x = 0; x <= 1080; x++) {
      const y = 970 + i * 75 + 52 * Math.sin(x / 214 + i * 2 - 2) + 18 * Math.cos(x / 72 + i) + 3 * Math.sin(x / 9);
      ctx.lineTo(x,y);
    }
    ctx.lineTo(1080,1350);
    ctx.fill();
  });
}

let forest: HTMLImageElement | undefined;
export async function renderCard(theme: Theme, text: string, reference: string, label: string, signature: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d")!;
  const style = getComputedStyle(document.body);
  const serif = style.getPropertyValue("--font-newsreader") || "Georgia";
  const sans = style.getPropertyValue("--font-inter") || "sans-serif";
  await document.fonts.ready;
  const paper = theme === "Paper";
  const dark = theme === "Forest" || theme === "Night";
  if (theme === "Forest") {
    if (!forest) { forest = new Image(); forest.src = "/reflection-forest.webp"; }
    await forest.decode();
    ctx.drawImage(forest, 0, 0, 1080, 1350);
    const fade = ctx.createLinearGradient(0,1150,0,1350);
    fade.addColorStop(0,"transparent");
    fade.addColorStop(1,"#031a14");
    ctx.fillStyle = fade;
    ctx.fillRect(0,1150,1080,200);
  } else if (paper) {
    ctx.fillStyle = "#f8f3e9";
    ctx.fillRect(0,0,1080,1350);
    ctx.strokeStyle = "#bfad88";
    ctx.lineWidth = 2;
    ctx.strokeRect(36,36,1008,1278);
  } else landscape(ctx, theme === "Night");

  const accent = theme === "Forest" ? "#c8e5ba" : theme === "Night" ? "#ffdab2" : paper ? "#577055" : "#914320";
  ctx.fillStyle = ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.stroke(new Path2D("M103 142V114Q77 114 75 90Q101 90 103 114Q105 90 131 90Q129 114 103 114"));
  ctx.font = "500 36px " + sans;
  ctx.fillText(label, 155, 127);
  const quote = "“" + text.trim().replace(/^[“"]|[”"]$/g,"") + "”";
  let size = 84;
  let lines: string[];
  do {
    ctx.font = "500 " + size + "px " + serif;
    lines = wrap(quote, s => ctx.measureText(s).width <= 928);
    if (lines.length * size * 1.1 <= 505) break;
    size -= 2;
  } while (size >= 36);
  if (size < 36) throw Error("overflow");
  let y = (paper ? 610 : 443) - lines.length * size * .55 + size * .8;
  ctx.fillStyle = dark ? "#fffaeb" : paper ? "#253e30" : "#542f24";
  for (const line of lines) {
    ctx.fillText(line, 76, y);
    y += size * 1.1;
  }
  if (reference) {
    ctx.fillStyle = accent;
    ctx.fillRect(76,y+4,68,4);
    ctx.font = "500 36px " + sans;
    ctx.fillText(reference,76,y+70,928);
  }
  ctx.fillStyle = paper ? "#577055" : "#fffaee";
  ctx.font = "500 33px " + serif;
  ctx.fillText(signature,76,1260);
  return new Promise<File>((resolve, reject) => canvas.toBlob(blob => {
    if (!blob) return reject(Error("export"));
    resolve(new File([blob], "second-brain.png", {type:"image/png"}));
  }, "image/png"));
}
