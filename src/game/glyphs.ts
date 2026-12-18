import type { CanvasRenderingContext2D } from "nsh";
import intactG from "./assets/letters_intact.png";
import intactY from "./assets/letters_gold.png";
import slabsG from "./assets/slabs_graphite.png";
import slabsY from "./assets/slabs_gold.png";
import debrisImg from "./assets/debris.png";
import { DEBRIS, GLYPHS } from "./glyphMeta";
import type { DebrisTile, GlyphEntry, GlyphTile, SlabTile } from "./glyphMeta";

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Sprite glyphs exist for A-Z only; other characters fall back to canvas text. */
export function glyphEntry(ch: string): GlyphEntry | null {
  if (!ch || ch.length !== 1) return null;
  if (ch < "A" || ch > "Z") return null;
  return GLYPHS[ch] ?? null;
}

/** Advance width in points for a sprite letter at the given font size. */
export function glyphAdvance(ch: string, fontPx: number): number | null {
  const e = glyphEntry(ch);
  if (!e) return null;
  return (e.adv / e.em) * fontPx;
}

function drawIntactLayer(
  cx: CanvasRenderingContext2D,
  img: typeof intactG,
  tile: GlyphTile,
  s: number,
  alpha: number
): void {
  if (alpha <= 0.004) return;
  cx.save();
  cx.globalAlpha = alpha;
  cx.drawImage(
    img,
    tile.x,
    tile.y,
    tile.w,
    tile.h,
    -tile.ax * s,
    -tile.ay * s,
    tile.w * s,
    tile.h * s
  );
  cx.restore();
}

/**
 * Draws a whole, extruded 3D letter at the local origin: (0, 0) is the
 * horizontal centre of the glyph's advance box on the baseline. The caller
 * owns translate/scale on `cx`.
 */
export function drawGlyphIntactAt(
  cx: CanvasRenderingContext2D,
  ch: string,
  fontPx: number,
  fever: number,
  alpha: number
): boolean {
  const e = glyphEntry(ch);
  if (!e) return false;
  const s = fontPx / e.em;
  const gold = clamp01(fever / 0.42);
  drawIntactLayer(cx, intactG, e.intact, s, alpha * (1 - gold));
  drawIntactLayer(cx, intactY, e.intactGold, s, alpha * gold);
  return true;
}

function drawSlabLayer(
  cx: CanvasRenderingContext2D,
  img: typeof slabsG,
  tile: SlabTile,
  s: number,
  px: number,
  py: number,
  angle: number,
  alpha: number
): void {
  if (alpha <= 0.004) return;
  cx.save();
  cx.globalAlpha = alpha;
  cx.translate(px, py);
  cx.rotate(angle);
  cx.drawImage(
    img,
    tile.x,
    tile.y,
    tile.w,
    tile.h,
    -tile.pivotX * s,
    -tile.pivotY * s,
    tile.w * s,
    tile.h * s
  );
  cx.restore();
}

/**
 * Draws a typed letter broken into three glowing slabs. Same local frame as
 * `drawGlyphIntactAt` (origin = baseline centre). `age` is seconds since the
 * key hit: slabs kick apart, then settle into a small resting fracture.
 */
export function drawGlyphFracturedAt(
  cx: CanvasRenderingContext2D,
  ch: string,
  fontPx: number,
  fever: number,
  slotIndex: number,
  age: number,
  alpha: number
): boolean {
  const e = glyphEntry(ch);
  if (!e || e.slabs.length === 0) return false;
  const s = fontPx / e.em;
  const gold = clamp01(fever / 0.42);
  const t = clamp01(age / 0.34);
  const settle = 1 - Math.pow(1 - t, 3);
  const kick = 1 + 0.7 * Math.sin(Math.PI * Math.min(1, t * 1.15));
  const code = ch.charCodeAt(0);
  const mid = (e.slabs.length - 1) / 2;
  for (let k = 0; k < e.slabs.length; k++) {
    const slab = e.slabs[k];
    const r1 = hash(code * 0.731 + k * 3.17 + slotIndex * 1.93);
    const r2 = hash(code * 1.311 + k * 5.71 + slotIndex * 2.41 + 4.2);
    const r3 = hash(code * 2.117 + k * 2.93 + slotIndex * 0.77 + 9.1);
    const dir = k - mid;
    const dx = (dir * 0.026 + (r1 - 0.5) * 0.022) * fontPx * settle * kick;
    const dy = (dir * 0.011 + (r2 - 0.5) * 0.018) * fontPx * settle * kick;
    const angle = (dir * 0.034 + (r3 - 0.5) * 0.034) * settle * kick;
    const px = (slab.pivotX - slab.ax) * s + dx;
    const py = (slab.pivotY - slab.ay) * s + dy;
    drawSlabLayer(cx, slabsG, slab, s, px, py, angle, alpha * (1 - gold));
    drawSlabLayer(cx, slabsY, slab, s, px, py, angle, alpha * gold);
  }
  return true;
}

/** Sprite tile for a debris chunk; gold palette once the stage is on fire. */
export function debrisTile(variant: number, gold: boolean): DebrisTile {
  const count = DEBRIS.length / 2;
  const base = ((Math.floor(variant) % count) + count) % count;
  return DEBRIS[base + (gold ? count : 0)];
}

/** Draws one debris chunk centred on (x, y) with rotation and scale (points per atlas px). */
export function drawDebris(
  cx: CanvasRenderingContext2D,
  tile: DebrisTile,
  x: number,
  y: number,
  unitScale: number,
  angle: number,
  alpha: number
): void {
  if (alpha <= 0.004) return;
  const w = tile.w * unitScale;
  const h = tile.h * unitScale;
  cx.save();
  cx.globalAlpha = alpha;
  cx.translate(x, y);
  cx.rotate(angle);
  cx.drawImage(debrisImg, tile.x, tile.y, tile.w, tile.h, -w * 0.5, -h * 0.5, w, h);
  cx.restore();
}
