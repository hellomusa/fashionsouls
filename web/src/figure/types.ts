import type { ItemRef, SlotId } from "../core";
import type { Tuning } from "./tuning";

export interface Point {
  x: number;
  y: number;
}

export interface Tip extends Point {
  /** Sleeve thickness at the wrist, in pixels (metres once in world space). */
  thick?: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Axis {
  /** Long axis, radians from +x with y pointing up. */
  angle: number;
  /** Ratio of long to short axis spread; 1 is round. */
  elongation: number;
}

/** What measure() reads from a cropped silhouette. */
export interface Measurements {
  neck: Point | null;
  cuffWidth: number;
  fingertips: Point | null;
  axisX: number;
  legsAxisX: number;
  faceX: number;
  hang: number;
  brim: number;
  neckX: number;
  tips: { left: Tip | null; right: Tip | null };
  cuff: Point;
  fingerDir: number;
}

/** A cleaned, cropped and measured icon, ready to place. */
export interface Piece extends Measurements {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  /** Alpha channel of the cropped image, row-major. */
  alpha: Uint8ClampedArray;
  w: number;
  h: number;
  elongation: number;
  /** Screen angle (y down) of the long axis, pointing at its lower end. */
  downAngle: number;
  /** Opaque pixel count. */
  area: number;
  /** area / (w × h). */
  fill: number;
  /** Which sides of the icon frame cut the item off. */
  cropped: { top?: boolean; bottom?: boolean; left?: boolean; right?: boolean };
  name: string;
}

export interface Layer {
  slot: SlotId;
  name: string;
  piece: Piece;
  /** Left edge, metres. */
  x: number;
  /** Top edge, metres above the floor. */
  top: number;
  /** Metres per pixel. */
  s: number;
  mirror: boolean;
  w: number;
  h: number;
}

export interface Arm {
  from: Point;
  to: Point | null;
  ux: number;
  uy: number;
  reach: number;
  radius: number;
}

export interface Scene {
  gameKey: string;
  layers: Layer[];
  sleeves: { left: Tip; right: Tip } | null;
  arms: { left: Arm; right: Arm } | null;
  collar: number | null;
  hat: boolean;
  bareHands: boolean;
  shortLegs: boolean;
  /** Shoes or boots only: they stand on the floor and the legs show above them. */
  footwear: boolean;
  bareLegs: boolean;
  legsX: number;
  headX: number;
  outfit: Partial<Record<SlotId, ItemRef>>;
  cfg: Tuning | null;
}

export const EMPTY_SCENE: Scene = {
  gameKey: "",
  layers: [],
  sleeves: null,
  arms: null,
  collar: null,
  hat: false,
  bareHands: false,
  shortLegs: false,
  footwear: false,
  bareLegs: false,
  legsX: 0,
  headX: 0,
  outfit: {},
  cfg: null,
};
