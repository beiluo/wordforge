import { Storage } from "nsh";
import { DEFAULT_SETTINGS, type AppSettings, type UnitRecord, type Wordbook } from "../types";

const KEY_WORDBOOKS = "hotkeys:customWordbooks";
const KEY_RECORDS = "hotkeys:records";
const KEY_SETTINGS = "hotkeys:settings";

export interface PersistedState {
  customWordbooks: Wordbook[];
  records: Record<string, UnitRecord>;
  settings: AppSettings;
}

export async function loadPersistedState(): Promise<PersistedState> {
  let customWordbooks: Wordbook[] = [];
  let records: Record<string, UnitRecord> = {};
  let settings: AppSettings = { ...DEFAULT_SETTINGS };

  try {
    const rawBooks = await Storage.getItem(KEY_WORDBOOKS);
    if (rawBooks) {
      const parsed = JSON.parse(rawBooks);
      if (Array.isArray(parsed)) {
        customWordbooks = parsed.filter(
          (b): b is Wordbook => b && typeof b === "object" && Array.isArray(b.units)
        );
      }
    }
  } catch {
    // Keep empty custom wordbooks on corrupt JSON
  }

  try {
    const rawRecs = await Storage.getItem(KEY_RECORDS);
    if (rawRecs) {
      const parsed = JSON.parse(rawRecs);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        records = parsed as Record<string, UnitRecord>;
      }
    }
  } catch {
    // Keep empty records on corrupt JSON
  }

  try {
    const rawSettings = await Storage.getItem(KEY_SETTINGS);
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings);
      if (parsed && typeof parsed === "object") {
        settings = { ...DEFAULT_SETTINGS, ...parsed };
      }
    }
  } catch {
    // Keep defaults
  }

  // 旧版本默认词库是 PEP 旧课标词表；升级后默认改用与 2025 新版精通教材一致的词库，
  // 但仍保留旧词库在列表中可手动选择。
  if (settings.activeWordbookId === "pep-grade4-up") {
    settings = {
      ...settings,
      activeWordbookId: DEFAULT_SETTINGS.activeWordbookId,
      activeUnitId: DEFAULT_SETTINGS.activeUnitId,
    };
    try {
      await Storage.setItem(KEY_SETTINGS, JSON.stringify(settings));
    } catch {
      // 迁移落盘失败不影响本次使用
    }
  }

  return { customWordbooks, records, settings };
}

export async function saveCustomWordbooks(books: Wordbook[]): Promise<void> {
  try {
    await Storage.setItem(KEY_WORDBOOKS, JSON.stringify(books));
  } catch (err) {
    console.warn("Failed to save custom wordbooks:", err);
  }
}

export async function saveRecords(records: Record<string, UnitRecord>): Promise<void> {
  try {
    await Storage.setItem(KEY_RECORDS, JSON.stringify(records));
  } catch (err) {
    console.warn("Failed to save unit records:", err);
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    await Storage.setItem(KEY_SETTINGS, JSON.stringify(settings));
  } catch (err) {
    console.warn("Failed to save settings:", err);
  }
}
