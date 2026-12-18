import { Sound } from "nsh";

/**
 * Procedural sound design for Hot Keys.
 *
 * Every sound is synthesized into a mono 32 kHz 16-bit WAV at startup so the
 * app stays self contained (no audio assets to ship). The palette follows the
 * reference game: a tactile key "thock + clack" layered with a rising
 * pentatonic pluck, glassy crackle accents, a sub-heavy shatter burst with
 * granular debris pings + chimes for every cleared word, bright "perfect"
 * flourishes, an ignition riser + impact for ON FIRE, a dull double-thunk for
 * mistakes, a short whoosh between words and a layered victory fanfare.
 */

const SR = 32000;
const TAU = Math.PI * 2;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function toWav(buf: Float32Array): Uint8Array {
  const numSamples = buf.length;
  const dataBytes = numSamples * 2;
  const out = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(out);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SR, true);
  view.setUint32(28, SR * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < numSamples; i++) {
    const v = clamp(buf[i], -1, 1);
    view.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  return new Uint8Array(out);
}

/**
 * Adds one synthesized layer into `buf`.
 * `fn(t, noise, progress)` returns the layer's contribution at time `t`
 * (seconds), with `noise` a deterministic white-noise sample in [-1, 1].
 */
function add(
  buf: Float32Array,
  startSec: number,
  durSec: number,
  fn: (t: number, noise: number, p: number) => number,
  seed: number
): void {
  const rng = mulberry32(seed * 9973 + 12345);
  const s0 = Math.round(startSec * SR);
  const n = Math.max(1, Math.round(durSec * SR));
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx >= buf.length) break;
    if (idx < 0) continue;
    buf[idx] += fn(i / SR, rng() * 2 - 1, i / n);
  }
}

function renderSound(durSec: number, build: (buf: Float32Array) => void): Uint8Array {
  const buf = new Float32Array(Math.max(1, Math.ceil(durSec * SR)));
  build(buf);
  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = Math.abs(buf[i]);
    if (v > peak) peak = v;
  }
  const scale = peak > 1e-5 ? 0.9 / peak : 0;
  const fade = Math.min(96, buf.length >> 2);
  for (let i = 0; i < buf.length; i++) {
    let v = buf[i] * scale;
    if (i < fade) v *= i / fade;
    if (i > buf.length - fade) v *= (buf.length - i) / fade;
    buf[i] = v;
  }
  return toWav(buf);
}

// ---------------------------------------------------------------------------
// Individual instruments
// ---------------------------------------------------------------------------

/** Mechanical key clack: low thock + plastic case resonance + crisp top click. */
function makeKey(seed: number, tune: number): Uint8Array {
  return renderSound(0.1, (buf) => {
    // 1. Thock body — quickly dropping sine with a soft second harmonic.
    add(
      buf,
      0,
      0.092,
      (t) => {
        const f = 198 * tune * Math.exp(-t * 36) + 88 * tune;
        const env = Math.exp(-t * 50);
        const body = Math.sin(TAU * f * t) * env;
        const h2 = Math.sin(TAU * f * 2.02 * t) * Math.exp(-t * 96) * 0.32;
        const h3 = Math.sin(TAU * f * 3.1 * t) * Math.exp(-t * 140) * 0.12;
        return body + h2 + h3;
      },
      seed + 1
    );
    // 2. Plastic case "tock" — band-limited noise around ~900–1600 Hz.
    {
      let lp = 0;
      let hp = 0;
      add(
        buf,
        0,
        0.07,
        (t, n) => {
          lp += (n - lp) * 0.22;
          hp += (lp - hp) * 0.035;
          return (lp - hp) * Math.exp(-t * 82) * 2.4;
        },
        seed + 2
      );
    }
    // 3. Crisp high transient (breathy click at the top of the keystroke).
    {
      let prev = 0;
      add(
        buf,
        0,
        0.03,
        (t, n) => {
          const hi = n - prev;
          prev = n;
          return hi * Math.exp(-t * 280) * 0.62;
        },
        seed + 3
      );
    }
    // 4. Key bottoming out — short low thump.
    add(
      buf,
      0,
      0.06,
      (t) => Math.sin(TAU * 92 * tune * t) * Math.exp(-t * 72) * 0.42,
      seed + 4
    );
    // 5. Tiny release tick a few ms later.
    {
      let prev = 0;
      add(
        buf,
        0.012,
        0.02,
        (t, n) => {
          const hi = n - prev;
          prev = n;
          return hi * Math.exp(-t * 420) * 0.28;
        },
        seed + 5
      );
    }
  });
}

