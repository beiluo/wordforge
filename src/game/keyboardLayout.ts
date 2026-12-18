export interface KeyDef {
  id: string;
  label: string;
  char?: string;
  row: number;
  xStart: number; // relative units in row (0..11)
  width: number;  // relative units
  kind: "char" | "space" | "shift" | "backspace";
}

export interface ProjectedPoint {
  x: number;
  y: number;
}

export interface ProjectedKey {
  def: KeyDef;
  tl: ProjectedPoint;
  tr: ProjectedPoint;
  br: ProjectedPoint;
  bl: ProjectedPoint;
  cx: number;
  cy: number;
  width: number;
  height: number;
}

export interface ProjectedKeyboard {
  tray: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  keys: ProjectedKey[];
}

export const KEY_DEFS: KeyDef[] = [
  // Row 0 (11 units)
  { id: "q", label: "Q", char: "q", row: 0, xStart: 0.0, width: 0.94, kind: "char" },
  { id: "w", label: "W", char: "w", row: 0, xStart: 1.0, width: 0.94, kind: "char" },
  { id: "e", label: "E", char: "e", row: 0, xStart: 2.0, width: 0.94, kind: "char" },
  { id: "r", label: "R", char: "r", row: 0, xStart: 3.0, width: 0.94, kind: "char" },
  { id: "t", label: "T", char: "t", row: 0, xStart: 4.0, width: 0.94, kind: "char" },
  { id: "y", label: "Y", char: "y", row: 0, xStart: 5.0, width: 0.94, kind: "char" },
  { id: "u", label: "U", char: "u", row: 0, xStart: 6.0, width: 0.94, kind: "char" },
  { id: "i", label: "I", char: "i", row: 0, xStart: 7.0, width: 0.94, kind: "char" },
  { id: "o", label: "O", char: "o", row: 0, xStart: 8.0, width: 0.94, kind: "char" },
  { id: "p", label: "P", char: "p", row: 0, xStart: 9.0, width: 0.94, kind: "char" },
  { id: "-", label: "-", char: "-", row: 0, xStart: 10.0, width: 0.94, kind: "char" },

  // Row 1 (staggered 0.38u)
  { id: "a", label: "A", char: "a", row: 1, xStart: 0.38, width: 0.94, kind: "char" },
  { id: "s", label: "S", char: "s", row: 1, xStart: 1.38, width: 0.94, kind: "char" },
  { id: "d", label: "D", char: "d", row: 1, xStart: 2.38, width: 0.94, kind: "char" },
  { id: "f", label: "F", char: "f", row: 1, xStart: 3.38, width: 0.94, kind: "char" },
  { id: "g", label: "G", char: "g", row: 1, xStart: 4.38, width: 0.94, kind: "char" },
  { id: "h", label: "H", char: "h", row: 1, xStart: 5.38, width: 0.94, kind: "char" },
  { id: "j", label: "J", char: "j", row: 1, xStart: 6.38, width: 0.94, kind: "char" },
  { id: "k", label: "K", char: "k", row: 1, xStart: 7.38, width: 0.94, kind: "char" },
  { id: "l", label: "L", char: "l", row: 1, xStart: 8.38, width: 0.94, kind: "char" },
  { id: "'", label: "'", char: "'", row: 1, xStart: 9.38, width: 1.56, kind: "char" },

  // Row 2
  { id: "shift", label: "↑", row: 2, xStart: 0.0, width: 1.15, kind: "shift" },
  { id: "z", label: "Z", char: "z", row: 2, xStart: 1.21, width: 0.92, kind: "char" },
  { id: "x", label: "X", char: "x", row: 2, xStart: 2.19, width: 0.92, kind: "char" },
  { id: "c", label: "C", char: "c", row: 2, xStart: 3.17, width: 0.92, kind: "char" },
  { id: "v", label: "V", char: "v", row: 2, xStart: 4.15, width: 0.92, kind: "char" },
  { id: "b", label: "B", char: "b", row: 2, xStart: 5.13, width: 0.92, kind: "char" },
  { id: "n", label: "N", char: "n", row: 2, xStart: 6.11, width: 0.92, kind: "char" },
  { id: "m", label: "M", char: "m", row: 2, xStart: 7.09, width: 0.92, kind: "char" },
  { id: ",", label: ",", char: ",", row: 2, xStart: 8.07, width: 0.85, kind: "char" },
  { id: ".", label: ".", char: ".", row: 2, xStart: 8.98, width: 0.85, kind: "char" },
  { id: "backspace", label: "←", row: 2, xStart: 9.89, width: 1.05, kind: "backspace" },

  // Row 3 (Spacebar)
  { id: " ", label: "SPACE", char: " ", row: 3, xStart: 2.35, width: 6.24, kind: "space" },
];

