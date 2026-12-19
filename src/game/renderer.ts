import type { CanvasPaint, CanvasRenderingContext2D } from "nsh";
import type { BilingualMode, CaseMode } from "../types";
import type {
  Burst,
  CalloutText,
  ComicCallout,
  FlyingGlyph,
  FlyingKeycap,
  FloatingScore,
  HotKeysEngine,
  LetterSlot,
  Shard,
} from "./engine";
import { normalizeCharToKeyId, projectKeyboard } from "./keyboardLayout";
import type { ProjectedKey, ProjectedPoint } from "./keyboardLayout";
import { debrisTile, drawDebris, drawGlyphFracturedAt, drawGlyphIntactAt, glyphAdvance } from "./glyphs";
import { computeUiScale } from "./uiScale";
import keyboardPlate from "./assets/keyboard_plate.png";
import backdropLight from "./assets/backdrop_light.png";
import backdropDark from "./assets/backdrop_dark.png";
import backdropFever from "./assets/backdrop_fever.png";

// The plate was baked at 2x for a 1220x760 stage, then cropped to the
// keyboard itself: drawing only these 544 rows keeps the transparent stage
// out of the per-frame blit.
const KEYBOARD_PLATE = { x: 0, y: 903, w: 2440, h: 544, stageW: 2440, stageH: 1520 };

export interface RenderOptions {
  bilingualMode: BilingualMode;
  caseMode: CaseMode;
  /** Dark studio stage (used on the numbered units, which are shown in the dark in the reference). */
  dark: boolean;
  /** The machine is missing frames: draw fewer decorative specks and no shafts. */
  reduced: boolean;
}

type Rgb = [number, number, number];
const TAU = Math.PI * 2;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function fract(v: number): number {
  return v - Math.floor(v);
}

function hash(n: number): number {
  return fract(Math.sin(n * 127.1 + 311.7) * 43758.5453123);
}

