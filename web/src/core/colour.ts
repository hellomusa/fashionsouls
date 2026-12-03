/**
 * Colour maths. Colours are compared in CIELAB using a CIE94-style distance
 * with lightness strongly de-weighted, so a dark red and a light red still
 * read as "red".
 */

export type Lab = readonly [l: number, a: number, b: number];

const labCache = new Map<string, Lab>();

export function isHex(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

/** Accepts "#abc", "abc", "#AABBCC"; returns lowercase "#aabbcc" or null. */
export function normalizeHex(value: unknown): string | null {
  let v = String(value ?? "").trim();
  if (!v.startsWith("#")) v = `#${v}`;
  if (/^#[0-9a-f]{3}$/i.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return isHex(v) ? v.toLowerCase() : null;
}

function linearise(channel: number): number {
  const c = channel / 255;
  return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92;
}

function labF(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

/** sRGB hex → CIELAB (D65). Results are cached. */
export function hexToLab(hex: string): Lab {
  const cached = labCache.get(hex);
  if (cached) return cached;
  const value = parseInt(hex.slice(1), 16);
  const r = linearise((value >> 16) & 255);
  const g = linearise((value >> 8) & 255);
  const b = linearise(value & 255);

  const x = labF((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
  const y = labF(r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = labF((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);

  const lab: Lab = [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  labCache.set(hex, lab);
  return lab;
}

const KL = 5.0;
const K1 = 0.048;
const K2 = 0.014;

/** CIE94-style distance (textiles weights) with lightness de-weighted by KL. */
export function labDistance(a: Lab, b: Lab): number {
  const dL = a[0] - b[0];
  const dA = a[1] - b[1];
  const dB = a[2] - b[2];
  const c1 = Math.hypot(a[1], a[2]);
  const c2 = Math.hypot(b[1], b[2]);
  const dC = c1 - c2;
  const dH = Math.sqrt(Math.max(0, dA * dA + dB * dB - dC * dC));
  const l = dL / KL;
  const c = dC / (1 + K1 * c1);
  const h = dH / (1 + K2 * c1);
  return Math.sqrt(Math.max(0, l * l + c * c + h * h));
}

export interface Coloured {
  primaryColor: string;
  secondaryColors: readonly string[];
}

/** Distance from a target colour to an item: primary blended with its closest secondary. */
export function itemDistance(target: Lab, item: Coloured, secondaryWeight: number): number {
  const primary = labDistance(target, hexToLab(item.primaryColor));
  const secondaries = item.secondaryColors.map((hex) => labDistance(target, hexToLab(hex)));
  const secondary = secondaries.length ? Math.min(...secondaries) : primary;
  return (1 - secondaryWeight) * primary + secondaryWeight * secondary;
}

/** Readable text colour (near-black or near-white) on a given background. */
export function inkFor(hex: string): string {
  return hexToLab(hex)[0] > 62 ? "#14110d" : "#f6f2ea";
}

/** Evocative words for a colour, used to name outfits. */
export function colourWords(hex: string): readonly string[] {
  const [L, A, B] = hexToLab(hex);
  const chroma = Math.hypot(A, B);
  if (chroma < 11) {
    if (L < 28) return ["Obsidian", "Shadow", "Sable", "Ashen"];
    if (L < 62) return ["Iron", "Slate", "Grey", "Pewter"];
    return ["Pale", "Ivory", "Silver", "Bone"];
  }
  const deg = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  if (deg < 35 || deg >= 345) return L < 40 ? ["Blood", "Wine", "Sanguine"] : ["Crimson", "Scarlet", "Ember"];
  if (deg < 70) return L < 50 ? ["Umber", "Rust", "Bronze"] : ["Amber", "Copper", "Sunset"];
  if (deg < 105) return L < 45 ? ["Ochre", "Tarnished-gold", "Olive"] : ["Gilded", "Golden", "Honeyed"];
  if (deg < 190) return L < 45 ? ["Moss", "Fen", "Verdant"] : ["Jade", "Verdant", "Sage"];
  if (deg < 290) {
    if (L < 38) return ["Midnight", "Cobalt", "Abyssal"];
    return L > 68 ? ["Frost", "Glacial", "Azure"] : ["Azure", "Cobalt", "Starlit"];
  }
  return L < 40 ? ["Dusk", "Violet", "Plum"] : ["Amethyst", "Violet", "Rose"];
}