const ROW_UNITS = 10.94;

// Perspective depth fractions for rows 0..3 (4 rows)
const ROW_V_BANDS: [number, number][] = [
  [0.03, 0.235],
  [0.255, 0.475],
  [0.495, 0.735],
  [0.758, 0.965],
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function projectKeyboard(width: number, height: number): ProjectedKeyboard {
  const topY = height * 0.602;
  const botY = height * 0.918;
  // Proportional to the window (no fixed caps) so the keyboard grows with
  // the rest of the studio when the window gets bigger.
  const topHalfW = width * 0.367;
  const botHalfW = width * 0.459;
  const centerX = width * 0.5;

  const projectPoint = (u: number, v: number): ProjectedPoint => {
    // Nonlinear v for realistic camera foreshortening
    const pv = v <= 0 ? v : Math.pow(v, 1.09);
    const y = lerp(topY, botY, pv);
    const halfW = lerp(topHalfW, botHalfW, pv);
    const x = centerX + (u - 0.5) * 2 * halfW;
    return { x, y };
  };

  const tray: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint] = [
    projectPoint(-0.02, -0.02),
    projectPoint(1.02, -0.02),
    projectPoint(1.025, 1.025),
    projectPoint(-0.025, 1.025),
  ];

  const keys: ProjectedKey[] = KEY_DEFS.map((def) => {
    const [v0, v1] = ROW_V_BANDS[def.row];
    const u0 = def.xStart / ROW_UNITS;
    const u1 = (def.xStart + def.width) / ROW_UNITS;
    const tl = projectPoint(u0, v0);
    const tr = projectPoint(u1, v0);
    const br = projectPoint(u1, v1);
    const bl = projectPoint(u0, v1);
    const cx = (tl.x + tr.x + br.x + bl.x) * 0.25;
    const cy = (tl.y + tr.y + br.y + bl.y) * 0.25;
    return {
      def,
      tl,
      tr,
      br,
      bl,
      cx,
      cy,
      width: Math.max(tr.x - tl.x, br.x - bl.x),
      height: Math.max(bl.y - tl.y, br.y - tr.y),
    };
  });

  return { tray, keys };
}

function pointInQuad(
  px: number,
  py: number,
  tl: ProjectedPoint,
  tr: ProjectedPoint,
  br: ProjectedPoint,
  bl: ProjectedPoint
): boolean {
  const poly = [tl, tr, br, bl];
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function hitTestKeyboard(x: number, y: number, kb: ProjectedKeyboard): KeyDef | null {
  for (const k of kb.keys) {
    if (pointInQuad(x, y, k.tl, k.tr, k.br, k.bl)) {
      return k.def;
    }
  }
  return null;
}

export function normalizeCharToKeyId(ch: string): string {
  if (!ch) return "";
  const lower = ch.toLowerCase();
  if (lower === " ") return " ";
  if (/^[a-z\-',.]$/.test(lower)) return lower;
  return lower;
}

export function formatKeyLabel(ch: string): string {
  if (ch === " ") return "SPACE";
  if (!ch) return "";
  return ch.toUpperCase();
}
