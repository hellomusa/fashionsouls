/**
 * Figure proportions and size rules, in metres. Icons carry no real
 * dimensions, so these are tuned by eye per game: each game frames its icons
 * differently. See docs/figure-notes.md for the reasoning behind each rule.
 */
import type { GameKey, ItemType, SlotId } from "../core";
import type { Piece } from "./types";

export const BASE = {
  shoulder: 1.5, // top of the chest piece
  chest: 0.8, // chest piece height
  chestMinWidth: 0.46,
  chestMaxWidth: 0.95,
  legs: 0.98,
  legsMaxWidth: 0.5,
  footwearWidth: 0.3, // a pair of shoes or boots, side by side over the feet
  footwearMaxHeight: 0.55, // knee-high
  head: 0.34,
  headMaxWidth: 0.32,
  headTop: 1.75,
  hands: 0.24,
  handAngle: 25, // degrees from vertical for forearms and gloves
  shield: 0.62,
};

export type SizeKind = "head" | "worn" | "hands" | "shield" | "weapon" | "compact";

interface SizeRule {
  /** Target visible mass (sqrt of opaque area), or... */
  mass?: number;
  /** ...a target width, for pieces worn over a head. */
  width?: number;
  minH: number;
  maxH: number;
  minW: number;
  maxW: number;
}

/**
 * Pieces are sized by visible mass (the square root of their opaque area), so a
 * helm with a long plume or an elbow-length gauntlet isn't shrunk to fit a
 * bounding box. The result is clamped so nothing renders too small or large.
 */
export const SIZE_RULES: Record<SizeKind, SizeRule> = {
  head: { mass: 0.24, minH: 0.25, maxH: 0.5, minW: 0.2, maxW: 0.42 },
  // Worn over a head (hats, crowns, circlets, masks): sized to a head's width.
  worn: { width: 0.3, minH: 0.08, maxH: 0.5, minW: 0.22, maxW: 0.48 },
  hands: { mass: 0.155, minH: 0.19, maxH: 0.36, minW: 0.1, maxW: 0.29 },
  shield: { mass: 0.4, minH: 0.44, maxH: 0.78, minW: 0.26, maxW: 0.56 },
  weapon: { mass: 0.22, minH: 0.62, maxH: 1.3, minW: 0.05, maxW: 0.42 },
  compact: { mass: 0.3, minH: 0.32, maxH: 0.7, minW: 0.18, maxW: 0.5 },
};

/** Hard limits on rendered hands, applied after every other rule. */
export const HAND_BAND = { minMass: 0.13, maxMass: 0.19, maxH: 0.36 };

/** Largest distance the head follows the collar away from the body's centre line. */
export const HEAD_ALIGN = 0.03;

/** Largest sideways shift when lining legs up under a chest. */
export const WAIST_ALIGN = 0.05;

/**
 * Arm geometry. The shoulder joint sits a little below and inside the top of
 * the chest piece; the wrist is `wrist` from it and the fingertips `fingertips`,
 * measured along the arm.
 */
export const ARM = { shoulderX: 0.19, shoulderDrop: 0.08, wrist: 0.5, fingertips: 0.68 };

export interface GameTuning {
  chest?: number;
  shoulder?: number;
  legs?: number;
  handAngle?: number;
  massScale?: Partial<Record<SizeKind, number>>;
  /** The game draws gauntlets as a left hand; they're turned into right hands so thumbs face the body. */
  leftHandIcons?: boolean;
  /** Centre chest and legs on their body axes, not their bounding boxes (capes, tassets, belts). */
  alignBody?: boolean;
}

export const GAME_TUNING: Record<GameKey, GameTuning> = {
  eldenring: { chest: 0.84, leftHandIcons: true, handAngle: 30, alignBody: true },
  bloodborne: { chest: 1.02, shoulder: 1.52, legs: 1.0, leftHandIcons: true, handAngle: 40 },
  demonssouls: { chest: 0.84, massScale: { hands: 0.9 }, handAngle: 40 },
  ds1: { chest: 0.76, handAngle: 23 },
  ds2: { chest: 0.86, legs: 1.0, massScale: { head: 0.92 }, handAngle: 20 },
  ds3: { handAngle: 30 },
};