function rgb(c: Rgb, alpha = 1): string {
  const r = Math.round(clamp(c[0], 0, 255));
  const g = Math.round(clamp(c[1], 0, 255));
  const b = Math.round(clamp(c[2], 0, 255));
  if (alpha >= 0.999) return `rgb(${r}, ${g}, ${b})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function mix(a: Rgb, b: Rgb, t: number, alpha = 1): string {
  const k = clamp(t, 0, 1);
  return rgb([lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], alpha);
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp(t, 0, 1);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

function drawQuad(cx: CanvasRenderingContext2D, pts: ProjectedPoint[], fill?: CanvasPaint): void {
  cx.beginPath();
  cx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) cx.lineTo(pts[i].x, pts[i].y);
  cx.closePath();
  if (fill) {
    cx.fillStyle = fill;
    cx.fill();
  }
}

function traceQuad(cx: CanvasRenderingContext2D, pts: ProjectedPoint[]): void {
  cx.beginPath();
  cx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) cx.lineTo(pts[i].x, pts[i].y);
  cx.closePath();
}

/**
 * Traces a polygon whose corners are softened into quadratic curves.
 * `r` is the fraction of each adjacent edge used as the curve handle.
 */
function traceRoundedQuad(cx: CanvasRenderingContext2D, pts: ProjectedPoint[], r: number): void {
  const n = pts.length;
  cx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const p1x = cur.x + (prev.x - cur.x) * r;
    const p1y = cur.y + (prev.y - cur.y) * r;
    const p2x = cur.x + (next.x - cur.x) * r;
    const p2y = cur.y + (next.y - cur.y) * r;
    if (i === 0) cx.moveTo(p1x, p1y);
    else cx.lineTo(p1x, p1y);
    cx.quadraticCurveTo(cur.x, cur.y, p2x, p2y);
  }
  cx.closePath();
}

function shrinkPts(pts: ProjectedPoint[], k: number, liftY: number): ProjectedPoint[] {
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
  }
  const mx = sx / pts.length;
  const my = sy / pts.length;
  return pts.map((p) => ({
    x: p.x + (mx - p.x) * k,
    y: p.y + (my - p.y) * k - liftY,
  }));
}

function ptsCenter(pts: ProjectedPoint[]): ProjectedPoint {
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / pts.length, y: sy / pts.length };
}

function fillCircle(cx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  cx.beginPath();
  cx.arc(x, y, r, 0, TAU);
  cx.fill();
}

function drawStarburst(
  cx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  spikes: number
): void {
  cx.save();
  cx.translate(x, y);

  // Warm halo behind the comic burst
  const halo = cx.createRadialGradient(0, 0, outerR * 0.15, 0, 0, outerR * 1.35);
  halo.addColorStop(0, "rgba(255, 150, 70, 0.55)");
  halo.addColorStop(0.55, "rgba(255, 90, 36, 0.22)");
  halo.addColorStop(1, "rgba(255, 90, 36, 0)");
  cx.fillStyle = halo;
  fillCircle(cx, 0, 0, outerR * 1.35);

  // Outer hot-orange jagged burst
  cx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * TAU - Math.PI / 2;
    const jitter = i % 2 === 0 ? outerR * (0.9 + ((i * 37) % 10) * 0.024) : innerR;
    const px = Math.cos(a) * jitter;
    const py = Math.sin(a) * jitter;
    if (i === 0) cx.moveTo(px, py);
    else cx.lineTo(px, py);
  }
  cx.closePath();
  cx.fillStyle = "#FF4E18";
  cx.fill();
  cx.lineWidth = Math.max(2.5, outerR * 0.045);
  cx.lineJoin = "round";
  cx.strokeStyle = "#181516";
  cx.stroke();

  // Inner creamy flare, rotated half a step
  cx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * TAU - Math.PI / 2 + 0.14;
    const r = i % 2 === 0 ? outerR * 0.66 : innerR * 0.62;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) cx.moveTo(px, py);
    else cx.lineTo(px, py);
  }
  cx.closePath();
  cx.fillStyle = "#FFF7EA";
  cx.fill();

  // Fine radial speed lines
  cx.strokeStyle = "rgba(255, 240, 220, 0.75)";
  cx.lineWidth = Math.max(1.2, outerR * 0.03);
  cx.lineCap = "round";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.2;
    const r0 = outerR * 1.02;
    const r1 = outerR * (1.16 + (i % 3) * 0.06);
    cx.beginPath();
    cx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    cx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    cx.stroke();
  }
  cx.restore();
}

// ---------------------------------------------------------------------------
// Backdrop
// ---------------------------------------------------------------------------

interface StagePalette {
  top: Rgb;
  mid: Rgb;
  horizon: Rgb;
  floorTop: Rgb;
  floorBot: Rgb;
}

const LIGHT_PALETTE: StagePalette = {
  top: [247, 243, 237],
  mid: [241, 234, 226],
  horizon: [231, 222, 211],
  floorTop: [244, 237, 227],
  floorBot: [206, 191, 174],
};

const DARK_PALETTE: StagePalette = {
  top: [14, 15, 19],
  mid: [19, 20, 25],
  horizon: [31, 30, 37],
  floorTop: [37, 35, 45],
  floorBot: [9, 9, 13],
};

const HOT_PALETTE: StagePalette = {
  top: [255, 223, 192],
  mid: [254, 209, 178],
  horizon: [252, 186, 150],
  floorTop: [252, 188, 150],
  floorBot: [228, 138, 102],
};

function drawDarkStage(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  centerX: number,
  horizonY: number,
  strength: number
): void {
  if (strength <= 0.01) return;
  cx.save();

  // A soft cone of light falling from the top edge onto the word
  const cone = cx.createLinearGradient(0, 0, 0, horizonY * 1.32);
  cone.addColorStop(0, rgb([255, 244, 234], 0.2 * strength));
  cone.addColorStop(0.55, rgb([255, 240, 228], 0.07 * strength));
  cone.addColorStop(1, rgb([255, 240, 228], 0));
  cx.fillStyle = cone;
  cx.beginPath();
  cx.moveTo(centerX - width * 0.075, 0);
  cx.lineTo(centerX + width * 0.075, 0);
  cx.lineTo(centerX + width * 0.4, horizonY * 1.3);
  cx.lineTo(centerX - width * 0.4, horizonY * 1.3);
  cx.closePath();
  cx.fill();

  // Top light source bloom (the lamp just out of frame)
  const bloom = cx.createRadialGradient(centerX, -height * 0.04, 6, centerX, -height * 0.04, width * 0.34);
  bloom.addColorStop(0, rgb([255, 248, 238], 0.26 * strength));
  bloom.addColorStop(0.5, rgb([255, 240, 228], 0.09 * strength));
  bloom.addColorStop(1, rgb([255, 240, 228], 0));
  cx.fillStyle = bloom;
  cx.fillRect(centerX - width * 0.36, 0, width * 0.72, height * 0.34);

  // Powder-pink pool of light on the floor behind the keyboard
  cx.save();
  cx.translate(centerX, horizonY + height * 0.02);
  cx.scale(1, 0.32);
  const poolR = width * 0.34;
  const pool = cx.createRadialGradient(0, 0, 10, 0, 0, poolR);
  pool.addColorStop(0, rgb([255, 224, 214], 0.32 * strength));
  pool.addColorStop(0.45, rgb([236, 196, 196], 0.14 * strength));
  pool.addColorStop(1, rgb([200, 172, 184], 0));
  cx.fillStyle = pool;
  cx.beginPath();
  cx.arc(0, 0, poolR, 0, TAU);
  cx.fill();
  cx.restore();

  cx.restore();
}

function drawBackdrop(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonY: number,
  fever: number,
  t: number,
  dark: boolean,
  reduced: boolean
): void {
  const centerX = width * 0.5;
  const base = dark ? DARK_PALETTE : LIGHT_PALETTE;
  const pal = (key: keyof StagePalette): Rgb => mixRgb(base[key], HOT_PALETTE[key], fever);

  // 1. Studio sky + floor gradient
  const sky = cx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, rgb(pal("top")));
  sky.addColorStop(0.34, rgb(pal("mid")));
  sky.addColorStop(0.56, rgb(pal("horizon")));
  sky.addColorStop(0.565, rgb(pal("floorTop")));
  sky.addColorStop(0.8, rgb(pal("floorBot")));
  sky.addColorStop(1, rgb(mixRgb(pal("floorBot"), [0, 0, 0], 0.18)));
  cx.fillStyle = sky;
  cx.fillRect(0, 0, width, height);

  // 2. Soft key light from the top
  const keyLight = cx.createRadialGradient(
    centerX,
    height * 0.16,
    12,
    centerX,
    height * 0.16,
    Math.max(width, height) * 0.82
  );
  const keyA = (dark ? 0.2 : 0.88) * (1 - fever * (dark ? 0.3 : 0.55));
  keyLight.addColorStop(0, rgb([255, 250, 242], keyA));
  keyLight.addColorStop(0.45, rgb([255, 246, 235], keyA * 0.45));
  keyLight.addColorStop(1, rgb([255, 246, 235], 0));
  cx.fillStyle = keyLight;
  cx.fillRect(0, 0, width, height);

  // 3. Dark stage: cone + floor pool; light: editorial halo; both fade into the warm fever stage
  if (dark) {
    drawDarkStage(cx, width, height, centerX, horizonY, 1 - fever);
  }

  if (dark && fever < 0.92) {
    drawHalo(cx, width, height, centerX, horizonY, fever, t);
  }

  // 4. Warm haze gathering at the horizon when fever rises / on the warm reference stage
  if (fever > 0.01) {
    const heatGlow = cx.createRadialGradient(centerX, horizonY, 30, centerX, horizonY, width * 0.7);
    heatGlow.addColorStop(0, rgb([255, 244, 226], 0.26 * fever));
    heatGlow.addColorStop(0.5, rgb([255, 200, 160], 0.1 * fever));
    heatGlow.addColorStop(1, rgb([255, 200, 160], 0));
    cx.fillStyle = heatGlow;
    cx.fillRect(0, 0, width, height);
  }

  // 5. Fine floor grid for the dark stage
  if (dark && fever < 0.6) {
    drawFloorGrid(cx, width, height, horizonY, fever);
  }

  // 6. Horizon light seam
  const seam = cx.createLinearGradient(0, 0, width, 0);
  const seamCol: Rgb = fever > 0.3 ? [255, 243, 226] : dark ? [236, 228, 232] : [255, 252, 246];
  const seamA = fever > 0.3 ? 0.55 : dark ? 0.4 : 0.75;
  seam.addColorStop(0, rgb(seamCol, 0));
  seam.addColorStop(0.5, rgb(seamCol, seamA));
  seam.addColorStop(1, rgb(seamCol, 0));
  cx.fillStyle = seam;
  cx.fillRect(0, horizonY - 1, width, 2);

  // 7. Slanted light shafts only on the light paper stage
  if (!dark && !reduced) drawLightShafts(cx, width, height, fever);

  // 8. Paper grain speckles + floating dust motes
  drawGrain(cx, width, height, fever, dark, reduced);
  drawMotes(cx, width, height, centerX, fever, t, dark, reduced);

  if (fever > 0.35) drawEmbers(cx, width, height, centerX, fever, t, reduced);
}

function drawHalo(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  centerX: number,
  horizonY: number,
  fever: number,
  t: number
): void {
  const cy = horizonY - height * 0.105;
  const R = Math.min(width * 0.295, height * 0.385);
  const disc = cx.createRadialGradient(centerX, cy, R * 0.08, centerX, cy, R);
  const tint = mixRgb([244, 236, 230], [255, 112, 54], fever);
  disc.addColorStop(0, rgb(tint, 0.3 - 0.14 * fever));
  disc.addColorStop(0.58, rgb(tint, 0.12 - 0.04 * fever));
  disc.addColorStop(1, rgb(tint, 0));
  cx.fillStyle = disc;
  cx.fillRect(centerX - R, cy - R, R * 2, R * 2);

  // Fine concentric rings
  const ink = mixRgb([232, 222, 214], [255, 132, 76], fever);
  cx.save();
  cx.lineWidth = 1.1;
  cx.strokeStyle = rgb(ink, (0.16 + 0.08 * fever) * (1 - 0.4 * fever));
  cx.beginPath();
  cx.arc(centerX, cy, R * 0.96, 0, TAU);
  cx.stroke();
  cx.strokeStyle = rgb(ink, 0.09 + 0.1 * fever);
  cx.beginPath();
  cx.arc(centerX, cy, R * 0.72, 0, TAU);
  cx.stroke();
  cx.strokeStyle = rgb(ink, 0.05 + 0.07 * fever);
  cx.beginPath();
  cx.arc(centerX, cy, R * 0.48, 0, TAU);
  cx.stroke();

  // Dial ticks around the outer ring
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU - Math.PI / 2 + t * 0.012;
    const major = i % 6 === 0;
    const r0 = R * 0.965;
    const r1 = R * (major ? 0.995 : 0.982);
    cx.strokeStyle = rgb(ink, major ? 0.26 + 0.2 * fever : 0.12 + 0.1 * fever);
    cx.lineWidth = major ? 1.5 : 1.0;
    cx.beginPath();
    cx.moveTo(centerX + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    cx.lineTo(centerX + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    cx.stroke();
  }

  // Signature orange arcs (lower half, away from the HUD)
  const arcR = R * 0.96;
  cx.lineCap = "round";
  cx.lineWidth = Math.max(2.4, R * 0.013);
  cx.strokeStyle = rgb([255, 80, 28], 0.62 + 0.28 * fever);
  cx.beginPath();
  cx.arc(centerX, cy, arcR, 0.42 + t * 0.01, 1.06 + t * 0.01);
  cx.stroke();

  cx.lineWidth = Math.max(1.6, R * 0.008);
  cx.strokeStyle = rgb([255, 110, 58], 0.26 + 0.3 * fever);
  cx.beginPath();
  cx.arc(centerX, cy, arcR * 0.965, 2.16 - t * 0.008, 2.5 - t * 0.008);
  cx.stroke();

  // Small orbiting bead at the start of the long arc
  const beadA = 0.42 + t * 0.01;
  cx.fillStyle = rgb([255, 90, 36], 0.95);
  cx.beginPath();
  cx.arc(centerX + Math.cos(beadA) * arcR, cy + Math.sin(beadA) * arcR, Math.max(2.6, R * 0.016), 0, TAU);
  cx.fill();
  cx.restore();
}

function drawFloorGrid(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonY: number,
  fever: number
): void {
  const centerX = width * 0.5;
  const vpY = horizonY - height * 0.2;
  const t0 = (horizonY - vpY) / (height - vpY);
  const line = mixRgb([70, 48, 28], [255, 122, 62], fever);
  cx.save();

  // Radial floor lines converging to the vanishing point
  for (let i = -15; i <= 15; i++) {
    const bx = centerX + i * width * 0.085;
    const sx = centerX + (bx - centerX) * t0;
    const a = (0.04 + 0.05 * hash(i * 3.71 + 5.3)) * (0.75 + 0.8 * fever);
    cx.strokeStyle = rgb(line, a);
    cx.lineWidth = 1;
    cx.beginPath();
    cx.moveTo(sx, horizonY + 1);
    cx.lineTo(bx, height);
    cx.stroke();
  }

  // Horizontal depth lines
  for (let k = 1; k <= 13; k++) {
    const q = k / 13;
    const yy = horizonY + (height - horizonY) * Math.pow(q, 1.95);
    const a = (0.03 + 0.075 * q) * (0.75 + 0.85 * fever);
    cx.strokeStyle = rgb(line, a);
    cx.lineWidth = 1;
    cx.beginPath();
    cx.moveTo(0, yy);
    cx.lineTo(width, yy);
    cx.stroke();
  }
  cx.restore();
}

function drawLightShafts(cx: CanvasRenderingContext2D, width: number, height: number, fever: number): void {
  const beams: [number, number, number, number][] = [
    [0.22, 0.44, 0.62, 0.27],
    [0.57, 0.66, 0.9, 0.7],
    [0.06, 0.14, 0.31, 0.15],
  ];
  cx.save();
  for (let i = 0; i < beams.length; i++) {
    const [xTop0, xTop1, xBot1, xBot0] = beams[i];
    const bottomY = height * 0.8;
    const grad = cx.createLinearGradient(0, 0, 0, bottomY);
    const alpha = (i === 1 ? 0.075 : 0.1) * (1 - fever) + 0.11 * fever;
    grad.addColorStop(0, rgb(mixRgb([255, 252, 244], [255, 132, 70], fever), alpha));
    grad.addColorStop(0.65, rgb(mixRgb([255, 250, 240], [255, 110, 55], fever), alpha * 0.42));
    grad.addColorStop(1, rgb(mixRgb([255, 250, 240], [255, 110, 55], fever), 0));
    cx.fillStyle = grad;
    cx.beginPath();
    cx.moveTo(width * xTop0, -10);
    cx.lineTo(width * xTop1, -10);
    cx.lineTo(width * xBot1, bottomY);
    cx.lineTo(width * xBot0, bottomY);
    cx.closePath();
    cx.fill();
  }
  cx.restore();
}

function drawGrain(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fever: number,
  dark: boolean,
  reduced: boolean
): void {
  const col = dark
    ? mixRgb([255, 232, 210], [255, 228, 200], fever)
    : mixRgb([64, 44, 26], [255, 228, 200], fever);
  cx.save();
  const count = reduced ? 56 : 190;
  for (let i = 0; i < count; i++) {
    const x = hash(i * 7.13 + 0.31) * width;
    const y = hash(i * 9.7 + 1.7) * height;
    const s = 0.6 + hash(i * 3.3 + 0.9) * 1.7;
    const a = (0.025 + hash(i * 5.1 + 2.2) * 0.045) * (dark ? 0.75 : 1);
    cx.fillStyle = rgb(col, a);
    cx.fillRect(x, y, s, s);
  }
  cx.restore();
}

function drawMotes(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  centerX: number,
  fever: number,
  t: number,
  dark: boolean,
  reduced: boolean
): void {
  const baseCol: Rgb = dark ? [255, 236, 228] : [255, 248, 238];
  cx.save();
  const count = reduced ? 16 : 54;
  for (let i = 0; i < count; i++) {
    const bx = hash(i * 2.37 + 0.17) * width;
    const by = (0.05 + hash(i * 4.91 + 0.7) * 0.78) * height;
    const x = bx + Math.sin(t * (0.25 + hash(i * 1.3) * 0.35) + i * 1.7) * 10;
    const y = by + Math.cos(t * (0.2 + hash(i * 1.9) * 0.3) + i * 0.9) * 8;
    const r = 0.9 + hash(i * 5.53) * 2.6;
    const tw = 0.5 + 0.5 * Math.sin(t * (0.8 + hash(i * 2.2)) + i * 2.1);
    const a = (0.08 + 0.22 * tw) * (1 - 0.25 * fever) * (dark ? 0.8 : 1);
    cx.fillStyle = rgb(mixRgb(baseCol, [255, 160, 100], fever), a);
    fillCircle(cx, x, y, r);
  }

  // A few larger, very soft bokeh discs for depth
  const bokehCount = reduced ? 2 : 6;
  for (let i = 0; i < bokehCount; i++) {
    const x = (0.12 + hash(i * 8.3 + 1.1) * 0.76) * width + Math.sin(t * 0.2 + i) * 16;
    const y = (0.16 + hash(i * 6.7 + 2.9) * 0.5) * height;
    const r = 22 + hash(i * 3.1) * 40;
    const a = (dark ? 0.035 : 0.05) * (1 + 0.2 * hash(i * 2.2)) * (1 - 0.4 * fever);
    const g = cx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgb(mixRgb([255, 250, 242], [255, 130, 70], fever), a));
    g.addColorStop(1, rgb(mixRgb([255, 250, 242], [255, 130, 70], fever), 0));
    cx.fillStyle = g;
    fillCircle(cx, x, y, r);
  }
  cx.restore();

  // Soft light leak in the top-left corner (light paper stage only)
  if (!dark) {
    const leak = cx.createRadialGradient(centerX * 0.18, 0, 10, centerX * 0.18, 0, width * 0.48);
    leak.addColorStop(0, rgb(mixRgb([255, 252, 244], [255, 130, 70], fever), 0.4 - 0.15 * fever));
    leak.addColorStop(0.5, rgb(mixRgb([255, 250, 240], [255, 110, 60], fever), 0.12));
    leak.addColorStop(1, rgb([255, 250, 240], 0));
    cx.fillStyle = leak;
    cx.fillRect(0, 0, centerX, height * 0.52);
  }
}

function drawEmbers(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  centerX: number,
  fever: number,
  t: number,
  reduced: boolean
): void {
  cx.save();
  const count = reduced ? 12 : 30;
  for (let i = 0; i < count; i++) {
    const phase = fract(t * (0.1 + hash(i * 3.7) * 0.08) + hash(i * 4.3 + 0.6));
    const x = centerX + (hash(i * 2.21 + 1.3) - 0.5) * width * 0.9 + Math.sin(t * 1.2 + i * 2.3) * 16;
    const y = height * 0.98 - phase * height * 0.86;
    const r = 1.1 + hash(i * 5.57) * 2.6;
    const a = Math.sin(phase * Math.PI) * 0.75 * fever;
    if (a <= 0.01) continue;
    cx.shadowColor = "rgba(255, 96, 36, 0.9)";
    cx.shadowBlur = 14;
    cx.fillStyle = rgb(mixRgb([255, 170, 90], [255, 92, 38], hash(i * 1.9)), a);
    fillCircle(cx, x, y, r);
  }
  cx.restore();
}

// ---------------------------------------------------------------------------
// Stage light + word monoliths
// ---------------------------------------------------------------------------

function drawStageLight(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonY: number,
  fever: number
): void {
  const centerX = width * 0.5;
  cx.save();
  cx.translate(centerX, horizonY + height * 0.018);
  cx.scale(1, 0.3);
  const R = Math.min(width * 0.46, 640 * computeUiScale(width, height));
  const g = cx.createRadialGradient(0, 0, 10, 0, 0, R);
  g.addColorStop(0, rgb(mixRgb([255, 247, 233], [255, 120, 60], fever), 0.55));
  g.addColorStop(0.5, rgb(mixRgb([255, 150, 84], [255, 80, 30], fever), 0.22));
  g.addColorStop(1, rgb([255, 120, 60], 0));
  cx.fillStyle = g;
  cx.beginPath();
  cx.arc(0, 0, R, 0, TAU);
  cx.fill();
  cx.restore();
}

interface WordGeometry {
  slots: LetterSlot[];
  displayChars: string[];
  effWidths: number[];
  effGap: number;
  effFont: number;
  fontSpec: string;
  xCenters: number[];
  centerX: number;
  baselineY: number;
  totalWidth: number;
}

function computeWordGeometry(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonY: number,
  engine: HotKeysEngine,
  opts: RenderOptions
): WordGeometry {
  const slots = engine.slots;
  const n = slots.length;
  const maxWidth = width * 0.84;
  const uiScale = computeUiScale(width, height);
  let fontSize = Math.min(134 * uiScale, height * 0.2, width * 0.125);
  if (n > 6) fontSize = Math.min(fontSize, maxWidth / (n * 0.66));
  fontSize = Math.max(Math.round(46 * uiScale), Math.round(fontSize));

  const fontSpecFor = (px: number) => `900 ${px}px "Segoe UI", "Arial Black", "Impact", sans-serif`;
  cx.font = fontSpecFor(fontSize);

  const displayChars = slots.map((s, i) => {
    if (s.char === " ") return " ";
    const masked =
      opts.bilingualMode === "dictation" && s.state === "pending" && !engine.revealedHintIndices.has(i);
    if (masked) return "_";
    return opts.caseMode === "upper" ? s.char.toUpperCase() : s.char;
  });

  const gapBase = clamp(fontSize * 0.095, 4 * uiScale, 16 * uiScale);
  const widths = displayChars.map((ch) => {
    if (ch === " ") return Math.max(18, fontSize * 0.32);
    if (ch === "_") return Math.max(fontSize * 0.5, fontSize * 0.46);
    const spriteAdvance = glyphAdvance(ch, fontSize);
    if (spriteAdvance !== null) return Math.max(fontSize * 0.28, spriteAdvance);
    return Math.max(fontSize * 0.44, cx.measureText(ch).width);
  });
  const rawTotal = widths.reduce((a, b) => a + b, 0) + gapBase * Math.max(0, n - 1);
  const scaleFit = rawTotal > maxWidth ? maxWidth / rawTotal : 1;

  const effFont = Math.max(Math.round(34 * uiScale), Math.round(fontSize * scaleFit));
  const fontSpec = fontSpecFor(effFont);
  const effWidths = widths.map((w) => w * scaleFit);
  const effGap = gapBase * scaleFit;
  const totalWidth = effWidths.reduce((a, b) => a + b, 0) + effGap * Math.max(0, n - 1);

  const centerX = width * 0.5;
  const baselineY = horizonY - height * 0.012;
  const xCenters: number[] = [];
  let cursor = centerX - totalWidth * 0.5;
  for (let i = 0; i < n; i++) {
    xCenters.push(cursor + effWidths[i] * 0.5);
    cursor += effWidths[i] + effGap;
  }

  return { slots, displayChars, effWidths, effGap, effFont, fontSpec, xCenters, centerX, baselineY, totalWidth };
}

function drawWordStage(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonY: number,
  engine: HotKeysEngine,
  opts: RenderOptions,
  fever: number
): void {
  const geo = computeWordGeometry(cx, width, height, horizonY, engine, opts);
  const { slots, displayChars, effWidths, effFont, fontSpec, xCenters, centerX, baselineY, totalWidth } = geo;
  const n = slots.length;
  const t = engine.pulseClock;

  // Soft amber aura behind the word
  cx.save();
  {
    const auraR = Math.min(width * 0.5, totalWidth * 0.62 + effFont * 1.1);
    const ay = baselineY - effFont * 0.36;
    const aura = cx.createRadialGradient(centerX, ay, effFont * 0.15, centerX, ay, auraR);
    aura.addColorStop(0, rgb(mixRgb([255, 190, 120], [255, 110, 55], fever), lerp(0.2, 0.3, fever)));
    aura.addColorStop(1, rgb([255, 150, 90], 0));
    cx.fillStyle = aura;
    cx.beginPath();
    cx.ellipse(centerX, ay, auraR, Math.min(width * 0.2, effFont * 0.78), 0, 0, TAU);
    cx.fill();
  }
  cx.restore();

  // Grounded contact shadow under the word
  cx.save();
  cx.translate(centerX, baselineY + effFont * 0.035);
  cx.scale(1, 0.2);
  {
    const sr = Math.min(totalWidth * 0.62, width * 0.46);
    const sg = cx.createRadialGradient(0, 0, 10, 0, 0, sr);
    sg.addColorStop(0, rgb([40, 24, 12], lerp(0.32, 0.55, fever)));
    sg.addColorStop(0.6, rgb([40, 24, 12], lerp(0.16, 0.3, fever)));
    sg.addColorStop(1, rgb([40, 24, 12], 0));
    cx.fillStyle = sg;
    cx.beginPath();
    cx.arc(0, 0, sr, 0, TAU);
    cx.fill();
  }
  cx.restore();

  for (let i = 0; i < n; i++) {
    const slot = slots[i];
    if (slot.state === "skipped") continue;

    const ch = displayChars[i];
    const lx = xCenters[i];
    const isTarget = i === engine.charIndex;
    const isFlash = slot.state === "flash";
    const isSpace = slot.char === " ";
    const isMasked =
      opts.bilingualMode === "dictation" && slot.state === "pending" && !engine.revealedHintIndices.has(i);
    const isMiss = slot.missTimer > 0;

    // Staggered springy entrance — each word rises up from the keyboard
    const epRaw = clamp((slot.enterProgress - i * 0.028) * 1.75, 0, 1);
    const ep = 1 - Math.pow(1 - epRaw, 3);
    const bounceY = -(1 - ep) * height * 0.14;
    const missShake = isMiss ? Math.sin(slot.missTimer * 72) * (8 + effFont * 0.02) : 0;
    const letterScale = 0.84 + 0.16 * ep;
    const bob = 0;

    // ---- Typed letters fracture into slabs along glowing seams -----------
    if ((slot.state === "flash" || slot.state === "shattered") && !isSpace) {
      const spriteAlpha = Math.min(1, epRaw * 2.2);
      let drewSprite = false;
      if (ch >= "A" && ch <= "Z") {
        cx.save();
        cx.translate(lx + missShake, baselineY + bounceY);
        cx.scale(letterScale, letterScale);
        drewSprite = drawGlyphFracturedAt(
          cx,
          ch,
          effFont,
          fever,
          i,
          slot.typedAge,
          spriteAlpha
        );
        if (drewSprite && slot.state === "flash" && slot.flashTimer > 0) {
          // White-hot crack flash right on the key hit
          const k = clamp(slot.flashTimer / 0.1, 0, 1);
          cx.save();
          cx.globalAlpha = k * 0.95;
          drawStarburst(cx, 0, -effFont * 0.36, effFont * 1.02, effFont * 0.42, 11);
          cx.restore();
          cx.save();
          cx.font = fontSpec;
          cx.textAlign = "center";
          cx.textBaseline = "alphabetic";
          cx.lineJoin = "round";
          cx.globalAlpha = k * 0.92;
          cx.strokeStyle = "rgba(255, 116, 44, 0.95)";
          cx.lineWidth = Math.max(3, effFont * 0.052);
          cx.strokeText(ch, 0, 0);
          cx.fillStyle = "#FFFFFF";
          cx.fillText(ch, 0, 0);
          cx.restore();
        }
        if (drewSprite && isMiss) {
          cx.save();
          const glowR = effFont * 0.8;
          const ag = cx.createRadialGradient(0, -effFont * 0.36, 2, 0, -effFont * 0.36, glowR);
          ag.addColorStop(0, "rgba(255, 70, 45, 0.4)");
          ag.addColorStop(1, "rgba(255, 70, 45, 0)");
          cx.fillStyle = ag;
          cx.beginPath();
          cx.ellipse(0, -effFont * 0.36, glowR, glowR * 0.86, 0, 0, TAU);
          cx.fill();
          cx.restore();
        }
        cx.restore();
      }
      if (!drewSprite) {
        drawFracturedLetter(
          cx,
          lx + missShake,
          baselineY + bounceY,
          ch,
          slot,
          effFont,
          fontSpec,
          effWidths[i],
          fever,
          i,
          letterScale,
          epRaw
        );
      }
      continue;
    }

    // ---- Space bar slot -------------------------------------------------
    if (isSpace) {
      const pillW = Math.max(20, effWidths[i] * 0.74);
      const pillH = Math.max(7, effFont * 0.095);
      const px = lx + missShake;
      const py = baselineY - pillH * 0.5 + bounceY + bob * 0.3;

      cx.save();
      cx.globalAlpha = Math.min(1, epRaw * 2);
      if (!isFlash) {
        cx.save();
        cx.translate(px, py + pillH * 1.5);
        cx.scale(1, 0.35);
        cx.fillStyle = rgb([40, 24, 12], 0.18);
        cx.beginPath();
        cx.arc(0, 0, pillW * 0.62, 0, TAU);
        cx.fill();
        cx.restore();
      }
      const pillGrad = cx.createLinearGradient(0, py - pillH * 0.5, 0, py + pillH * 0.5);
      if (isFlash) {
        cx.shadowColor = "rgba(255, 120, 60, 0.8)";
        cx.shadowBlur = 16;
        pillGrad.addColorStop(0, "#FFE9C8");
        pillGrad.addColorStop(1, "#FF8A3E");
      } else if (isTarget) {
        cx.shadowColor = "rgba(255, 90, 36, 0.75)";
        cx.shadowBlur = 14;
        pillGrad.addColorStop(0, "#FF8A4A");
        pillGrad.addColorStop(0.5, "#FF5A24");
        pillGrad.addColorStop(1, "#D4360E");
      } else {
        pillGrad.addColorStop(0, rgb(mixRgb([152, 139, 124], [128, 84, 72], fever), 0.85));
        pillGrad.addColorStop(1, rgb(mixRgb([104, 92, 80], [72, 44, 38], fever), 0.85));
      }
      cx.fillStyle = pillGrad;
      cx.beginPath();
      cx.roundRect(px - pillW * 0.5, py - pillH * 0.5, pillW, pillH, pillH * 0.5);
      cx.fill();
      cx.shadowColor = "rgba(0,0,0,0)";
      cx.shadowBlur = 0;
      cx.strokeStyle = isTarget || isFlash ? "rgba(255, 224, 190, 0.8)" : "rgba(255, 255, 255, 0.2)";
      cx.lineWidth = 1.2;
      cx.stroke();
      // Tiny gloss highlight
      cx.fillStyle = "rgba(255, 255, 255, 0.35)";
      cx.beginPath();
      cx.roundRect(px - pillW * 0.36, py - pillH * 0.36, pillW * 0.5, Math.max(1.5, pillH * 0.2), pillH * 0.1);
      cx.fill();
      cx.restore();
      continue;
    }

    // Save + position the letter in its own local coordinate system
    cx.save();
    cx.globalAlpha = Math.min(1, epRaw * 2.2);
    cx.translate(lx + missShake, baselineY + bounceY + bob);
    cx.scale(letterScale, letterScale);
    cx.textAlign = "center";
    cx.textBaseline = "alphabetic";
    cx.font = fontSpec;

    // ---- Masked placeholder tile (dictation mode) -----------------------
    if (isMasked) {
      const tileW = Math.max(effFont * 0.46, effWidths[i] * 0.78);
      const tileH = effFont * 0.62;
      const top = -effFont * 0.74;
      const rad = effFont * 0.12;

      // soft cast shadow
      cx.save();
      cx.fillStyle = rgb([40, 24, 12], 0.2);
      cx.beginPath();
      cx.ellipse(0, effFont * 0.05, tileW * 0.52, effFont * 0.07, 0, 0, TAU);
      cx.fill();
      cx.restore();

      // Glow for the target tile
      if (isTarget) {
        cx.save();
        const gl = cx.createRadialGradient(0, top + tileH * 0.5, 2, 0, top + tileH * 0.5, tileW * 1.15);
        gl.addColorStop(0, "rgba(255, 100, 40, 0.4)");
        gl.addColorStop(1, "rgba(255, 100, 40, 0)");
        cx.fillStyle = gl;
        cx.fillRect(-tileW * 1.2, top - tileH * 0.55, tileW * 2.4, tileH * 2.1);
        cx.restore();
      }

      const tileGrad = cx.createLinearGradient(0, top, 0, top + tileH);
      if (isTarget) {
        tileGrad.addColorStop(0, "#FF7A5E");
        tileGrad.addColorStop(0.5, "#E32612");
        tileGrad.addColorStop(1, "#7E0C06");
      } else {
        tileGrad.addColorStop(0, rgb(mixRgb([88, 82, 88], [92, 52, 44], fever)));
        tileGrad.addColorStop(0.55, rgb(mixRgb([54, 51, 57], [54, 30, 28], fever)));
        tileGrad.addColorStop(1, rgb(mixRgb([30, 28, 33], [30, 18, 18], fever)));
      }
      cx.fillStyle = tileGrad;
      cx.beginPath();
      cx.roundRect(-tileW * 0.5, top, tileW, tileH, rad);
      cx.fill();

      // Inner gloss + rim
      cx.save();
      cx.beginPath();
      cx.roundRect(-tileW * 0.5, top, tileW, tileH, rad);
      cx.clip();
      const tg = cx.createLinearGradient(0, top, 0, top + tileH);
      tg.addColorStop(0, "rgba(255, 255, 255, 0.3)");
      tg.addColorStop(0.45, "rgba(255, 255, 255, 0.02)");
      tg.addColorStop(1, "rgba(0, 0, 0, 0.18)");
      cx.fillStyle = tg;
      cx.fillRect(-tileW * 0.5, top, tileW, tileH);
      cx.restore();

      cx.strokeStyle = isTarget ? "rgba(255, 214, 180, 0.85)" : "rgba(255, 255, 255, 0.16)";
      cx.lineWidth = isTarget ? 1.8 : 1.2;
      cx.beginPath();
      cx.roundRect(-tileW * 0.5, top, tileW, tileH, rad);
      cx.stroke();

      // Orange dash in the middle
      const dashW = tileW * 0.34;
      cx.fillStyle = isTarget ? "#FFF3E2" : "rgba(255, 196, 156, 0.55)";
      cx.beginPath();
      cx.roundRect(-dashW * 0.5, top + tileH * 0.5 - effFont * 0.035, dashW, effFont * 0.07, effFont * 0.035);
      cx.fill();

      cx.restore(); // local letter transform
      continue;
    }

    // ---- Pre-baked 3D sprite letters (A-Z) -------------------------------
    if (ch >= "A" && ch <= "Z" && !isFlash) {
      // Soft aura behind the active / missed letter
      if (isTarget || isMiss) {
        const glowR = effFont * 0.8;
        const ag = cx.createRadialGradient(0, -effFont * 0.36, 2, 0, -effFont * 0.36, glowR);
        if (isMiss) {
          ag.addColorStop(0, "rgba(255, 70, 45, 0.42)");
          ag.addColorStop(1, "rgba(255, 70, 45, 0)");
        } else {
          ag.addColorStop(0, rgb(mixRgb([255, 108, 46], [255, 80, 30], fever), lerp(0.26, 0.36, fever)));
          ag.addColorStop(1, "rgba(255, 100, 40, 0)");
        }
        cx.fillStyle = ag;
        cx.beginPath();
        cx.ellipse(0, -effFont * 0.36, glowR, glowR * 0.82, 0, 0, TAU);
        cx.fill();
      }
      if (drawGlyphIntactAt(cx, ch, effFont, fever, 1)) {
        if (isTarget) {
          // Thin molten underline + caret marking the letter to type next
          const barW = Math.max(effFont * 0.62, effWidths[i] * 0.52);
          const barY = effFont * 0.055;
          cx.save();
          cx.shadowColor = "rgba(255, 92, 36, 0.75)";
          cx.shadowBlur = 12;
          const ug = cx.createLinearGradient(-barW * 0.5, 0, barW * 0.5, 0);
          ug.addColorStop(0, rgb(mixRgb([255, 90, 40], [255, 120, 56], fever), 0));
          ug.addColorStop(0.25, rgb(mixRgb([255, 96, 42], [255, 140, 64], fever), 1));
          ug.addColorStop(0.75, rgb(mixRgb([255, 96, 42], [255, 140, 64], fever), 1));
          ug.addColorStop(1, rgb(mixRgb([255, 90, 40], [255, 120, 56], fever), 0));
          cx.fillStyle = ug;
          cx.beginPath();
          cx.roundRect(-barW * 0.5, barY, barW, Math.max(2.5, effFont * 0.032), effFont * 0.016);
          cx.fill();
          cx.restore();
        }
        cx.restore(); // local letter transform
        continue;
      }
    }

    // ---- Cast floor shadow ------------------------------------------------
    if (!isFlash) {
      cx.save();
      cx.transform(1, 0, 0.62, -0.24, 0, 0);
      cx.fillStyle = rgb([36, 24, 14], lerp(0.2, 0.34, fever));
      cx.fillText(ch, 0, 0);
      cx.restore();
    }

    // ---- Correct-letter flash --------------------------------------------
    if (isFlash) {
      drawStarburst(cx, 0, -effFont * 0.36, effFont * 1.0, effFont * 0.48, 11);
      cx.lineJoin = "round";
      cx.strokeStyle = "#161415";
      cx.lineWidth = Math.max(5, effFont * 0.068);
      cx.strokeText(ch, 0, 0);
      cx.fillStyle = "#FFFFFF";
      cx.fillText(ch, 0, 0);
      // Orange inner stroke for extra punch
      cx.strokeStyle = "rgba(255, 100, 42, 0.9)";
      cx.lineWidth = Math.max(1.8, effFont * 0.02);
      cx.strokeText(ch, 0, 0);
      cx.restore();
      continue;
    }

    // ---- Soft orange aura behind the active letter ----------------------
    if (isMiss) {
      cx.save();
      const glowR = effFont * 0.82;
      const ag = cx.createRadialGradient(0, -effFont * 0.36, 2, 0, -effFont * 0.36, glowR);
      ag.addColorStop(0, "rgba(255, 70, 45, 0.4)");
      ag.addColorStop(1, "rgba(255, 70, 45, 0)");
      cx.fillStyle = ag;
      cx.beginPath();
      cx.ellipse(0, -effFont * 0.36, glowR, glowR * 0.86, 0, 0, TAU);
      cx.fill();
      cx.restore();
    }

    // ---- Extruded 3D side walls -----------------------------------------
    const vanishX = centerX;
    const vanishY = horizonY - effFont * 0.38;
    const localVx = (vanishX - lx) / letterScale;
    const localVy = (vanishY - (baselineY + bounceY + bob)) / letterScale;
    const layers = 22;
    const maxDepth = 0.092;

    const sideNear = isMiss
      ? ([124, 36, 26] as Rgb)
      : isTarget
        ? mixRgb([96, 66, 52], [150, 110, 50], fever)
        : mixRgb([58, 56, 64], [92, 66, 28], fever);
    const sideFar = isMiss
      ? ([48, 12, 9] as Rgb)
      : isTarget
        ? mixRgb([40, 24, 16], [60, 40, 16], fever)
        : mixRgb([18, 17, 22], [34, 22, 10], fever);

    for (let d = layers; d >= 1; d--) {
      const prog = d / layers;
      const depth = prog * maxDepth;
      cx.save();
      cx.translate(localVx * depth, localVy * depth * 0.85);
      cx.scale(1 - depth * 0.72, 1 - depth * 0.72);
      cx.fillStyle = rgb(mixRgb(sideNear, sideFar, Math.pow(prog, 0.9)));
      cx.fillText(ch, 0, 0);
      cx.restore();
    }

    // ---- Front face (matte graphite; warm gold when the stage is on fire) -
    const face = cx.createLinearGradient(0, -effFont * 0.86, 0, 0);
    if (isMiss) {
      face.addColorStop(0, "#FF8468");
      face.addColorStop(0.42, "#EE5234");
      face.addColorStop(1, "#9C1E12");
    } else {
      face.addColorStop(0, rgb(mixRgb([96, 94, 104], [255, 236, 150], fever)));
      face.addColorStop(0.34, rgb(mixRgb([58, 56, 66], [238, 192, 72], fever)));
      face.addColorStop(0.74, rgb(mixRgb([36, 34, 42], [172, 128, 40], fever)));
      face.addColorStop(1, rgb(mixRgb([22, 21, 26], [112, 82, 26], fever)));
    }
    cx.fillStyle = face;
    cx.fillText(ch, 0, 0);

    // Subtle top gloss (kept restrained so the letters read as matte graphite)
    const gloss = cx.createLinearGradient(0, -effFont * 0.86, 0, -effFont * 0.3);
    gloss.addColorStop(0, "rgba(255, 255, 255, 0.24)");
    gloss.addColorStop(0.5, "rgba(255, 255, 255, 0.05)");
    gloss.addColorStop(1, "rgba(255, 255, 255, 0)");
    cx.fillStyle = gloss;
    cx.fillText(ch, 0, 0);

    // Faint warm bounce light along the bottom edge
    const bounce = cx.createLinearGradient(0, -effFont * 0.3, 0, 0);
    bounce.addColorStop(0, "rgba(255, 150, 90, 0)");
    bounce.addColorStop(1, isMiss ? "rgba(255, 220, 210, 0.26)" : rgb(mixRgb([255, 150, 90], [255, 150, 90], fever), 0.12));
    cx.fillStyle = bounce;
    cx.fillText(ch, 0, 0);

    // Bevel edge
    cx.lineJoin = "round";
    cx.lineWidth = isMiss ? 2.2 : isTarget ? 2 : 1.1;
    cx.strokeStyle = isMiss
      ? "rgba(255, 222, 208, 0.82)"
      : isTarget
      ? "rgba(255, 156, 98, 0.55)"
      : "rgba(255, 255, 255, 0.15)";
    cx.strokeText(ch, 0, 0);

    cx.restore(); // local letter transform
  }
}

// ---------------------------------------------------------------------------
// Fractured (already typed) letters
// ---------------------------------------------------------------------------

function drawFracturedLetter(
  cx: CanvasRenderingContext2D,
  lx: number,
  baseY: number,
  ch: string,
  slot: LetterSlot,
  effFont: number,
  fontSpec: string,
  effWidth: number,
  fever: number,
  slotIndex: number,
  letterScale: number,
  epRaw: number
): void {
  const f = effFont;
  const alpha = Math.min(1, epRaw * 2.2);
  if (alpha <= 0.01) return;

  const seed = hash((ch.charCodeAt(0) || 32) * 0.731 + slotIndex * 2.39 + 1.7);
  const tilt = (seed - 0.5) * 0.3;
  const cs = Math.cos(tilt);
  const sn = Math.sin(tilt);
  const cut0 = -f * (0.1 + 0.09 * hash(seed * 7.3 + 1.1));
  const cut1 = f * (0.11 + 0.1 * hash(seed * 5.1 + 2.3));
  const bands: [number, number][] = [
    [-f * 1.35, cut0],
    [cut0, cut1],
    [cut1, f * 1.35],
  ];

  const faceTop = mixRgb([96, 94, 104], [255, 232, 144], fever);
  const faceMid = mixRgb([56, 54, 64], [230, 184, 68], fever);
  const faceBot = mixRgb([27, 26, 33], [144, 106, 32], fever);
  const sideCol = mixRgb([18, 17, 22], [84, 60, 20], fever);
  const wClip = Math.max(effWidth * 1.4 + f * 0.5, f * 1.4);

  cx.save();
  cx.globalAlpha = alpha;
  cx.translate(lx, baseY);
  cx.scale(letterScale, letterScale);
  cx.font = fontSpec;
  cx.textAlign = "center";
  cx.textBaseline = "alphabetic";

  // Work in a frame centred on the glyph: origin = middle of the letter,
  // baseline = +midY, so cuts, slabs and rotations all pivot about the centre.
  const midY = f * 0.36;
  cx.translate(0, -midY);

  // 1. Warm glow seeping out of the broken letter
  {
    const g = cx.createRadialGradient(0, 0, f * 0.05, 0, 0, f * 0.95);
    g.addColorStop(0, rgb(mixRgb([255, 92, 32], [255, 150, 70], fever), 0.2));
    g.addColorStop(1, rgb([255, 92, 32], 0));
    cx.fillStyle = g;
    cx.beginPath();
    cx.ellipse(0, 0, f * 0.95, f * 0.72, 0, 0, TAU);
    cx.fill();
  }

  // 2. Slabs: each band of the glyph is drawn inside a rotated clip and
  //    nudged a little out of place, so the letter looks split open.
  const slabShiftX = [
    -f * 0.035,
    (hash(seed * 3.7) - 0.5) * f * 0.04,
    (hash(seed * 9.1 + 3.3) - 0.5) * f * 0.075,
  ];
  for (let b = 0; b < 3; b++) {
    const [lo, hi] = bands[b];
    const dy = b === 0 ? -f * 0.008 : b === 1 ? 0 : (hash(seed * 2.6) - 0.35) * f * 0.05;
    const rot = b === 0 ? -0.028 : b === 1 ? 0.016 : 0.06 + (hash(seed * 4.2) - 0.5) * 0.03;
    const dx = slabShiftX[b];

    cx.save();
    // Clip polygon: the band rectangle expressed in the unrotated local frame
    const a = wClip;
    const corners: [number, number][] = [
      [a, lo],
      [a, hi],
      [-a, hi],
      [-a, lo],
    ];
    cx.beginPath();
    for (let c = 0; c < 4; c++) {
      const fx = corners[c][0];
      const fy = corners[c][1]; // cuts are measured from the glyph's vertical centre
      const wx = fx * cs - fy * sn;
      const wy = fx * sn + fy * cs;
      if (c === 0) cx.moveTo(wx, wy);
      else cx.lineTo(wx, wy);
    }
    cx.closePath();
    cx.clip();

    // Move the slab: rotate about the glyph centre, then nudge
    cx.translate(dx, dy);
    cx.rotate(rot);

    // Dark extrusion (thickness of the broken slab)
    for (let d = 7; d >= 1; d--) {
      const k = d / 7;
      cx.save();
      cx.translate(0, k * f * 0.055);
      cx.fillStyle = rgb(mixRgb(sideCol, [8, 7, 9], k * 0.45));
      cx.fillText(ch, 0, midY);
      cx.restore();
    }

    // Front face
    const face = cx.createLinearGradient(0, -midY, 0, midY + f * 0.1);
    face.addColorStop(0, rgb(faceTop));
    face.addColorStop(0.46, rgb(faceMid));
    face.addColorStop(1, rgb(faceBot));
    cx.fillStyle = face;
    cx.fillText(ch, 0, midY);

    cx.fillStyle = "rgba(255, 255, 255, 0.08)";
    cx.fillText(ch, 0, midY);

    cx.restore();
  }

  // 3. Glowing seams run along the two cuts
  const seamCore = mixRgb([255, 92, 32], [255, 156, 74], fever);
  for (let k = 0; k < 2; k++) {
    const fy = k === 0 ? cut0 : cut1;
    const L = Math.min(effWidth * 0.62 + f * 0.1, f * 0.72);
    const cxw = -sn * fy;
    const cyw = cs * fy;
    const x0 = cxw - cs * L;
    const y0p = cyw - sn * L;
    const x1 = cxw + cs * L;
    const y1p = cyw + sn * L;
    cx.lineCap = "round";
    cx.save();
    cx.shadowColor = rgb(seamCore, 0.95);
    cx.shadowBlur = f * 0.14;
    cx.strokeStyle = rgb(seamCore, 0.5);
    cx.lineWidth = f * 0.09;
    cx.beginPath();
    cx.moveTo(x0, y0p);
    cx.lineTo(x1, y1p);
    cx.stroke();
    cx.restore();
    cx.strokeStyle = rgb(seamCore, 1);
    cx.lineWidth = Math.max(2, f * 0.042);
    cx.beginPath();
    cx.moveTo(x0, y0p);
    cx.lineTo(x1, y1p);
    cx.stroke();
    cx.strokeStyle = "rgba(255, 238, 204, 0.95)";
    cx.lineWidth = Math.max(1, f * 0.013);
    cx.beginPath();
    cx.moveTo(x0, y0p);
    cx.lineTo(x1, y1p);
    cx.stroke();
  }

  // 4. Two chips knocked loose beside the cuts
  for (let k = 0; k < 2; k++) {
    const hx = hash(seed * 11.3 + k * 4.7);
    const qs = f * (0.06 + 0.045 * hx);
    const qx = (k === 0 ? -1 : 1) * (effWidth * 0.42 + f * (0.08 + 0.1 * hx));
    const qy = -f * (0.28 + 0.34 * hash(seed * 5.9 + k * 2.1)) + f * 0.05 * (k === 0 ? -1 : 1);
    cx.save();
    cx.translate(qx, qy);
    cx.rotate((hx - 0.5) * 1.2);
    cx.fillStyle = rgb(mixRgb([34, 32, 38], [176, 134, 48], fever));
    cx.beginPath();
    cx.moveTo(-qs, -qs * 0.45);
    cx.lineTo(qs * 0.75, -qs * 0.6);
    cx.lineTo(qs, qs * 0.5);
    cx.lineTo(-qs * 0.6, qs * 0.62);
    cx.closePath();
    cx.fill();
    cx.strokeStyle = rgb(seamCore, 0.9);
    cx.lineWidth = Math.max(1.4, f * 0.022);
    cx.beginPath();
    cx.moveTo(-qs * 0.8, -qs * 0.3);
    cx.lineTo(qs * 0.7, -qs * 0.42);
    cx.stroke();
    cx.restore();
  }

  cx.restore();
}

// ---------------------------------------------------------------------------
// Mechanical keyboard
// ---------------------------------------------------------------------------

function drawKeyboard(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: HotKeysEngine,
  fever: number,
  dark: boolean
): void {
  const kb = projectKeyboard(width, height);
  const centerX = width * 0.5;
  const t = engine.pulseClock;
  const uiScale = computeUiScale(width, height);
  const expectedChar = engine.phase === "playing" ? engine.getNextExpectedChar() : null;
  const expectedKeyId = expectedChar ? normalizeCharToKeyId(expectedChar) : "";

  // Soft backlight behind the keyboard (an ellipse that fades to nothing —
  // it must never wash out the word sitting under the keys)
  cx.save();
  {
    cx.translate(centerX, height * 0.7);
    cx.scale(1, 0.4);
    const R = width * 0.46;
    const cxGlow = cx.createRadialGradient(0, 0, 10, 0, 0, R);
    if (fever > 0.02) {
      cxGlow.addColorStop(0, rgb([255, 96, 42], 0.16 + 0.22 * fever));
      cxGlow.addColorStop(0.55, rgb([255, 80, 34], 0.06 + 0.08 * fever));
    } else if (dark) {
      cxGlow.addColorStop(0, rgb([196, 170, 152], 0.05));
      cxGlow.addColorStop(0.55, rgb([160, 130, 120], 0.02));
    } else {
      cxGlow.addColorStop(0, rgb([255, 244, 226], 0.1));
      cxGlow.addColorStop(0.55, rgb([255, 236, 214], 0.04));
    }
    cxGlow.addColorStop(1, "rgba(255, 230, 200, 0)");
    cx.fillStyle = cxGlow;
    cx.beginPath();
    cx.arc(0, 0, R, 0, TAU);
    cx.fill();
  }
  cx.restore();


  // Deep soft floor shadow under the tray (elliptical)
  cx.save();
  cx.translate(centerX, height * 0.912);
  cx.scale(1, 0.22);
  {
    const sr = width * 0.5;
    const sh = cx.createRadialGradient(0, 0, sr * 0.1, 0, 0, sr);
    sh.addColorStop(0, "rgba(18, 11, 7, 0.58)");
    sh.addColorStop(0.6, "rgba(18, 11, 7, 0.32)");
    sh.addColorStop(1, "rgba(18, 11, 7, 0)");
    cx.fillStyle = sh;
    cx.beginPath();
    cx.arc(0, 0, sr, 0, TAU);
    cx.fill();
  }
  cx.restore();

  const tray = kb.tray;
  const trayPts: ProjectedPoint[] = [tray[0], tray[1], tray[2], tray[3]];

  // Front lip (keyboard slab thickness)
  const lipTopL = tray[3];
  const lipTopR = tray[2];
  const lipBotR = { x: lipTopR.x + 12, y: lipTopR.y + 20 };
  const lipBotL = { x: lipTopL.x - 12, y: lipTopL.y + 20 };
  {
    const lipGrad = cx.createLinearGradient(0, lipTopL.y, 0, lipBotL.y);
    lipGrad.addColorStop(0, rgb(mixRgb([36, 33, 39], [40, 18, 16], fever)));
    lipGrad.addColorStop(0.45, rgb(mixRgb([19, 18, 21], [20, 10, 11], fever)));
    lipGrad.addColorStop(1, "#08070A");
    drawQuad(cx, [lipTopL, lipTopR, lipBotR, lipBotL], lipGrad);
    traceQuad(cx, [lipTopL, lipTopR, lipBotR, lipBotL]);
    cx.strokeStyle = "rgba(0, 0, 0, 0.55)";
    cx.lineWidth = 1.5;
    cx.stroke();
  }

  // Tray body
  traceRoundedQuad(cx, trayPts, 0.035);
  {
    const trayGrad = cx.createLinearGradient(0, tray[0].y, 0, tray[3].y);
    trayGrad.addColorStop(0, rgb(mixRgb([60, 57, 65], [74, 34, 26], fever)));
    trayGrad.addColorStop(0.42, rgb(mixRgb([38, 36, 43], [42, 19, 17], fever)));
    trayGrad.addColorStop(0.82, rgb(mixRgb([22, 21, 25], [20, 12, 13], fever)));
    trayGrad.addColorStop(1, rgb(mixRgb([14, 13, 16], [11, 8, 9], fever)));
    cx.fillStyle = trayGrad;
    cx.fill();
    cx.strokeStyle = rgb([255, 224, 196], 0.22 + 0.22 * fever);
    cx.lineWidth = 1.5;
    cx.stroke();
  }

  // Inner rim
  traceRoundedQuad(cx, shrinkPts(trayPts, 0.02, 0), 0.045);
  cx.strokeStyle = "rgba(255, 255, 255, 0.07)";
  cx.lineWidth = 1;
  cx.stroke();

  // Status LED + inner top shadow
  {
    const led = { x: lerp(tray[0].x, tray[1].x, 0.03) + (tray[3].x - tray[0].x) * 0.028, y: lerp(tray[0].y, tray[1].y, 0) + (tray[3].y - tray[0].y) * 0.04 };
    cx.save();
    cx.shadowColor = "rgba(255, 90, 36, 0.9)";
    cx.shadowBlur = 9;
    cx.fillStyle = "#FF642C";
    cx.beginPath();
    cx.arc(led.x, led.y, 2.6, 0, TAU);
    cx.fill();
    cx.shadowBlur = 0;
    cx.shadowColor = "rgba(0,0,0,0)";
    cx.fillStyle = "rgba(255, 240, 220, 0.38)";
    cx.beginPath();
    cx.arc(led.x + 11, led.y, 1.6, 0, TAU);
    cx.fill();
    cx.restore();
  }

  // Subtle glow strip along the front lip
  {
    const seam = cx.createLinearGradient(lipTopL.x, 0, lipTopR.x, 0);
    seam.addColorStop(0, rgb([255, 90, 36], 0));
    seam.addColorStop(0.5, rgb([255, 90, 36], 0.34 + 0.34 * fever));
    seam.addColorStop(1, rgb([255, 90, 36], 0));
    cx.fillStyle = seam;
    cx.fillRect(lipTopL.x + 30, lipTopL.y + 10, lipTopR.x - lipTopL.x - 60, 2);
  }

  // The tray and the neutral keycaps are one pre-baked plate (the full
  // vector keyboard replayed about sixty keycaps every frame otherwise).
  {
    const sx = width / (KEYBOARD_PLATE.stageW / 2);
    const sy = height / (KEYBOARD_PLATE.stageH / 2);
    // The plate is the keyboard slice of the 1220×760 design (source at 2×).
    cx.drawImage(
      keyboardPlate,
      0,
      (KEYBOARD_PLATE.y / 2) * sy,
      (KEYBOARD_PLATE.w / 2) * sx,
      (KEYBOARD_PLATE.h / 2) * sy
    );
  }

  // Only the keys that are lit, pressed or popping need vector paint on
  // top of the plate.
  for (const k of kb.keys) {
    const st = engine.keyStates[k.def.id];
    const active =
      (expectedKeyId !== "" && k.def.id === expectedKeyId) ||
      (st !== undefined &&
        (st.press > 0.002 || st.heat > 0.002 || st.ripple > 0.002 || st.pop > 0)) ||
      (engine.phase === "cleared" && k.def.kind === "space");
    if (active) drawKey(cx, k, engine, expectedKeyId, fever, t, uiScale);
  }
}

function drawKey(
  cx: CanvasRenderingContext2D,
  k: ProjectedKey,
  engine: HotKeysEngine,
  expectedKeyId: string,
  fever: number,
  t: number,
  uiScale: number
): void {
  const st =
    engine.keyStates[k.def.id] ?? { press: 0, heat: 0, ripple: 0, pop: 0, popLabel: "" };
  const isTarget = expectedKeyId !== "" && k.def.id === expectedKeyId && (k.def.kind === "char" || k.def.kind === "space");
  const pulse = 0.5 + 0.5 * Math.sin(t * 5.2 + k.def.row * 0.55 + k.def.xStart * 0.45);
  const hot = clamp(Math.max(st.heat, isTarget ? 0.72 + 0.24 * pulse : 0), 0, 1);
  const press = st.press;

  const baseQuad = shrinkPts([k.tl, k.tr, k.br, k.bl], 0.045, 0);
  const inset = 0.06 + press * 0.02;
  const lift = k.height * (0.088 + (isTarget ? 0.03 * pulse : 0)) - press * k.height * 0.11;
  const topQuad = shrinkPts([k.tl, k.tr, k.br, k.bl], inset, lift);
  const topC = ptsCenter(topQuad);
  const topMinY = Math.min(topQuad[0].y, topQuad[1].y);
  const topMaxY = Math.max(topQuad[2].y, topQuad[3].y);

  // Anchor shadow beneath the key
  drawQuad(cx, shrinkPts([k.tl, k.tr, k.br, k.bl], 0.02, 0), "rgba(0, 0, 0, 0.45)");

  // --- Side walls ---
  const frontTop = mixRgb([64, 62, 70], [232, 64, 42], hot);
  const frontBot = mixRgb([20, 19, 23], [122, 24, 12], hot);
  const sideTop = mixRgb([44, 42, 50], [156, 36, 24], hot);
  const sideBot = mixRgb([12, 11, 14], [70, 14, 10], hot);

  // Left wall
  {
    const p = shrinkPts(baseQuad, 0.03, 0);
    const g = cx.createLinearGradient(p[0].x, topQuad[0].y, p[0].x, p[3].y + 6);
    g.addColorStop(0, rgb(sideTop));
    g.addColorStop(1, rgb(sideBot));
    drawQuad(cx, [p[0], topQuad[0], topQuad[3], p[3]], rgb(sideBot));
    drawQuad(cx, [p[0], topQuad[0], topQuad[3], p[3]], g);
  }
  // Right wall
  {
    const p = shrinkPts(baseQuad, 0.035, 0);
    const g = cx.createLinearGradient(p[1].x, topQuad[1].y, p[1].x, p[2].y + 6);
    g.addColorStop(0, rgb(mixRgb(sideTop, [255, 110, 56], hot * 0.25) as Rgb));
    g.addColorStop(1, rgb(mixRgb(sideBot, [100, 26, 12], hot * 0.25) as Rgb));
    drawQuad(cx, [p[1], topQuad[1], topQuad[2], p[2]], rgb(sideBot));
    drawQuad(cx, [p[1], topQuad[1], topQuad[2], p[2]], g);
  }
  // Front wall (widest visible face)
  {
    const p = shrinkPts(baseQuad, 0.03, 4);
    const g = cx.createLinearGradient(0, topQuad[3].y, 0, p[3].y + 2);
    g.addColorStop(0, rgb(frontTop));
    g.addColorStop(0.5, rgb(mixRgb(frontTop, frontBot, 0.55)));
    g.addColorStop(1, rgb(frontBot));
    drawQuad(cx, [p[3], p[2], topQuad[2], topQuad[3]], rgb(frontBot));
    drawQuad(cx, [p[3], p[2], topQuad[2], topQuad[3]], g);
  }

  // --- Top face ---
  traceRoundedQuad(cx, topQuad, 0.17);
  if (hot > 0.03) {
    cx.save();
    cx.shadowColor = rgb([255, 60, 32], 0.35 + 0.5 * hot);
    cx.shadowBlur = 6 + 18 * hot;
    cx.shadowOffsetY = 1;
    cx.fillStyle = rgb(frontTop);
    cx.fill();
    cx.restore();
  }

  traceRoundedQuad(cx, topQuad, 0.17);
  {
    const g = cx.createLinearGradient(0, topMinY, 0, topMaxY);
    if (isTarget) {
      g.addColorStop(0, "#FF7A5E");
      g.addColorStop(0.42, "#E32612");
      g.addColorStop(0.8, "#8E1208");
      g.addColorStop(1, "#650A04");
    } else {
      const topCol = mixRgb([92, 88, 100], [255, 110, 80], hot * 0.86);
      const midCol = mixRgb([56, 53, 62], [214, 52, 30], hot * 0.86);
      const botCol = mixRgb([32, 30, 36], [122, 26, 14], hot * 0.86);
      g.addColorStop(0, rgb(topCol));
      g.addColorStop(0.4, rgb(midCol));
      g.addColorStop(1, rgb(botCol));
    }
    cx.fillStyle = g;
    cx.fill();

    // Glossy top lighting, clipped to the rounded key face
    cx.save();
    cx.clip();
    const gloss = cx.createLinearGradient(0, topMinY, 0, topMaxY);
    gloss.addColorStop(0, "rgba(255, 255, 255, 0.3)");
    gloss.addColorStop(0.42, "rgba(255, 255, 255, 0.05)");
    gloss.addColorStop(0.58, "rgba(255, 255, 255, 0)");
    gloss.addColorStop(1, "rgba(0, 0, 0, 0.2)");
    cx.fillStyle = gloss;
    cx.fillRect(topC.x - k.width, topMinY - 2, k.width * 2, topMaxY - topMinY + 6);
    cx.restore();

    // Rim highlight
    cx.strokeStyle = isTarget
      ? "rgba(255, 214, 196, 0.9)"
      : hot > 0.1
      ? rgb([255, 200, 180], 0.3 + 0.45 * hot)
      : "rgba(255, 255, 255, 0.18)";
    cx.lineWidth = isTarget ? 1.8 : 1.1;
    cx.stroke();
  }

  // --- Legend (letters and numbers only; the spacebar stays clean) ---
  if (k.def.kind === "space") {
    // When the unit is cleared the spacebar invites the player to the next level
    if (engine.phase === "cleared") {
      cx.save();
      cx.font = `800 ${Math.max(12 * uiScale, Math.min(18 * uiScale, k.height * 0.34))}px "Segoe UI", "Arial Black", sans-serif`;
      cx.textAlign = "center";
      cx.textBaseline = "middle";
      cx.fillStyle = "#FFFFFF";
      cx.fillText("NEXT", topC.x, topC.y - 2);
      const barW = k.width * 0.32;
      const barY = topC.y + k.height * 0.3;
      const bg = cx.createLinearGradient(topC.x - barW * 0.5, 0, topC.x + barW * 0.5, 0);
      bg.addColorStop(0, "#FF9A62");
      bg.addColorStop(1, "#FF5A2A");
      cx.fillStyle = bg;
      cx.beginPath();
      cx.roundRect(topC.x - barW * 0.5, barY, barW, 3, 1.5);
      cx.fill();
      cx.restore();
    }
  } else {
    const baseFs = Math.max(10 * uiScale, Math.min(21 * uiScale, k.height * 0.29));
    const fs = Math.round(baseFs * (isTarget ? 1.14 : hot > 0.3 ? 1.06 : 1));
    cx.save();
    cx.font = `800 ${fs}px "Segoe UI", "Arial Black", sans-serif`;
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.fillStyle = isTarget ? "#FFFFFF" : hot > 0.3 ? "#FFF4EA" : rgb([246, 240, 233], 0.82);
    cx.fillText(k.def.label, topC.x, topC.y + 0.5);
    cx.restore();
  }

  // ---- Popped letter glyph: the pressed key throws its character upward ----
  if (st.pop > 0 && st.popLabel) {
    const prog = 1 - st.pop;
    const glyphSize = k.height * (0.8 + 0.24 * Math.sin(prog * Math.PI));
    const gy = topC.y - prog * k.height * 0.9 - k.height * 0.15;
    cx.save();
    cx.globalAlpha = clamp(st.pop * 1.2, 0, 1);
    drawStarburst(cx, topC.x, topC.y - k.height * 0.1, k.height * 0.95, k.height * 0.44, 9);
    cx.font = `900 ${Math.round(glyphSize)}px "Segoe UI", "Arial Black", sans-serif`;
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.lineJoin = "round";
    cx.strokeStyle = "#1B1412";
    cx.lineWidth = Math.max(4, glyphSize * 0.14);
    cx.strokeText(st.popLabel, topC.x, gy);
    cx.strokeStyle = "rgba(255, 120, 48, 0.95)";
    cx.lineWidth = Math.max(1.4, glyphSize * 0.035);
    cx.strokeText(st.popLabel, topC.x, gy);
    cx.fillStyle = "#FFFFFF";
    cx.fillText(st.popLabel, topC.x, gy);
    cx.restore();
  }

  // Press / ripple rings
  if (st.ripple > 0.001) {
    const p = st.ripple;
    const alpha = (1 - p) * 0.8;
    cx.save();
    cx.strokeStyle = rgb([255, 86, 56], alpha);
    cx.lineWidth = 0.8 + 2.2 * (1 - p);
    cx.beginPath();
    cx.ellipse(topC.x, topC.y, k.width * (0.4 + 0.45 * p), k.height * (0.4 + 0.5 * p), 0, 0, TAU);
    cx.stroke();
    cx.restore();
  }
}

// ---------------------------------------------------------------------------
// Particles & effects
// ---------------------------------------------------------------------------

function drawShard(
  cx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: Shard,
  fever: number,
  uiScale: number
): void {
  const p = s.life / s.maxLife;
  const alpha = s.settled
    ? Math.max(0, 1 - Math.max(0, p - 0.5) * 2)
    : Math.max(0, 1 - Math.max(0, p - 0.72) * 3.5);
  if (alpha <= 0.01) return;

  const gold = fever > 0.35;
  const tile = debrisTile(s.variant, gold);
  const unitScale = (s.size * 1.7 * uiScale) / tile.h;

  if (s.settled) {
    // Resting chunk: small contact shadow on the floor
    cx.save();
    cx.globalAlpha = alpha * 0.3;
    cx.fillStyle = "#1E1208";
    cx.beginPath();
    cx.ellipse(x, y + s.size * uiScale * 0.86, s.size * uiScale * 1.55, s.size * uiScale * 0.5, 0, 0, TAU);
    cx.fill();
    cx.restore();
  }

  drawDebris(cx, tile, x, y, unitScale, s.angle, alpha);
}

function drawParticles(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: HotKeysEngine,
  fever: number
): void {
  const centerX = width * 0.5;
  const uiScale = computeUiScale(width, height);

  for (const s of engine.shards) {
    drawShard(cx, centerX + s.xNorm * width, s.yNorm * height, s, fever, uiScale);
  }

  // Cartoon dust puffs
  for (const puff of engine.puffs) {
    const p = puff.life / puff.maxLife;
    const alpha = Math.max(0, 1 - p * p);
    const scale = 0.62 + p * 0.68;
    const px = centerX + puff.xNorm * width;
    const py = puff.yNorm * height;
    const r = puff.radius * scale * uiScale;
    cx.save();
    cx.globalAlpha = alpha;
    for (const c of puff.circles) {
      cx.beginPath();
      cx.arc(px + c.dx * r, py + c.dy * r, c.r * r + 2.4 * uiScale, 0, TAU);
      cx.fillStyle = "#2A1E18";
      cx.fill();
    }
    for (const c of puff.circles) {
      cx.beginPath();
      cx.arc(px + c.dx * r, py + c.dy * r, c.r * r, 0, TAU);
      cx.fillStyle = "#FBF4EA";
      cx.fill();
    }
    for (const c of puff.circles) {
      cx.beginPath();
      cx.arc(px + c.dx * r - c.r * r * 0.2, py + c.dy * r - c.r * r * 0.25, c.r * r * 0.45, 0, TAU);
      cx.fillStyle = "rgba(255, 255, 255, 0.5)";
      cx.fill();
    }
    cx.restore();
  }

  // Sparks
  for (const sp of engine.sparks) {
    const p = sp.life / sp.maxLife;
    const alpha = Math.max(0, 1 - p);
    const sx = centerX + sp.xNorm * width;
    const sy = sp.yNorm * height;
    const mag = Math.hypot(sp.vx, sp.vy) || 1;
    const ux = sp.vx / mag;
    const uy = sp.vy / mag;
    const len = sp.length * uiScale * (1 - p * 0.4);
    cx.save();
    cx.lineCap = "round";
    cx.strokeStyle = rgb([255, 118, 48], alpha * 0.85);
    cx.lineWidth = 3.4 * uiScale;
    cx.beginPath();
    cx.moveTo(sx - ux * len, sy - uy * len);
    cx.lineTo(sx + ux * len * 0.35, sy + uy * len * 0.35);
    cx.stroke();
    cx.strokeStyle = rgb([255, 248, 232], alpha);
    cx.lineWidth = 1.4 * uiScale;
    cx.beginPath();
    cx.moveTo(sx - ux * len * 0.65, sy - uy * len * 0.65);
    cx.lineTo(sx + ux * len * 0.35, sy + uy * len * 0.35);
    cx.stroke();
    cx.restore();
  }

  // Confetti with flutter
  for (const cf of engine.confetti) {
    const p = cf.life / cf.maxLife;
    const alpha = Math.max(0, 1 - p * p);
    cx.save();
    cx.translate(centerX + cf.xNorm * width, cf.yNorm * height);
    cx.rotate(cf.angle);
    cx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(cf.angle * 1.3 + cf.life * 6)));
    cx.globalAlpha = alpha;
    cx.fillStyle = cf.color;
    const cw = cf.w * uiScale;
    const ch = cf.h * uiScale;
    cx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
    cx.fillStyle = "rgba(255, 255, 255, 0.35)";
    cx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch * 0.32);
    cx.restore();
  }
}

function drawFlyingKeycap(cx: CanvasRenderingContext2D, x: number, y: number, fk: FlyingKeycap, uiScale: number): void {
  const p = fk.life / fk.maxLife;
  const alpha = Math.max(0, 1 - Math.pow(p, 2.2));
  const size = fk.size * uiScale;
  const hs = size * 0.5;
  cx.save();
  cx.translate(x, y);
  cx.rotate(fk.angle);
  cx.globalAlpha = alpha;

  // Skirt
  cx.fillStyle = "#5E1409";
  cx.beginPath();
  cx.roundRect(-hs - 2.5, -hs + 4.5, size + 5, size + 5, size * 0.2);
  cx.fill();

  // Glowing top cap
  cx.shadowColor = "rgba(255, 92, 36, 0.6)";
  cx.shadowBlur = 14;
  const kg = cx.createLinearGradient(0, -hs, 0, hs);
  kg.addColorStop(0, "#FF7E42");
  kg.addColorStop(0.45, "#F25120");
  kg.addColorStop(1, "#A6260A");
  cx.fillStyle = kg;
  cx.beginPath();
  cx.roundRect(-hs, -hs, size, size, size * 0.18);
  cx.fill();
  cx.shadowColor = "rgba(0,0,0,0)";
  cx.shadowBlur = 0;

  // Gloss
  cx.save();
  cx.beginPath();
  cx.roundRect(-hs, -hs, size, size, size * 0.18);
  cx.clip();
  const gl = cx.createLinearGradient(0, -hs, 0, hs);
  gl.addColorStop(0, "rgba(255, 255, 255, 0.35)");
  gl.addColorStop(0.45, "rgba(255, 255, 255, 0.02)");
  gl.addColorStop(1, "rgba(0, 0, 0, 0.16)");
  cx.fillStyle = gl;
  cx.fillRect(-hs, -hs, size, size);
  cx.restore();

  cx.strokeStyle = "rgba(255, 206, 166, 0.82)";
  cx.lineWidth = 1.6;
  cx.beginPath();
  cx.roundRect(-hs, -hs, size, size, size * 0.18);
  cx.stroke();

  cx.fillStyle = "#FFFFFF";
  cx.font = `800 ${Math.round(size * 0.46)}px "Segoe UI", "Arial Black", sans-serif`;
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.fillText(fk.label, 0, size * 0.02);
  cx.restore();
}

const CALLOUT_STYLES: Record<
  CalloutText,
  { scale: number; outer: string; inner: string; innerW: number; stops: [string, string, string] }
> = {
  CRACK: { scale: 0.88, outer: "#22120C", inner: "#FF4A1A", innerW: 2.2, stops: ["#FFFBF3", "#FFF9EF", "#FFF9EF"] },
  BOOM: { scale: 0.86, outer: "#22120C", inner: "#FF4A1A", innerW: 2.2, stops: ["#FFFBF3", "#FFF9EF", "#FFF9EF"] },
  FEVER: { scale: 1.22, outer: "#2A0E08", inner: "rgba(255,236,200,0.9)", innerW: 2, stops: ["#FFEDC2", "#FFA23E", "#FF4816"] },
  "ON FIRE": { scale: 1.24, outer: "#2A0E08", inner: "rgba(255,236,200,0.9)", innerW: 2, stops: ["#FFEDC2", "#FFA23E", "#FF4816"] },
  PERFECT: { scale: 1.06, outer: "#2A1608", inner: "#FF5A1E", innerW: 2.2, stops: ["#FFF4E0", "#FFB05E", "#FF5A20"] },
  FLAWLESS: { scale: 1.16, outer: "#3A0E20", inner: "rgba(255,255,255,0.85)", innerW: 1.8, stops: ["#FFE1EA", "#FF7EB0", "#F0307A"] },
  CLEAR: { scale: 1.0, outer: "#26160C", inner: "#FF6A2A", innerW: 2, stops: ["#FFFFFF", "#FFE3C4", "#FFD0A4"] },
};

function drawCallout(
  cx: CanvasRenderingContext2D,
  x: number,
  y: number,
  co: ComicCallout,
  width: number
): void {
  const p = co.life / co.maxLife;
  const alpha = Math.max(0, 1 - Math.pow(p, 2.2));
  const popScale = p < 0.18 ? 0.58 + (p / 0.18) * 0.6 : 1.18 - (p - 0.18) * 0.2;
  const style = CALLOUT_STYLES[co.text] ?? CALLOUT_STYLES.CLEAR;
  const size = width * 0.038 * style.scale;
  cx.save();
  cx.translate(x, y - p * 22);
  cx.rotate(co.tilt);
  cx.scale(popScale, popScale);
  cx.globalAlpha = alpha;
  cx.font = `900 ${Math.round(size)}px "Segoe UI", "Arial Black", sans-serif`;
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.lineJoin = "round";
  cx.lineCap = "round";

  cx.strokeStyle = style.outer;
  cx.lineWidth = 8.5;
  cx.strokeText(co.text, 0, 0);
  cx.strokeStyle = style.inner;
  cx.lineWidth = style.innerW;
  cx.strokeText(co.text, 0, 0);

  const g = cx.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
  g.addColorStop(0, style.stops[0]);
  g.addColorStop(0.55, style.stops[1]);
  g.addColorStop(1, style.stops[2]);
  cx.fillStyle = g;
  cx.fillText(co.text, 0, 0);
  cx.restore();
}

function drawBursts(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: HotKeysEngine
): void {
  const centerX = width * 0.5;
  for (const b of engine.bursts) {
    const p = b.life / b.maxLife;
    const x = centerX + b.xNorm * width;
    const y = b.yNorm * height;
    const grow = 1 - Math.pow(1 - Math.min(1, p * 2.4), 3);
    const R = b.radius * width * (0.5 + 0.62 * grow) * (1 - 0.22 * p);
    const alpha = Math.pow(1 - p, 1.25);
    if (alpha <= 0.01) continue;
    cx.save();
    cx.globalAlpha = alpha;
    if (b.heat > 0.8) {
      // Red-orange laser rays shooting out of the main hit
      const rays = 18;
      cx.lineCap = "round";
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * TAU + hash(i * 3.3 + b.xNorm * 10) * 0.2;
        const r0 = R * (0.62 + 0.2 * hash(i * 1.7));
        const r1 = R * (1.2 + 0.85 * hash(i * 2.9 + 1.2)) * (0.75 + p * 0.45);
        cx.strokeStyle = rgb([255, 74, 32], 0.55);
        cx.lineWidth = Math.max(1.2, R * 0.017);
        cx.beginPath();
        cx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
        cx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
        cx.stroke();
      }
    }
    drawStarburst(cx, x, y, R, R * 0.46, b.spikes);
    cx.restore();
  }
}

function drawFlyingGlyphs(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: HotKeysEngine
): void {
  const centerX = width * 0.5;
  const uiScale = computeUiScale(width, height);
  for (const g of engine.flyingGlyphs) {
    const p = g.life / g.maxLife;
    const e = 1 - Math.pow(1 - p, 2.2);
    const size = g.size * uiScale * (0.85 + 0.45 * Math.sin(e * Math.PI));
    cx.save();
    cx.font = `900 ${Math.round(size)}px "Segoe UI", "Arial Black", sans-serif`;
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.lineJoin = "round";

    // Motion trail ghosts
    for (let gh = 2; gh >= 1; gh--) {
      const e2 = Math.max(0, e - gh * 0.07);
      const gx = centerX + lerp(g.fromXNorm, g.toXNorm, e2) * width;
      const gy = lerp(g.fromYNorm, g.toYNorm, e2) * height + Math.sin(e2 * Math.PI) * -height * 0.09;
      cx.globalAlpha = (1 - p) * (gh === 2 ? 0.16 : 0.3);
      cx.fillStyle = "#FFFFFF";
      cx.fillText(g.label, gx, gy);
    }

    const x = centerX + lerp(g.fromXNorm, g.toXNorm, e) * width;
    const y = lerp(g.fromYNorm, g.toYNorm, e) * height + Math.sin(e * Math.PI) * -height * 0.09;
    cx.globalAlpha = p > 0.75 ? Math.max(0, (1 - p) / 0.25) : 1;
    cx.strokeStyle = "#1B1412";
    cx.lineWidth = Math.max(5, size * 0.17);
    cx.strokeText(g.label, x, y);
    cx.strokeStyle = "rgba(255, 110, 50, 0.95)";
    cx.lineWidth = Math.max(1.8, size * 0.04);
    cx.strokeText(g.label, x, y);
    cx.fillStyle = "#FFFFFF";
    cx.fillText(g.label, x, y);
    cx.restore();
  }
}

function drawFlyingKeycaps(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: HotKeysEngine
): void {
  const centerX = width * 0.5;
  const uiScale = computeUiScale(width, height);
  for (const fk of engine.flyingKeycaps) {
    drawFlyingKeycap(cx, centerX + fk.xNorm * width, fk.yNorm * height, fk, uiScale);
  }
}

function drawFloatingScores(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: HotKeysEngine
): void {
  const centerX = width * 0.5;
  const uiScale = computeUiScale(width, height);
  for (const fs of engine.floatingScores) {
    drawFloatingScore(cx, centerX, width, height, fs, uiScale);
  }
}

function drawFloatingScore(
  cx: CanvasRenderingContext2D,
  centerX: number,
  width: number,
  height: number,
  fs: FloatingScore,
  uiScale: number
): void {
  const p = fs.life / fs.maxLife;
  const alpha = Math.max(0, 1 - p * p);
  const pop = p < 0.22 ? 0.8 + 0.2 * (p / 0.22) : 1.04 - (p - 0.22) * 0.04;
  const x = centerX + fs.xNorm * width;
  const y = fs.yNorm * height;
  const isCombo = fs.kind === "combo";
  const size = Math.round(Math.min((isCombo ? 46 : 34) * uiScale, width * (isCombo ? 0.042 : 0.031)));
  cx.save();
  cx.translate(x, y);
  cx.rotate(fs.tilt);
  cx.scale(pop, pop);
  cx.globalAlpha = alpha;
  cx.font = `900 ${size}px "Segoe UI", "Arial Black", sans-serif`;
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.lineJoin = "round";
  cx.strokeStyle = "#22100B";
  cx.lineWidth = isCombo ? size * 0.2 : 6 * uiScale;
  cx.strokeText(fs.text, 0, 0);
  const g = cx.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
  g.addColorStop(0, isCombo ? "#FFE9B4" : "#FFE1A8");
  g.addColorStop(0.55, isCombo ? "#FF8E3C" : "#FF8A3C");
  g.addColorStop(1, "#FF4C1A");
  cx.fillStyle = g;
  cx.fillText(fs.text, 0, 0);
  if (isCombo) {
    cx.strokeStyle = "#FF3D14";
    cx.lineWidth = Math.max(1.6, size * 0.03);
    cx.strokeText(fs.text, 0, 0);
  }
  cx.restore();
}

function drawVignette(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fever: number,
  dark: boolean
): void {
  const g = cx.createRadialGradient(
    width * 0.5,
    height * 0.44,
    Math.min(width, height) * 0.26,
    width * 0.5,
    height * 0.5,
    Math.hypot(width, height) * 0.62
  );
  const col: Rgb = dark ? [4, 4, 8] : [28, 17, 9];
  const midA = (dark ? 0.34 : 0.1) * (1 - 0.78 * fever) + 0.03 * fever;
  const edgeA = (dark ? 0.58 : 0.17) * (1 - 0.72 * fever) + 0.06 * fever;
  g.addColorStop(0, rgb(col, 0));
  g.addColorStop(0.72, rgb(col, midA));
  g.addColorStop(1, rgb(col, edgeA));
  cx.fillStyle = g;
  cx.fillRect(0, 0, width, height);
}

// ---------------------------------------------------------------------------
// Static backdrop plates (baked once into PNGs, drawn as a single image)
// ---------------------------------------------------------------------------

export function renderBackdrop(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dark: boolean,
  fever: number
): void {
  const horizonY = height * 0.56;
  drawBackdrop(cx, width, height, horizonY, fever, 0, dark, false);
  drawStageLight(cx, width, height, horizonY, fever);
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export function renderHotKeysScene(
  cx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: HotKeysEngine,
  opts: RenderOptions
): void {
  const centerX = width * 0.5;
  const horizonY = height * 0.56;
  const fever = engine.feverBlend;
  const t = engine.pulseClock;
  const dark = opts.dark;
  const reduced = opts.reduced;
  const uiScale = computeUiScale(width, height);

  // The whole studio backdrop — sky, floor, halo, light shafts, grain — is one
  // baked image per stage; the fever look crossfades over it. Nothing here
  // allocates gradients or replays hundreds of paths on every frame.
  const baseBackdrop = dark ? backdropDark : backdropLight;
  cx.drawImage(baseBackdrop, 0, 0, width, height);
  if (fever > 0.002) {
    cx.save();
    cx.globalAlpha = Math.min(1, fever);
    cx.drawImage(backdropFever, 0, 0, width, height);
    cx.restore();
  }
  if (fever > 0.35) drawEmbers(cx, width, height, centerX, fever, t, reduced);

  // Camera zoom punch + shake wrapping the scene content
  cx.save();
  if (engine.punch > 0.001) {
    const z = 1 + 0.032 * engine.punch * engine.punch;
    cx.translate(centerX, horizonY);
    cx.scale(z, z);
    cx.translate(-centerX, -horizonY);
  }
  if (engine.screenShake > 0.001) {
    const mag = engine.screenShake * 9 * uiScale;
    cx.translate((hash(t * 91.7 + 1.3) - 0.5) * 2 * mag, (hash(t * 57.3 + 3.7) - 0.5) * 2 * mag);
  }

  // Shockwave rings (under the word, on the floor)
  for (const ring of engine.rings) {
    const p = ring.life / ring.maxLife;
    const alpha = Math.max(0, 1 - p);
    cx.save();
    cx.lineWidth = ring.lineWidth * (1 - p * 0.5) * 2.3 * uiScale;
    cx.strokeStyle = rgb([255, 90, 36], alpha * 0.22);
    cx.beginPath();
    cx.ellipse(centerX + ring.xNorm * width, ring.yNorm * height, ring.rx * width, ring.ry * width, 0, 0, TAU);
    cx.stroke();
    cx.lineWidth = ring.lineWidth * (1 - p * 0.5) * 0.7 * uiScale;
    cx.strokeStyle = rgb([255, 240, 214], alpha * 0.88);
    cx.beginPath();
    cx.ellipse(centerX + ring.xNorm * width, ring.yNorm * height, ring.rx * width, ring.ry * width, 0, 0, TAU);
    cx.stroke();
    cx.restore();
  }

  // Settled shards on the floor
  for (const s of engine.shards) {
    if (s.settled) drawShard(cx, centerX + s.xNorm * width, s.yNorm * height, s, fever, uiScale);
  }

  // The hero word
  if (engine.phase === "playing" && engine.slots.length > 0) {
    drawWordStage(cx, width, height, horizonY, engine, opts, fever);
  }

  // Comic starbursts (behind particles and the keyboard)
  drawBursts(cx, width, height, engine);

  // Flying particles
  drawParticles(cx, width, height, engine, fever);

  // Hero keyboard prop
  drawKeyboard(cx, width, height, engine, fever, dark);

  // The pressed key's letter flying from the keyboard to the word
  drawFlyingGlyphs(cx, width, height, engine);

  // Flying keycaps, callouts, floating scores
  drawFlyingKeycaps(cx, width, height, engine);

  for (const co of engine.callouts) {
    drawCallout(cx, centerX + co.xNorm * width, co.yNorm * height, co, width);
  }

  drawFloatingScores(cx, width, height, engine);

  cx.restore();

  drawVignette(cx, width, height, fever, dark);

  // Warm flash when the stage catches fire
  if (engine.feverFlash > 0.01) {
    const ff = engine.feverFlash;
    const fg = cx.createLinearGradient(0, 0, 0, height);
    fg.addColorStop(0, rgb([255, 224, 192], 0.5 * ff));
    fg.addColorStop(0.55, rgb([255, 186, 146], 0.6 * ff));
    fg.addColorStop(1, rgb([255, 120, 76], 0.5 * ff));
    cx.fillStyle = fg;
    cx.fillRect(0, 0, width, height);
  }

  // Subtle red edge pulse on mistype
  if (engine.wrongFlash > 0.01) {
    const wf = engine.wrongFlash;
    const g = cx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      Math.min(width, height) * 0.24,
      width * 0.5,
      height * 0.5,
      Math.hypot(width, height) * 0.62
    );
    g.addColorStop(0, "rgba(225, 35, 15, 0)");
    g.addColorStop(1, `rgba(225, 35, 15, ${(0.5 * wf).toFixed(3)})`);
    cx.fillStyle = g;
    cx.fillRect(0, 0, width, height);
  }
}