/** Warm marimba-like pluck; `rate` shifts it up a pentatonic scale. */
function makeNote(): Uint8Array {
  return renderSound(0.22, (buf) => {
    add(
      buf,
      0,
      0.215,
      (t) => {
        const f = 440;
        const att = Math.min(1, t / 0.004);
        const env = att * Math.exp(-t * 13.5);
        const x =
          Math.sin(TAU * f * t) +
          0.34 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 22) +
          0.14 * Math.sin(TAU * f * 3 * t) * Math.exp(-t * 30) +
          0.06 * Math.sin(TAU * f * 4.02 * t) * Math.exp(-t * 44);
        return x * env * 0.7;
      },
      9
    );
    add(buf, 0, 0.025, (t, n) => n * Math.exp(-t * 190) * 0.16, 11);
  });
}

/** Glassy crackle sparkle for combo milestones. */
function makeCrack(): Uint8Array {
  return renderSound(0.16, (buf) => {
    add(
      buf,
      0,
      0.155,
      (t) => {
        const env = Math.exp(-t * 24);
        const a = Math.sin(TAU * 1760 * t) * 0.5;
        const b = Math.sin(TAU * 2637 * t + 0.4) * 0.38 * Math.exp(-t * 18);
        const c = Math.sin(TAU * 3520 * t + 1.1) * 0.24 * Math.exp(-t * 30);
        return (a + b + c) * env;
      },
      3
    );
    {
      let prev = 0;
      add(
        buf,
        0,
        0.035,
        (t, n) => {
          const hi = n - prev;
          prev = n;
          return hi * Math.exp(-t * 130) * 0.85;
        },
        4
      );
    }
    // A second, softer ping slightly later for a crystalline "litter".
    add(
      buf,
      0.035,
      0.1,
      (t) => Math.sin(TAU * 3951 * t) * Math.exp(-t * 34) * 0.3,
      5
    );
    {
      let prev = 0;
      add(
        buf,
        0.04,
        0.025,
        (t, n) => {
          const hi = n - prev;
          prev = n;
          return hi * Math.exp(-t * 190) * 0.42;
        },
        6
      );
    }
  });
}

/**
 * Word-complete shatter burst.
 * `size`: 0 short word, 1 medium, 2 long — scales length, sub weight and
 * debris grain count.
 */