export type Tuning = typeof BASE & GameTuning;

export function tuning(gameKey: GameKey): Tuning {
  return { ...BASE, ...GAME_TUNING[gameKey] };
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export type HeadKind = "top" | "face" | "helm";

/**
 * What a headpiece's name says it is, where shape can mislead: "helm" encloses
 * the head (helms, hoods, cowls), "face" covers it (masks, blindfolds), "top"
 * sits on it (hats, caps, crowns, circlets, headbands).
 */
export function headKindByName(name = ""): HeadKind | null {
  const n = name.toLowerCase();
  if (/\b(crown|coronet|circlet|tiara|diadem|headband|hat|cap|kasa)\b/.test(n)) return "top";
  if (/\b(mask|blindfold|veil)\b/.test(n)) return "face";
  if (/\b(helm|hood|cowl)\b/.test(n)) return "helm";
  return null;
}

type Sized = Pick<Piece, "w" | "h" | "area">;

/** Scale (metres per pixel) for a piece under a size rule. */
export function scaleFor(kind: SizeKind, piece: Sized, cfg: Pick<Tuning, "massScale">): number {
  const rule = SIZE_RULES[kind];
  const massScale = cfg.massScale?.[kind] || 1;
  const target =
    rule.width !== undefined
      ? (rule.width * massScale) / piece.w
      : ((rule.mass ?? 0) * massScale) / Math.sqrt(Math.max(1, piece.area));
  const lo = Math.max(rule.minH / piece.h, rule.minW / piece.w);
  const hi = Math.min(rule.maxH / piece.h, rule.maxW / piece.w);
  // Conflicting bounds (extreme aspect ratios): meet in the middle.
  if (lo > hi) return Math.sqrt(lo * hi);
  return clamp(target, lo, hi);
}

/**
 * Which size rule applies to a piece in a slot, and its scale. Single source of
 * truth for the figure and the QA audits.
 */
export function sizePiece(
  slot: SlotId,
  piece: Sized & Pick<Piece, "name" | "fill" | "elongation">,
  type: ItemType,
  cfg: Pick<Tuning, "massScale">,
): { kind: SizeKind; s: number } {
  if (slot === "head") {
    // Worn over a head: wide (hats), sparse (crowns, masks) or short once sized
    // (caps, berets). Anything named a helm encloses the head, whatever its shape.
    const asHead = scaleFor("head", piece, cfg);
    const named = headKindByName(piece.name);
    const worn = named === "helm" ? false : piece.h / piece.w < 0.72 || piece.fill < 0.3 || piece.h * asHead < 0.24;
    return { kind: worn ? "worn" : "head", s: worn ? scaleFor("worn", piece, cfg) : asHead };
  }
  if (slot === "hands") return { kind: "hands", s: scaleFor("hands", piece, cfg) };
  if (slot === "main" || slot === "off") {
    if (type !== "shields" && piece.elongation > 1.8) {
      // Long weapons: length grows with how slender they are, within bounds.
      const rule = SIZE_RULES.weapon;
      const length = clamp(0.5 + 0.075 * piece.elongation, 0.72, 1.3);
      const s = clamp(length / piece.h, rule.minH / piece.h, Math.min(rule.maxH / piece.h, rule.maxW / piece.w));
      return { kind: "weapon", s };
    }
    if (type !== "shields") return { kind: "compact", s: scaleFor("compact", piece, cfg) }; // fists, bells, catalysts, guns
    return { kind: "shield", s: scaleFor("shield", piece, cfg) };
  }
  throw new Error(`No size rule for slot ${slot}`);
}

/** Default framing: the figure plus held items, with a little air. */
export const FRAME = { left: -0.98, right: 0.98, bottom: -0.06, top: 1.86 };
export type Frame = typeof FRAME;
