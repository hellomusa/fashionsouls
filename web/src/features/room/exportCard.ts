/**
 * The outfit as an image.
 *   post:  1080×1350 (4:5) lookbook card with the piece list.
 *   story: 1080×1920 (9:16) for TikTok, Reels and Stories. Everything that
 *          matters sits inside the platforms' safe zone: clear of the top
 *          160px (tabs), the right 140px (buttons) and the bottom 25%
 *          (caption, music, comments).
 */
import { BRAND, SLOTS, getGame, type GameKey, type Outfit } from "../../core";
import { compose, contentFrame, paint, themeColours } from "../../figure";

export type ExportFormat = "post" | "story";

const MARK_OUTLINE = "M16 3.2 27 6.9v8.3c0 6.9-4.6 11.6-11 13.9C9.6 26.8 5 22.1 5 15.2V6.9z";
const MARK_FILL = "M2 2 30 30 30 2Z";

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1] ?? "";
  while (ctx.measureText(`${last}…`).width > maxWidth && last.length) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last}…`;
  return kept;
}

function tracked(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(text, x, y);
  ctx.letterSpacing = "0px";
}

function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, colour: string) {
  const outline = new Path2D(MARK_OUTLINE);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 32, size / 32);
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.8;
  ctx.save();
  ctx.clip(outline);
  ctx.fill(new Path2D(MARK_FILL));
  ctx.restore();
  ctx.stroke(outline);
  ctx.restore();
}

export async function renderCard(gameKey: GameKey, outfit: Outfit, title: string, format: ExportFormat): Promise<HTMLCanvasElement> {
  const game = getGame(gameKey)!;
  const colours = themeColours();
  const serif = '"Cormorant Garamond", Georgia, serif';
  const sans = '"EB Garamond", Georgia, serif';
  await Promise.all([
    document.fonts.load(`500 72px ${serif}`),
    document.fonts.load(`400 20px ${sans}`),
    document.fonts.load(`600 16px ${sans}`),
  ]).catch(() => {});

  const scene = await compose(gameKey, outfit);
  const story = format === "story";
  const W = 1080;
  const H = story ? 1920 : 1350;
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = colours.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";

  const frame = contentFrame(scene);
  frame.bottom -= 0.16;

  if (story) {
    const left = 80;
    const right = W - 160;
    ctx.fillStyle = colours.muted;
    ctx.font = `600 30px ${sans}`;
    tracked(ctx, game.title, left, 236, 1.5);
    ctx.fillStyle = colours.text;
    ctx.font = `500 96px ${serif}`;
    const lines = wrapText(ctx, title, right - left, 2);
    lines.forEach((line, i) => ctx.fillText(line, left - 3, 336 + i * 100));
    const figureTop = 380 + lines.length * 100;
    paint(ctx, scene, { x: 40, y: figureTop, width: W - 180, height: 1360 - figureTop }, { colours, mannequin: true, glow: false, frame });
    drawMark(ctx, left, 1396, 30, colours.muted);
    ctx.fillStyle = colours.muted;
    ctx.font = `500 34px ${serif}`;
    ctx.fillText(BRAND.name, left + 44, 1423);
    return canvas;
  }

  const pad = 64;
  ctx.fillStyle = colours.muted;
  ctx.font = `600 20px ${sans}`;
  tracked(ctx, game.title, pad, pad + 14, 1.2);
  ctx.fillStyle = colours.text;
  ctx.font = `500 70px ${serif}`;
  ctx.fillText(wrapText(ctx, title, W - pad * 2, 1)[0] ?? "", pad - 2, pad + 88);

  paint(ctx, scene, { x: 0, y: 150, width: W, height: 940 }, { colours, mannequin: true, glow: false, frame });

  const colW = (W - pad * 2) / 3;
  SLOTS.forEach((slot, index) => {
    const x = pad + (index % 3) * colW;
    const y = 1124 + Math.floor(index / 3) * 64;
    const entry = outfit[slot.id];
    ctx.fillStyle = colours.muted;
    ctx.font = `600 16px ${sans}`;
    tracked(ctx, slot.label, x, y, 0.8);
    ctx.font = `400 19px ${sans}`;
    ctx.fillStyle = entry ? colours.text : colours.muted;
    ctx.fillText(wrapText(ctx, entry ? entry.name : "—", colW - 24, 1)[0] ?? "", x, y + 24);
  });

  const footerY = H - pad + 8;
  drawMark(ctx, pad, footerY - 21, 23, colours.text);
  ctx.fillStyle = colours.text;
  ctx.font = `500 24px ${serif}`;
  ctx.fillText(BRAND.name, pad + 30, footerY);
  return canvas;
}

/** On phones, hand the image to the share sheet; otherwise download it. */
export async function deliver(blob: Blob, filename: string, title: string): Promise<"shared" | "cancelled" | "saved"> {
  const file = new File([blob], filename, { type: "image/png" });
  const touch = window.matchMedia("(hover: none)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "saved";
}

export const slugify = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "outfit";