function makeWord(seedBase: number, size: 0 | 1 | 2): Uint8Array {
  const dur = [0.62, 0.8, 1.04][size];
  const subF0 = [152, 142, 130][size];
  return renderSound(dur, (buf) => {
    // 1. Sub drop + punch, saturated.
    add(
      buf,
      0,
      Math.min(0.62, dur),
      (t) => {
        const k = 16;
        const fEnd = 46;
        const phase = TAU * (fEnd * t + (subF0 - fEnd) * (1 - Math.exp(-k * t)) / k);
        const env = Math.min(1, t / 0.004) * Math.exp(-t * 7.2);
        return Math.tanh(Math.sin(phase) * 1.7) * env * 0.95;
      },
      seedBase + 10
    );
    // 2. Chesty band-passed punch.
    {
      let lp = 0;
      let bp = 0;
      add(
        buf,
        0,
        0.19,
        (t, n) => {
          lp += (n - lp) * 0.1;
          bp += (lp - bp) * 0.02;
          return (lp - bp) * Math.exp(-t * 28) * 3.4;
        },
        seedBase + 11
      );
    }
    // 3. Bright crack transient.
    {
      let prev = 0;
      add(
        buf,
        0,
        0.055,
        (t, n) => {
          const hi = n - prev;
          prev = n;
          return hi * Math.exp(-t * 88) * 0.95;
        },
        seedBase + 12
      );
    }
    // 4. Airy whoosh that opens after the hit.
    {
      let al = 0;
      let ab = 0;
      add(
        buf,
        0,
        0.52,
        (t, n) => {
          const att = Math.pow(Math.min(1, t / 0.08), 2) * Math.exp(-Math.max(0, t - 0.08) * 10);
          al += (n - al) * 0.12;
          ab += (al - ab) * 0.01;
          return (al - ab) * att * 2.6;
        },
        seedBase + 13
      );
    }
    // 5. Granular debris — glassy pings and tiny noise shards scattered in time.
    {
      const rng = mulberry32(seedBase * 31 + size * 7 + 3);
      const grainCount = [12, 16, 22][size];
      for (let g = 0; g < grainCount; g++) {
        const start = 0.015 + rng() * (0.24 + size * 0.06);
        const gd = 0.06 + rng() * 0.16;
        const freq = 1300 + rng() * 4700;
        const gain = 0.14 + rng() * 0.24;
        if (rng() < 0.36) {
          let gl = 0;
          let gh = 0;
          const cut = 0.18 + rng() * 0.5;
          add(
            buf,
            start,
            gd,
            (t, n) => {
              gl += (n - gl) * cut;
              gh += (gl - gh) * 0.035;
              return (gl - gh) * Math.exp(-t * 36) * gain * 1.9;
            },
            seedBase + 100 + g
          );
        } else {
          const det = 1 + (rng() - 0.5) * 0.025;
          add(
            buf,
            start,
            gd,
            (t) => {
              const f2 = freq * det;
              const body = Math.sin(TAU * f2 * t) + 0.42 * Math.sin(TAU * f2 * 1.51 * t);
              return body * Math.exp(-t * 38) * gain;
            },
            seedBase + 100 + g
          );
        }
      }
    }
    // 6. Glassy chime partials ringing out.
    {
      const chimes = [1567.98, 2093, 2637.02, 3135.96];
      for (let c = 0; c < chimes.length; c++) {
        add(
          buf,
          0.03 + c * 0.034,
          0.48,
          (t) => Math.sin(TAU * chimes[c] * t) * Math.exp(-t * 9) * 0.1,
          seedBase + 200 + c
        );
      }
    }
    // 7. Soft bright shimmer tail for the longer variants.
    if (size >= 1) {
      let sl = 0;
      let sb = 0;
      add(
        buf,
        0.05,
        0.45,
        (t, n) => {
          sl += (n - sl) * 0.42;
          sb += (sl - sb) * 0.02;
          return (sl - sb) * Math.exp(-t * 7.5) * 0.55;
        },
        seedBase + 230
      );
    }
  });
}

/** Bright three-note flourish for flawless / perfect words. */
function makePerfect(): Uint8Array {
  return renderSound(0.36, (buf) => {
    const notes = [1174.66, 1567.98, 2093];
    for (let k = 0; k < notes.length; k++) {
      const f = notes[k];
      add(
        buf,
        k * 0.05,
        0.31,
        (t) => {
          const env = Math.min(1, t / 0.004) * Math.exp(-t * 11);
          const x =
            Math.sin(TAU * f * t) +
            0.3 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 16) +
            0.12 * Math.sin(TAU * f * 3 * t) * Math.exp(-t * 26);
          return x * env * 0.4;
        },
        160 + k
      );
    }
    {
      let sl = 0;
      let sb = 0;
      add(
        buf,
        0,
        0.28,
        (t, n) => {
          const env = Math.pow(Math.min(1, t / 0.03), 2) * Math.exp(-t * 14);
          sl += (n - sl) * 0.5;
          sb += (sl - sb) * 0.03;
          return (sl - sb) * env * 0.9;
        },
        170
      );
    }
  });
}

