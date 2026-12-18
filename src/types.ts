export interface WordEntry {
  en: string;
  zh: string;
  phonetic?: string;
}

export interface UnitPack {
  id: string;
  code: string;
  name: string;
  subtitle?: string;
  words: WordEntry[];
}

export interface Wordbook {
  id: string;
  name: string;
  description?: string;
  builtin?: boolean;
  units: UnitPack[];
}

export type BilingualMode = "both" | "dictation" | "en-only" | "hint-on-miss";
export type CaseMode = "upper" | "original";
export type GamePhase = "playing" | "cleared";

export interface UnitRecord {
  stars: number;
  bestWpm: number;
  bestAccuracy: number;
  bestScore: number;
  clears: number;
}

export interface AppSettings {
  bilingualMode: BilingualMode;
  caseMode: CaseMode;
  muted: boolean;
  shuffle: boolean;
  simplePunctuation: boolean;
  activeWordbookId: string;
  activeUnitId: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  bilingualMode: "both",
  caseMode: "upper",
  muted: false,
  shuffle: false,
  simplePunctuation: true,
  activeWordbookId: "jt-grade4-up",
  activeUnitId: "jt4u-u1",
};
