import { sfx } from "../audio/sfx";
import type { BilingualMode, CaseMode, GamePhase, UnitPack, WordEntry } from "../types";
import { KEY_DEFS, formatKeyLabel, normalizeCharToKeyId } from "./keyboardLayout";

export interface LetterSlot {
  char: string;
  state: "pending" | "flash" | "shattered" | "skipped";
  flashTimer: number;
  typedAge: number;
  missTimer: number;
  enterProgress: number;
  centerXNorm: number; // normalized offset around 0 for particle spawn
}

export interface Shard {
  xNorm: number; // relative to canvas center, normalized by width
  yNorm: number; // relative to canvas height
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  size: number;
  aspect: number;
  points: { x: number; y: number }[];
  hotEdgeIndex: number;
  variant: number;
  life: number;
  maxLife: number;
  settled: boolean;
}

export interface DustPuff {
  xNorm: number;
  yNorm: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  circles: { dx: number; dy: number; r: number }[];
}

export interface FloorRing {
  xNorm: number;
  yNorm: number;
  rx: number;
  ry: number;
  maxRx: number;
  life: number;
  maxLife: number;
  lineWidth: number;
}

export interface Spark {
  xNorm: number;
  yNorm: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
}

export interface ConfettiPiece {
  xNorm: number;
  yNorm: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  w: number;
  h: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FlyingKeycap {
  xNorm: number;
  yNorm: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  label: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface Burst {
  xNorm: number;
  yNorm: number;
  radius: number;
  spikes: number;
  life: number;
  maxLife: number;
  heat: number;
}

export interface FlyingGlyph {
  fromXNorm: number;
  fromYNorm: number;
  toXNorm: number;
  toYNorm: number;
  label: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface FloatingScore {
  text: string;
  kind: "score" | "combo";
  tilt: number;
  xNorm: number;
  yNorm: number;
  vy: number;
  life: number;
  maxLife: number;
}

export type CalloutText = "CRACK" | "BOOM" | "FEVER" | "PERFECT" | "FLAWLESS" | "CLEAR" | "ON FIRE";

export interface ComicCallout {
  text: CalloutText;
  xNorm: number;
  yNorm: number;
  tilt: number;
  scale: number;
  life: number;
  maxLife: number;
}

export interface KeyVisualState {
  press: number;  // 0..1
  heat: number;   // 0..1
  ripple: number; // 0..1 (progress of expanding keycap ring)
  pop: number;    // 0..1 progress of the popped-up letter glyph
  popLabel: string;
}

export interface HudSnapshot {
  unitId: string;
  unitCode: string;
  unitName: string;
  unitSubtitle: string;
  wordIndex: number;
  totalWords: number;
  score: number;
  combo: number;
  maxCombo: number;
  isFever: boolean;
  feverBlend: number;
  phase: GamePhase;
  currentWord: WordEntry | null;
  upcomingWords: WordEntry[];
  wordMistyped: boolean;
  recentClearedWord: WordEntry | null;
  recentClearedTimer: number;
  charIndex: number;
  wpm: number;
  accuracy: number;
  stars: number;
  weakKeys: string[];
  missedWords: WordEntry[];
}

export interface UnitClearSummary {
  unit: UnitPack;
  score: number;
  wpm: number;
  accuracy: number;
  stars: number;
  weakKeys: string[];
  missedWords: WordEntry[];
}

function isSimpleAutoSkipChar(ch: string): boolean {
  return ch === "'" || ch === "-" || ch === "." || ch === "," || ch === "!" || ch === "?";
}

export class HotKeysEngine {
  unit: UnitPack;
  words: WordEntry[] = [];
  wordIndex = 0;
  charIndex = 0;
  slots: LetterSlot[] = [];
  revealedHintIndices = new Set<number>();

  score = 0;
  combo = 0;
  maxCombo = 0;
  feverBlend = 0;
  wasFever = false;

  phase: GamePhase = "playing";
  sessionStartMs: number | null = null;
  sessionEndMs: number | null = null;
  correctChars = 0;
  mistakes = 0;
  wordMistyped = false;
  weakKeyCounts: Record<string, number> = {};
  missedWordSet = new Set<number>();
  missedWords: WordEntry[] = [];

  recentClearedWord: WordEntry | null = null;
  recentClearedTimer = 0;

  lastPressedLabel = "";
  screenShake = 0;
  wrongFlash = 0;
  feverFlash = 0;
  punch = 0;
  pulseClock = 0;

  bursts: Burst[] = [];
  flyingGlyphs: FlyingGlyph[] = [];
  keyStates: Record<string, KeyVisualState> = {};
  shards: Shard[] = [];
  puffs: DustPuff[] = [];
  rings: FloorRing[] = [];
  sparks: Spark[] = [];
  confetti: ConfettiPiece[] = [];
  flyingKeycaps: FlyingKeycap[] = [];
  floatingScores: FloatingScore[] = [];
  callouts: ComicCallout[] = [];

  private shuffle = false;
  private simplePunctuation = true;
  private onClearedCallback?: (summary: UnitClearSummary) => void;

  constructor(unit: UnitPack, opts?: { shuffle?: boolean; simplePunctuation?: boolean; onCleared?: (summary: UnitClearSummary) => void }) {
    this.unit = unit;
    this.shuffle = opts?.shuffle ?? false;
    this.simplePunctuation = opts?.simplePunctuation ?? true;
    this.onClearedCallback = opts?.onCleared;
    this.startUnit(unit, this.shuffle, this.simplePunctuation);
  }

  setOptions(opts: { shuffle?: boolean; simplePunctuation?: boolean }) {
    if (typeof opts.simplePunctuation === "boolean") {
      this.simplePunctuation = opts.simplePunctuation;
      if (this.phase === "playing") this.advanceAutoSkipChars();
    }
    if (typeof opts.shuffle === "boolean" && opts.shuffle !== this.shuffle) {
      this.shuffle = opts.shuffle;
      this.startUnit(this.unit, this.shuffle, this.simplePunctuation);
    }
  }

  startUnit(unit: UnitPack, shuffle = this.shuffle, simplePunctuation = this.simplePunctuation) {
    this.unit = unit;
    this.shuffle = shuffle;
    this.simplePunctuation = simplePunctuation;

    const copy = unit.words.map((w) => ({ ...w }));
    if (shuffle && copy.length > 1) {
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
    }
    this.words = copy;
    this.wordIndex = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.feverBlend = 0;
    this.wasFever = false;
    this.phase = copy.length > 0 ? "playing" : "cleared";
    this.sessionStartMs = null;
    this.sessionEndMs = null;
    this.correctChars = 0;
    this.mistakes = 0;
    this.wordMistyped = false;
    this.weakKeyCounts = {};
    this.missedWordSet.clear();
    this.missedWords = [];
    this.recentClearedWord = null;
    this.recentClearedTimer = 0;
    this.lastPressedLabel = "";
    this.screenShake = 0;
    this.wrongFlash = 0;
    this.feverFlash = 0;
    this.punch = 0;
    this.bursts = [];
    this.flyingGlyphs = [];
    this.shards = [];
    this.puffs = [];
    this.rings = [];
    this.sparks = [];
    this.confetti = [];
    this.flyingKeycaps = [];
    this.floatingScores = [];
    this.callouts = [];
    this.keyStates = {};
    this.loadWord(0);
  }

  private loadWord(idx: number) {
    if (idx > 0 && this.phase === "playing") {
      sfx.playWhoosh();
    }
    this.wordIndex = idx;
    this.charIndex = 0;
    this.wordMistyped = false;
    this.revealedHintIndices.clear();
    const w = this.words[idx];
    if (!w) {
      this.slots = [];
      return;
    }
    const chars = Array.from(w.en);
    const n = chars.length;
    this.slots = chars.map((char, i) => ({
      char,
      state: "pending",
      flashTimer: 0,
      typedAge: 0,
      missTimer: 0,
      enterProgress: 0,
      centerXNorm: n <= 1 ? 0 : (i - (n - 1) / 2) * 0.085,
    }));
    this.advanceAutoSkipChars();
  }

  private advanceAutoSkipChars() {
    if (!this.simplePunctuation) return;
    while (this.charIndex < this.slots.length && isSimpleAutoSkipChar(this.slots[this.charIndex].char)) {
      this.slots[this.charIndex].state = "skipped";
      this.charIndex++;
    }
  }

  getCurrentWord(): WordEntry | null {
    return this.words[this.wordIndex] ?? null;
  }

  getNextExpectedChar(): string | null {
    const slot = this.slots[this.charIndex];
    return slot ? slot.char : null;
  }

  peekDictationHint(): boolean {
    if (this.phase !== "playing") return false;
    for (let i = this.charIndex; i < this.slots.length; i++) {
      if (this.slots[i].char !== " " && !this.revealedHintIndices.has(i)) {
        this.revealedHintIndices.add(i);
        return true;
      }
    }
    return false;
  }

  private touchKey(keyId: string, heatBoost: number, popLabel?: string) {
    if (!keyId) return;
    const prev = this.keyStates[keyId] ?? { press: 0, heat: 0, ripple: 0, pop: 0, popLabel: "" };
    prev.press = 1;
    prev.heat = Math.min(1, Math.max(prev.heat, heatBoost));
    prev.ripple = 0.01;
    if (popLabel !== undefined) {
      prev.pop = 1;
      prev.popLabel = popLabel;
    }
    this.keyStates[keyId] = prev;
  }

  private keyToNorm(keyId: string): { xNorm: number; yNorm: number } {
    const def = KEY_DEFS.find((k) => k.id === keyId);
    if (!def) return { xNorm: 0, yNorm: 0.72 };
    const rowY = [0.665, 0.725, 0.795, 0.865][def.row] ?? 0.72;
    const u = (def.xStart + def.width / 2) / 10.94;
    return { xNorm: (u - 0.5) * 0.9, yNorm: rowY };
  }

  handleInputChar(rawChar: string): boolean {
    if (this.phase !== "playing") return false;
    const word = this.getCurrentWord();
    const expectedSlot = this.slots[this.charIndex];
    if (!word || !expectedSlot) return false;

    if (this.sessionStartMs === null) {
      this.sessionStartMs = Date.now();
    }

    const expected = expectedSlot.char;
    const keyId = normalizeCharToKeyId(rawChar);
    this.lastPressedLabel = formatKeyLabel(rawChar);

    if (rawChar.toLowerCase() === expected.toLowerCase()) {
      this.correctChars++;
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      const isFever = this.combo >= 20;
      if (isFever && !this.wasFever) {
        this.wasFever = true;
        sfx.playFever();
        this.feverFlash = 1;
        this.spawnBurst(0, 0.42, 0.36, 16, 0.5, 1);
        this.spawnFloorRing(0, 0.56, 0.55);
        this.spawnSparks(0, 0.41, 30);
        this.spawnConfetti(0, 0.44, 30);
        this.spawnFloatingBadge(`x${this.combo}`, 0.27, 0.31);
        this.spawnCallout("ON FIRE", 0, 0.27);
        this.screenShake = Math.max(this.screenShake, 0.8);
        this.punch = Math.max(this.punch, 0.7);
      }

      const isSpace = expected === " ";
      this.touchKey(keyId, 1.0, isSpace ? undefined : formatKeyLabel(rawChar));
      expectedSlot.state = "flash";
      expectedSlot.flashTimer = 0.1;
      expectedSlot.typedAge = 0;

      const slotX = this.computeSlotXNorm(this.charIndex, this.slots.length);
      const letterPoints = 10 + Math.min(45, this.combo);
      this.score += letterPoints;

      const isFinalLetter = this.willFinishAfterCurrent();
      if (!isFinalLetter) {
        sfx.playKey(this.combo, this.correctChars % 4);
        this.spawnBurst(slotX, 0.40, 0.075, 9, 0.2, 0.65);
        if (this.combo % 5 === 0) {
          sfx.playCrack(this.combo);
          this.spawnFloatingBadge(`x${this.combo}`, slotX > 0 ? slotX - 0.17 : slotX + 0.17, 0.31);
          this.spawnSparks(slotX, 0.4, 8);
        }
        this.spawnShards(slotX, 0.43, 4, 0.9);
        this.spawnSparks(slotX, 0.42, 5);
        this.spawnFloorRing(slotX, 0.56, 0.15);
        this.spawnFloatingScore(`+${letterPoints}`, slotX, 0.29);
        this.screenShake = Math.max(this.screenShake, 0.22);
      } else {
        // Word completed!
        const flawless = !this.wordMistyped;
        const wordLength = Array.from(word.en).length;
        const wordBonus =
          80 + wordLength * 10 + Math.min(220, this.combo * 4) + (flawless ? 30 : 0);
        this.score += wordBonus;
        sfx.playWord(this.combo, flawless, wordLength);
        this.spawnBurst(0, 0.42, 0.26 + Math.min(0.08, wordLength * 0.008), 15, 0.5, 1);
        this.spawnBurst(-0.16, 0.42, 0.11, 10, 0.34, 0.9);
        this.spawnBurst(0.16, 0.42, 0.11, 10, 0.34, 0.9);
        this.spawnShards(0, 0.43, 12 + Math.floor(wordLength * 0.9), 1.45);
        for (let si = 0; si < this.slots.length; si++) {
          if (this.slots[si].char !== " ") {
            this.spawnShards(this.computeSlotXNorm(si, this.slots.length), 0.43, 2, 1.15);
          }
        }
        this.spawnDustCloud(slotX);
        this.spawnSparks(0, 0.41, 24);
        this.spawnConfetti(0, 0.46, this.feverBlend > 0.5 ? 28 : 18);
        this.spawnFloorRing(0, 0.56, 0.4);
        this.spawnFloorRing(slotX, 0.56, 0.24);
        this.spawnFloatingScore(`+${wordBonus}`, slotX, 0.25);
        if (!isSpace) {
          const from = this.keyToNorm(keyId);
          this.spawnFlyingGlyph(
            formatKeyLabel(rawChar),
            from.xNorm,
            from.yNorm,
            slotX,
            0.42,
            64 + wordLength * 2.4
          );
        }
        const calloutText: CalloutText =
          flawless && (this.combo >= 10 || this.feverBlend > 0.5)
            ? "FLAWLESS"
            : flawless
              ? "PERFECT"
              : "CLEAR";
        this.spawnCallout(calloutText, slotX >= 0 ? -0.28 : 0.28, 0.4);
        if (this.combo >= 10 && this.wordIndex % 2 === 0) {
          this.spawnFlyingKeycaps(keyId.toUpperCase() || "K");
        }
        this.screenShake = Math.max(this.screenShake, 0.85);
        this.punch = 1;
      }

      this.charIndex++;
      this.advanceAutoSkipChars();

      if (this.charIndex >= this.slots.length) {
        this.recentClearedWord = word;
        this.recentClearedTimer = 1.6;
        if (this.wordIndex + 1 < this.words.length) {
          this.loadWord(this.wordIndex + 1);
        } else {
          this.finishUnit();
        }
      }
      return true;
    } else {
      // Mistake
      this.mistakes++;
      this.combo = 0;
      this.wasFever = false;
      this.wordMistyped = true;
      this.wrongFlash = 1.0;
      this.screenShake = Math.max(this.screenShake, 0.5);
      expectedSlot.missTimer = 0.28;
      this.touchKey(keyId, 0.35);

      const expectedKeyLabel = expected === " " ? "SPACE" : expected.toUpperCase();
      this.weakKeyCounts[expectedKeyLabel] = (this.weakKeyCounts[expectedKeyLabel] ?? 0) + 1;
      if (!this.missedWordSet.has(this.wordIndex)) {
        this.missedWordSet.add(this.wordIndex);
        this.missedWords.push(word);
      }
      sfx.playMiss();
      return false;
    }
  }

  private willFinishAfterCurrent(): boolean {
    let idx = this.charIndex + 1;
    if (this.simplePunctuation) {
      while (idx < this.slots.length && isSimpleAutoSkipChar(this.slots[idx].char)) {
        idx++;
      }
    }
    return idx >= this.slots.length;
  }

  private computeSlotXNorm(index: number, count: number): number {
    if (count <= 1) return 0;
    const span = Math.min(0.68, count * 0.065);
    return -span * 0.5 + (index / (count - 1)) * span;
  }

  private finishUnit() {
    this.phase = "cleared";
    this.sessionEndMs = Date.now();
    this.wasFever = false;
    sfx.playCleared();
    if (this.onClearedCallback) {
      this.onClearedCallback({
        unit: this.unit,
        score: this.score,
        wpm: this.computeWpm(),
        accuracy: this.computeAccuracy(),
        stars: this.computeStars(),
        weakKeys: this.computeWeakKeys(),
        missedWords: [...this.missedWords],
      });
    }
  }

  computeWpm(): number {
    if (this.sessionStartMs === null) return 0;
    const end = this.sessionEndMs ?? Date.now();
    const elapsedMin = Math.max(0.05, (end - this.sessionStartMs) / 60000);
    return Math.min(260, Math.round(this.correctChars / 5 / elapsedMin));
  }

  computeAccuracy(): number {
    const total = this.correctChars + this.mistakes;
    if (total === 0) return 100;
    return Math.max(0, Math.min(100, Math.round((this.correctChars / total) * 100)));
  }

  computeStars(): number {
    const acc = this.computeAccuracy();
    const wpm = this.computeWpm();
    if (acc >= 94 && wpm >= 35) return 3;
    if (acc >= 82 && wpm >= 18) return 2;
    return 1;
  }

  computeWeakKeys(): string[] {
    return Object.entries(this.weakKeyCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k]) => k);
  }

  private spawnShards(xNorm: number, yNorm: number, count: number, power: number) {
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const vx = (side * (0.08 + Math.random() * 0.42) + (Math.random() - 0.5) * 0.14) * power;
      const vy = -(0.18 + Math.random() * 0.52) * power;
      const size = 12 + Math.random() * 22;
      const pts: { x: number; y: number }[] = [];
      const sides = 3 + Math.floor(Math.random() * 3);
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const r = 0.55 + Math.random() * 0.55;
        pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
      }
      this.shards.push({
        xNorm: xNorm + (Math.random() - 0.5) * 0.04,
        yNorm: yNorm + (Math.random() - 0.5) * 0.06,
        vx,
        vy,
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() - 0.5) * 14,
        size,
        aspect: 0.7 + Math.random() * 0.6,
        points: pts,
        hotEdgeIndex: Math.floor(Math.random() * sides),
        variant: Math.floor(Math.random() * 12),
        life: 0,
        maxLife: 0.95 + Math.random() * 0.55,
        settled: false,
      });
    }
    if (this.shards.length > 110) {
      this.shards.splice(0, this.shards.length - 110);
    }
  }

  private spawnDustCloud(xNorm: number) {
    for (let i = 0; i < 3; i++) {
      const cx = xNorm + (i - 1) * 0.08 + (Math.random() - 0.5) * 0.03;
      const circles = [
        { dx: 0, dy: 0, r: 1.0 },
        { dx: -0.75, dy: 0.18, r: 0.68 },
        { dx: 0.78, dy: 0.16, r: 0.65 },
        { dx: -0.2, dy: -0.55, r: 0.62 },
      ];
      this.puffs.push({
        xNorm: cx,
        yNorm: 0.53 + (Math.random() - 0.5) * 0.02,
        vx: (i - 1) * 0.08 + (Math.random() - 0.5) * 0.03,
        vy: -(0.04 + Math.random() * 0.05),
        radius: 19 + Math.random() * 14,
        life: 0,
        maxLife: 0.62 + Math.random() * 0.25,
        circles,
      });
    }
  }

  private spawnFloorRing(xNorm: number, yNorm: number, maxRx: number) {
    this.rings.push({
      xNorm,
      yNorm,
      rx: 0.02,
      ry: 0.008,
      maxRx,
      life: 0,
      maxLife: 0.52,
      lineWidth: 3.5,
    });
  }

  private spawnSparks(xNorm: number, yNorm: number, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * (0.1 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.4;
      const speed = 0.4 + Math.random() * 0.7;
      this.sparks.push({
        xNorm,
        yNorm,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        length: 14 + Math.random() * 18,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.2,
      });
    }
  }

  private spawnConfetti(xNorm: number, yNorm: number, count: number) {
    const palette = ["#FF4D1A", "#FFA23A", "#FFD166", "#FFFFFF", "#E5351A"];
    for (let i = 0; i < count; i++) {
      this.confetti.push({
        xNorm: xNorm + (Math.random() - 0.5) * 0.28,
        yNorm: yNorm + (Math.random() - 0.5) * 0.08,
        vx: (Math.random() - 0.5) * 0.45,
        vy: -(0.18 + Math.random() * 0.35),
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() - 0.5) * 12,
        w: 7 + Math.random() * 6,
        h: 4 + Math.random() * 4,
        color: palette[i % palette.length],
        life: 0,
        maxLife: 0.75 + Math.random() * 0.35,
      });
    }
  }

  private spawnFlyingKeycaps(label: string) {
    const count = this.combo >= 18 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      this.flyingKeycaps.push({
        xNorm: (i === 0 ? -0.05 : 0.08) + (Math.random() - 0.5) * 0.06,
        yNorm: 0.68,
        vx: (i === 0 ? -0.22 : 0.22) + (Math.random() - 0.5) * 0.14,
        vy: -(0.52 + Math.random() * 0.25),
        angle: (Math.random() - 0.5) * 0.5,
        vAngle: (Math.random() - 0.5) * 7,
        label,
        size: 38 + Math.random() * 8,
        life: 0,
        maxLife: 0.75,
      });
    }
  }

  private spawnFloatingScore(text: string, xNorm: number, yNorm: number) {
    this.floatingScores.push({
      text,
      kind: "score",
      tilt: 0,
      xNorm,
      yNorm,
      vy: -0.14,
      life: 0,
      maxLife: 0.68,
    });
  }

  private spawnFloatingBadge(text: string, xNorm: number, yNorm: number) {
    this.floatingScores.push({
      text,
      kind: "combo",
      tilt: xNorm < 0 ? -0.08 : 0.06,
      xNorm,
      yNorm,
      vy: -0.1,
      life: 0,
      maxLife: 0.9,
    });
  }

  private spawnBurst(
    xNorm: number,
    yNorm: number,
    radius: number,
    spikes: number,
    maxLife: number,
    heat: number
  ) {
    this.bursts.push({ xNorm, yNorm, radius, spikes, life: 0, maxLife, heat });
  }

  private spawnFlyingGlyph(
    label: string,
    fromXNorm: number,
    fromYNorm: number,
    toXNorm: number,
    toYNorm: number,
    size: number
  ) {
    this.flyingGlyphs.push({
      fromXNorm,
      fromYNorm,
      toXNorm,
      toYNorm,
      label,
      size,
      life: 0,
      maxLife: 0.34,
    });
  }

  private spawnCallout(text: CalloutText, xNorm: number, yNorm: number) {
    const lifeMap: Record<CalloutText, number> = {
      CRACK: 0.5,
      BOOM: 0.56,
      FEVER: 0.9,
      PERFECT: 0.85,
      FLAWLESS: 0.95,
      CLEAR: 0.7,
      "ON FIRE": 1.1,
    };
    this.callouts.push({
      text,
      xNorm,
      yNorm,
      tilt: xNorm < 0 ? -0.2 : 0.16,
      scale: 1,
      life: 0,
      maxLife: lifeMap[text],
    });
  }

  step(dtRaw: number) {
    const dt = Math.max(0.001, Math.min(0.05, dtRaw));
    this.pulseClock += dt;

    const targetFever = this.combo >= 20 && this.phase === "playing" ? 1 : 0;
    const blendDiff = targetFever - this.feverBlend;
    if (Math.abs(blendDiff) < 0.01) {
      this.feverBlend = targetFever;
    } else {
      this.feverBlend += blendDiff * Math.min(1, dt * 6.5);
    }

    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 4.2);
    }
    if (this.wrongFlash > 0) {
      this.wrongFlash = Math.max(0, this.wrongFlash - dt * 4.5);
    }
    if (this.feverFlash > 0) {
      this.feverFlash = Math.max(0, this.feverFlash - dt * 2.2);
    }
    if (this.punch > 0) {
      this.punch = Math.max(0, this.punch - dt * 3.4);
    }
    if (this.recentClearedTimer > 0) {
      this.recentClearedTimer = Math.max(0, this.recentClearedTimer - dt);
      if (this.recentClearedTimer === 0) this.recentClearedWord = null;
    }

    for (const slot of this.slots) {
      if (slot.enterProgress < 1) {
        slot.enterProgress = Math.min(1, slot.enterProgress + dt * 7.5);
      }
      if (slot.state === "flash" || slot.state === "shattered") {
        slot.typedAge += dt;
      }
      if (slot.flashTimer > 0) {
        slot.flashTimer = Math.max(0, slot.flashTimer - dt);
        if (slot.flashTimer === 0 && slot.state === "flash") {
          slot.state = "shattered";
        }
      }
      if (slot.missTimer > 0) {
        slot.missTimer = Math.max(0, slot.missTimer - dt);
      }
    }

    for (const [k, st] of Object.entries(this.keyStates)) {
      if (st.press > 0) st.press = Math.max(0, st.press - dt * 8.5);
      if (st.heat > 0) st.heat = Math.max(0, st.heat - dt * 1.1);
      if (st.ripple > 0) {
        st.ripple += dt * 2.8;
        if (st.ripple >= 1) st.ripple = 0;
      }
      if (st.pop > 0) st.pop = Math.max(0, st.pop - dt * 3.8);
      if (st.press === 0 && st.heat === 0 && st.ripple === 0 && st.pop === 0) {
        delete this.keyStates[k];
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life += dt;
      if (b.life >= b.maxLife) this.bursts.splice(i, 1);
    }

    for (let i = this.flyingGlyphs.length - 1; i >= 0; i--) {
      const g = this.flyingGlyphs[i];
      g.life += dt;
      if (g.life >= g.maxLife) this.flyingGlyphs.splice(i, 1);
    }

    // Update shards with floor bounce at yNorm ~ 0.57
    const floorY = 0.575;
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.shards.splice(i, 1);
        continue;
      }
      if (!s.settled) {
        s.vy += 1.75 * dt;
        s.xNorm += s.vx * dt;
        s.yNorm += s.vy * dt;
        s.angle += s.vAngle * dt;
        if (s.yNorm >= floorY) {
          s.yNorm = floorY;
          if (Math.abs(s.vy) > 0.15) {
            s.vy = -s.vy * 0.34;
            s.vx *= 0.65;
            s.vAngle *= 0.5;
          } else {
            s.vy = 0;
            s.vx = 0;
            s.vAngle = 0;
            s.settled = true;
          }
        }
      }
    }

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.puffs.splice(i, 1);
        continue;
      }
      p.xNorm += p.vx * dt;
      p.yNorm += p.vy * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const prog = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - prog, 3);
      r.rx = 0.02 + (r.maxRx - 0.02) * eased;
      r.ry = r.rx * 0.27;
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vy += 0.8 * dt;
      sp.xNorm += sp.vx * dt;
      sp.yNorm += sp.vy * dt;
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life += dt;
      if (c.life >= c.maxLife) {
        this.confetti.splice(i, 1);
        continue;
      }
      c.vy += 0.95 * dt;
      c.xNorm += c.vx * dt;
      c.yNorm += c.vy * dt;
      c.angle += c.vAngle * dt;
    }

    for (let i = this.flyingKeycaps.length - 1; i >= 0; i--) {
      const k = this.flyingKeycaps[i];
      k.life += dt;
      if (k.life >= k.maxLife) {
        this.flyingKeycaps.splice(i, 1);
        continue;
      }
      k.vy += 1.45 * dt;
      k.xNorm += k.vx * dt;
      k.yNorm += k.vy * dt;
      k.angle += k.vAngle * dt;
    }

    for (let i = this.floatingScores.length - 1; i >= 0; i--) {
      const fs = this.floatingScores[i];
      fs.life += dt;
      if (fs.life >= fs.maxLife) {
        this.floatingScores.splice(i, 1);
        continue;
      }
      fs.yNorm += fs.vy * dt;
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const co = this.callouts[i];
      co.life += dt;
      if (co.life >= co.maxLife) {
        this.callouts.splice(i, 1);
      }
    }
  }

  hasActiveMotion(): boolean {
    if (
      this.screenShake > 0 ||
      this.wrongFlash > 0 ||
      this.feverFlash > 0 ||
      this.punch > 0 ||
      this.recentClearedTimer > 0
    )
      return true;
    if (this.feverBlend > 0.001 && this.feverBlend < 0.999) return true;
    if (
      this.bursts.length > 0 ||
      this.flyingGlyphs.length > 0 ||
      this.shards.length > 0 ||
      this.puffs.length > 0 ||
      this.rings.length > 0 ||
      this.sparks.length > 0 ||
      this.confetti.length > 0 ||
      this.flyingKeycaps.length > 0 ||
      this.floatingScores.length > 0 ||
      this.callouts.length > 0
    ) {
      return true;
    }
    if (Object.keys(this.keyStates).length > 0) return true;
    for (const slot of this.slots) {
      if (
        slot.enterProgress < 1 ||
        slot.flashTimer > 0 ||
        slot.missTimer > 0 ||
        ((slot.state === "flash" || slot.state === "shattered") && slot.typedAge < 0.45)
      )
        return true;
    }
    return false;
  }

  getHudSnapshot(): HudSnapshot {
    const upcomingWords: WordEntry[] = [];
    if (this.phase === "playing") {
      if (this.words[this.wordIndex + 2]) upcomingWords.push(this.words[this.wordIndex + 2]);
      if (this.words[this.wordIndex + 1]) upcomingWords.push(this.words[this.wordIndex + 1]);
    }
    return {
      unitId: this.unit.id,
      unitCode: this.unit.code,
      unitName: this.unit.name,
      unitSubtitle: this.unit.subtitle ?? "",
      wordIndex: this.wordIndex,
      totalWords: this.words.length,
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      isFever: this.combo >= 20 && this.phase === "playing",
      feverBlend: this.feverBlend,
      phase: this.phase,
      currentWord: this.getCurrentWord(),
      upcomingWords,
      wordMistyped: this.wordMistyped,
      recentClearedWord: this.recentClearedWord,
      recentClearedTimer: this.recentClearedTimer,
      charIndex: this.charIndex,
      wpm: this.computeWpm(),
      accuracy: this.computeAccuracy(),
      stars: this.computeStars(),
      weakKeys: this.computeWeakKeys(),
      missedWords: [...this.missedWords],
    };
  }
}