/** ON FIRE ignition: riser → sub impact → chord stab → fast upward arp. */
function makeFever(): Uint8Array {
  return renderSound(1.12, (buf) => {
    // 1. Riser sweep with saw + noise.
    {
      let lp = 0;
      let phase = 0;
      add(
        buf,
        0,
        0.34,
        (t, n, p) => {
          const f = 110 * Math.pow(4.4, p);
          phase += TAU * f / SR;
          const saw = ((phase / TAU) % 1) * 2 - 1;
          lp += (saw - lp) * (0.05 + 0.42 * p);
          const env = Math.pow(p, 2.2);
          return (lp * 0.78 + n * 0.42) * env * 0.55;
        },
        511
      );
    }
    // 2. Impact sub drop.
    add(
      buf,
      0.3,
      0.58,
      (t) => {
        const phase = TAU * (44 * t + 116 * (1 - Math.exp(-13 * t)) / 13);
        return Math.tanh(Math.sin(phase) * 1.9) * Math.exp(-t * 6.2) * 0.95;
      },
      512
    );
    // 3. Impact noise crash.
    {
      let prev = 0;
      add(
        buf,
        0.3,
        0.24,
        (t, n) => {
          const hi = n - prev;
          prev = n;
          return hi * Math.exp(-t * 20) * 0.85;
        },
        513
      );
    }
    // 4. Chord stab (A major-ish, six voices, saw + sine).
    {
      const chord = [220, 329.63, 440, 554.37, 659.25, 880];
      for (let c = 0; c < chord.length; c++) {
        const f = chord[c];
        let ph = rngOffset(c);
        add(
          buf,
          0.3,
          0.74,
          (t) => {
            ph += f / SR;
            const saw = (ph % 1) * 2 - 1;
            const env = Math.min(1, t / 0.008) * Math.exp(-t * 4.3);
            return (Math.sin(TAU * f * t) * 0.46 + saw * 0.3) * env * 0.17;
          },
          520 + c
        );
      }
    }
    // 5. Fast ascending arp.
    {
      const arp = [659.25, 880, 1108.73, 1318.51, 1760, 2217.46];
      for (let a = 0; a < arp.length; a++) {
        const f = arp[a];
        add(
          buf,
          0.42 + a * 0.07,
          0.34,
          (t) => {
            const env = Math.min(1, t / 0.004) * Math.exp(-t * 10.5);
            const x = Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 28);
            return x * env * 0.27;
          },
          540 + a
        );
      }
    }
    // 6. Shimmer tail.
    {
      let sl = 0;
      let sb = 0;
      add(
        buf,
        0.34,
        0.72,
        (t, n) => {
          sl += (n - sl) * 0.35;
          sb += (sl - sb) * 0.02;
          return (sl - sb) * Math.exp(-t * 5.4) * 0.62;
        },
        560
      );
    }
  });
}

function rngOffset(c: number): number {
  return (c * 0.173) % 1;
}

/** Dull double-thunk + falling buzz for mistakes. */
function makeMiss(): Uint8Array {
  return renderSound(0.21, (buf) => {
    add(
      buf,
      0,
      0.09,
      (t) => {
        const phase = TAU * (90 * t + 54 * (1 - Math.exp(-40 * t)) / 40);
        return Math.tanh(Math.sin(phase) * 1.5) * Math.exp(-t * 32) * 0.82;
      },
      71
    );
    add(
      buf,
      0.066,
      0.12,
      (t) => {
        const phase = TAU * (80 * t + 48 * (1 - Math.exp(-36 * t)) / 36);
        return Math.tanh(Math.sin(phase) * 1.5) * Math.exp(-t * 25) * 0.92;
      },
      72
    );
    {
      let ph2 = 0;
      add(
        buf,
        0,
        0.17,
        (t) => {
          const f = 112 * Math.exp(-t * 5) + 60;
          ph2 += TAU * f / SR;
          const saw = ((ph2 / TAU) % 1) * 2 - 1;
          return saw * Math.exp(-t * 17) * 0.42;
        },
        73
      );
    }
    {
      let lp = 0;
      add(
        buf,
        0.01,
        0.1,
        (t, n) => {
          lp += (n - lp) * 0.1;
          return lp * Math.exp(-t * 24) * 1.5;
        },
        74
      );
    }
  });
}

/** Victory fanfare: thump, rising arpeggio, sustained chord, bells, shimmer. */
function makeCleared(): Uint8Array {
  return renderSound(1.95, (buf) => {
    add(
      buf,
      0,
      0.52,
      (t) => {
        const phase = TAU * (50 * t + 92 * (1 - Math.exp(-14 * t)) / 14);
        return Math.tanh(Math.sin(phase) * 1.6) * Math.exp(-t * 6) * 0.85;
      },
      81
    );
    {
      let prev = 0;
      add(
        buf,
        0,
        0.22,
        (t, n) => {
          const hi = n - prev;
          prev = n;
          return hi * Math.exp(-t * 15) * 0.5;
        },
        82
      );
    }
    {
      const notes = [392, 523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (let k = 0; k < notes.length; k++) {
        const f = notes[k];
        add(
          buf,
          0.02 + k * 0.095,
          0.52,
          (t) => {
            const env = Math.min(1, t / 0.005) * Math.exp(-t * 8);
            const s =
              Math.sin(TAU * f * t) +
              0.35 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 14) +
              0.14 * Math.sin(TAU * f * 3 * t) * Math.exp(-t * 22);
            return s * env * 0.34;
          },
          90 + k
        );
      }
    }
    {
      const chord = [261.63, 329.63, 392, 523.25, 659.25];
      for (let c = 0; c < chord.length; c++) {
        const f = chord[c];
        let ph = rngOffset(c);
        add(
          buf,
          0.56,
          1.34,
          (t) => {
            ph += f / SR;
            const saw = (ph % 1) * 2 - 1;
            const env = Math.min(1, t / 0.09) * Math.exp(-t * 2.5);
            return (Math.sin(TAU * f * t) * 0.6 + saw * 0.17) * env * 0.19;
          },
          110 + c
        );
      }
    }
    {
      const bells = [1567.98, 2093, 2637.02];
      for (let b = 0; b < bells.length; b++) {
        add(
          buf,
          0.6 + b * 0.08,
          0.72,
          (t) => Math.sin(TAU * bells[b] * t) * Math.exp(-t * 6) * 0.13,
          130 + b
        );
      }
    }
    {
      let sl = 0;
      let sb = 0;
      add(
        buf,
        0.5,
        1.25,
        (t, n) => {
          sl += (n - sl) * 0.4;
          sb += (sl - sb) * 0.02;
          const att = Math.min(1, t / 0.15);
          return (sl - sb) * att * Math.exp(-t * 3.4) * 0.5;
        },
        140
      );
    }
  });
}

/** Soft airy swipe when the next word enters. */
function makeWhoosh(): Uint8Array {
  return renderSound(0.26, (buf) => {
    let l1 = 0;
    let l2 = 0;
    add(
      buf,
      0,
      0.26,
      (t, n, p) => {
        const arch = Math.sin(p * Math.PI);
        const env = Math.pow(arch, 1.6);
        l1 += (n - l1) * (0.03 + 0.22 * arch);
        l2 += (l1 - l2) * 0.06;
        return (l1 - l2) * env * 2.4;
      },
      151
    );
  });
}

// ---------------------------------------------------------------------------
// Sound bank + engine
// ---------------------------------------------------------------------------

const SOUND_BUILDERS = {
  key0: () => makeKey(11, 0.94),
  key1: () => makeKey(23, 1.0),
  key2: () => makeKey(37, 1.06),
  key3: () => makeKey(53, 1.12),
  note: makeNote,
  crack: makeCrack,
  word0: () => makeWord(101, 0),
  word1: () => makeWord(211, 1),
  word2: () => makeWord(307, 2),
  perfect: makePerfect,
  fever: makeFever,
  miss: makeMiss,
  cleared: makeCleared,
  whoosh: makeWhoosh,
};

type SoundName = keyof typeof SOUND_BUILDERS;

const KEY_VARIANTS = ["key0", "key1", "key2", "key3"] as const;

/** Pentatonic-ish pitch ladder cycled as the combo grows. */
const KEY_RATES = [0.84, 0.944, 1.0, 1.122, 1.26, 1.335, 1.498, 1.587, 1.682, 1.782, 1.89];

class SoundEngine {
  private muted = false;
  private initPromise: Promise<void> | null = null;
  private loaded: Partial<Record<SoundName, Sound>> = {};
  private disposed = false;

  setMuted(m: boolean) {
    this.muted = m;
  }

  private ensureInit(): void {
    if (this.disposed || this.initPromise) return;
    this.initPromise = (async () => {
      try {
        const ok = await Sound.available();
        if (!ok || this.disposed) return;
        const names = Object.keys(SOUND_BUILDERS) as SoundName[];
        for (const name of names) {
          if (this.disposed) break;
          // Start every synth in its own task: macOS interrupts any single
          // script entry that runs longer than two seconds.
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
          if (this.disposed) break;
          let bytes: Uint8Array;
          try {
            bytes = SOUND_BUILDERS[name]();
          } catch {
            continue;
          }
          try {
            const s = await Sound.load(bytes);
            if (this.disposed) {
              s.dispose();
            } else {
              this.loaded[name] = s;
            }
          } catch {
            // Ignore decode/unavailable in headless or muted hosts
          }
        }
      } catch {
        // Sound unavailable
      }
    })();
  }

  preload() {
    this.ensureInit();
  }

  private play(name: SoundName, volume: number, rate = 1) {
    if (this.muted || this.disposed) return;
    this.ensureInit();
    const s = this.loaded[name];
    if (!s) return;
    try {
      const clampedVol = Math.max(0, Math.min(1, volume));
      const clampedRate = Math.max(0.5, Math.min(2, rate));
      s.play({ volume: clampedVol, rate: clampedRate });
    } catch {
      // Ignore playback errors
    }
  }

  /** Tactile key click + tonal pluck on the pentatonic ladder. */
  playKey(combo: number, variant = 0) {
    const idx = Math.max(0, combo - 1) % KEY_RATES.length;
    const rate = KEY_RATES[idx];
    const variantName = KEY_VARIANTS[Math.abs(variant) % KEY_VARIANTS.length];
    const energy = Math.min(1, combo / 30);
    this.play(variantName, 0.46 + 0.14 * energy, rate);
    this.play("note", 0.24 + 0.16 * energy, rate);
  }

  /** Glassy crackle accent (combo milestones). */
  playCrack(combo: number) {
    const rate = clamp(0.94 + (combo % 12) * 0.02, 0.5, 2);
    this.play("crack", 0.44, rate);
  }

  /** Word-complete shatter + optional flawless flourish. */
  playWord(combo: number, flawless: boolean, wordLength: number) {
    const size: 0 | 1 | 2 = wordLength >= 8 ? 2 : wordLength >= 5 ? 1 : 0;
    const rate = clamp(0.95 + Math.min(0.14, combo * 0.003), 0.5, 2);
    this.play(`word${size}`, 0.66, rate);
    if (flawless) {
      this.play("perfect", 0.38, clamp(0.94 + Math.min(0.18, combo * 0.004), 0.5, 2));
    }
  }

  /** Legacy alias for callers that only pass combo. */
  playBoom(combo: number) {
    this.playWord(combo, false, 6);
  }

  playMiss() {
    this.play("miss", 0.5, 1);
  }

  playFever() {
    this.play("fever", 0.72, 1);
  }

  playCleared() {
    this.play("cleared", 0.74, 1);
  }

  playWhoosh() {
    this.play("whoosh", 0.22, 1);
  }

  dispose() {
    this.disposed = true;
    for (const s of Object.values(this.loaded)) {
      try {
        s?.dispose();
      } catch {
        // ignore
      }
    }
    this.loaded = {};
  }
}

export const sfx = new SoundEngine();
