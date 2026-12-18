import type { UnitPack, WordEntry, Wordbook } from "../types";

export interface ParseResult {
  name: string;
  units: UnitPack[];
  totalWords: number;
  skippedLines: number;
  format: "json" | "csv" | "text";
}

export const SAMPLE_IMPORT_TEXT = `# Unit 1 My classroom 我的教室
classroom | /ˈklɑːsruːm/ | 教室
window | /ˈwɪndəʊ/ | 窗户
blackboard | /ˈblækbɔːd/ | 黑板
teacher's desk | /ˈtiːtʃəz desk/ | 讲台
computer | /kəmˈpjuːtə(r)/ | 计算机

# Unit 2 My schoolbag 我的书包
schoolbag | /ˈskuːlbæɡ/ | 书包
maths book | 数学书
English book | 英语书
storybook | 故事书
notebook | 笔记本`;

function sanitizeEnglish(raw: string): string {
  return raw
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function makeCode(index: number): string {
  return String(index + 1).padStart(2, "0");
}

function extractPhonetic(parts: string[]): { cleanParts: string[]; phonetic?: string } {
  let phonetic: string | undefined;
  const cleanParts: string[] = [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (!phonetic && (/^\/[^/]+\/$/.test(trimmed) || /^\[[^\]]+\]$/.test(trimmed))) {
      phonetic = trimmed;
      continue;
    }
    const inlineMatch = trimmed.match(/^(.*?)\s*(\/[^/]+\/|\[[^\]]+\])\s*$/);
    if (!phonetic && inlineMatch && /[A-Za-z]/.test(inlineMatch[1])) {
      phonetic = inlineMatch[2].trim();
      const rest = inlineMatch[1].trim();
      if (rest) cleanParts.push(rest);
      continue;
    }
    cleanParts.push(trimmed);
  }
  return { cleanParts, phonetic };
}

function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r") {
      continue;
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function isUnitHeaderLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  let m = trimmed.match(/^#{1,3}\s+(.+)$/);
  if (m) return m[1].trim();

  m = trimmed.match(/^\[([^\]]+)\]$/);
  if (m) return m[1].trim();

  m = trimmed.match(/^={2,}\s*(.+?)\s*=*$/);
  if (m) return m[1].trim();

  if (!/[|\t：]/.test(trimmed)) {
    m = trimmed.match(/^(?:Unit|Lesson)\s+\d+(?:\s*[:：\-—.]\s*|\s+)(.+)$/i);
    if (m) {
      const prefix = trimmed.match(/^(?:Unit|Lesson)\s+\d+/i)?.[0] ?? "Unit";
      return `${prefix} ${m[1].trim()}`;
    }
    m = trimmed.match(/^(?:Unit|Lesson)\s+\d+\s*$/i);
    if (m) return trimmed;

    m = trimmed.match(/^(第[一二三四五六七八九十百\d]+\s*[单元课])(?:\s*[:：\-—.]\s*(.+)|\s+(.+))?$/);
    if (m) {
      const rest = (m[2] ?? m[3] ?? "").trim();
      return rest ? `${m[1]} ${rest}` : m[1];
    }
  }

  return null;
}

function splitWordLine(rawLine: string): WordEntry | null {
  let line = rawLine.trim();
  if (!line) return null;
  if (line.startsWith("//") || line.startsWith(";")) return null;

  line = line.replace(/^\d{1,3}[.)、]\s+/, "").replace(/^[-*•]\s+/, "").trim();
  if (!line) return null;

  let parts: string[] | null = null;
  if (line.includes("|")) {
    parts = line.split("|");
  } else if (line.includes("\t")) {
    parts = line.split("\t");
  } else if (/\s+[-—–]\s+/.test(line)) {
    parts = line.split(/\s+[-—–]\s+/);
  } else {
    const colonIdx = line.search(/[:：]/);
    if (colonIdx > 0) {
      const left = line.slice(0, colonIdx).trim();
      const right = line.slice(colonIdx + 1).trim();
      if (/[A-Za-z]/.test(left) && right) {
        parts = [left, right];
      }
    }
  }

  if (!parts) {
    const commaMatch = line.match(/^([A-Za-z0-9\s'’.\-\/()]+?)\s*[,，]\s*(.+)$/);
    if (commaMatch && /[A-Za-z]/.test(commaMatch[1])) {
      parts = [commaMatch[1], commaMatch[2]];
    }
  }

  if (!parts) {
    const cjkMatch = line.match(
      /^([A-Za-z][A-Za-z0-9\s'’.\-()]*?)\s+(\/[^/]+\/\s*|\[[^\]]+\]\s*)?([\u4e00-\u9fff\u3000-\u303f\uff00-\uffef].*)$/
    );
    if (cjkMatch) {
      parts = [cjkMatch[1]];
      if (cjkMatch[2]) parts.push(cjkMatch[2]);
      parts.push(cjkMatch[3]);
    }
  }

  if (!parts) {
    const { cleanParts, phonetic } = extractPhonetic([line]);
    const en = sanitizeEnglish(cleanParts[0] ?? "");
    if (!en || !/[A-Za-z0-9]/.test(en)) return null;
    return { en, zh: "", phonetic };
  }

  const { cleanParts, phonetic } = extractPhonetic(parts);
  if (cleanParts.length === 0) return null;

  const en = sanitizeEnglish(cleanParts[0]);
  if (!en || !/[A-Za-z0-9]/.test(en)) return null;
  const zh = cleanParts.slice(1).join(" · ").trim();

  return { en, zh, phonetic };
}

function tryParseJson(
  text: string,
  fallbackName: string,
  fallbackUnitName: string
): ParseResult | null {
  if (!text.startsWith("{") && !text.startsWith("[")) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }

  const units: UnitPack[] = [];
  let bookName = fallbackName;

  const pushUnit = (name: string, rawWords: unknown[], code?: string, subtitle?: string) => {
    const words: WordEntry[] = [];
    for (const item of rawWords) {
      if (typeof item === "string") {
        const parsed = splitWordLine(item);
        if (parsed) words.push(parsed);
      } else if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        const enRaw = rec.en ?? rec.english ?? rec.word ?? rec.term;
        const zhRaw = rec.zh ?? rec.chinese ?? rec.meaning ?? rec.cn ?? rec.translation ?? "";
        const phRaw = rec.phonetic ?? rec.ipa ?? rec.pronunciation;
        if (typeof enRaw === "string") {
          const en = sanitizeEnglish(enRaw);
          if (en) {
            words.push({
              en,
              zh: typeof zhRaw === "string" ? zhRaw.trim() : String(zhRaw ?? "").trim(),
              phonetic: typeof phRaw === "string" && phRaw.trim() ? phRaw.trim() : undefined,
            });
          }
        }
      }
    }
    if (words.length > 0) {
      const idx = units.length;
      units.push({
        id: `custom-u-${Date.now()}-${idx}`,
        code: code && code.trim() ? code.trim() : makeCode(idx),
        name: name.trim() || `${fallbackUnitName} ${idx + 1}`,
        subtitle: subtitle?.trim() || undefined,
        words,
      });
    }
  };

  if (Array.isArray(data)) {
    if (data.length > 0 && typeof data[0] === "object" && data[0] !== null && "words" in data[0]) {
      for (let i = 0; i < data.length; i++) {
        const u = data[i] as Record<string, unknown>;
        if (Array.isArray(u.words)) {
          pushUnit(
            typeof u.name === "string" ? u.name : `${fallbackUnitName} ${i + 1}`,
            u.words,
            typeof u.code === "string" ? u.code : undefined,
            typeof u.subtitle === "string" ? u.subtitle : undefined
          );
        }
      }
    } else if (
      data.length > 0 &&
      typeof data[0] === "object" &&
      data[0] !== null &&
      "unit" in data[0]
    ) {
      const grouped = new Map<string, unknown[]>();
      for (const row of data) {
        const rec = row as Record<string, unknown>;
        const uName = typeof rec.unit === "string" && rec.unit.trim() ? rec.unit.trim() : fallbackUnitName;
        const list = grouped.get(uName) ?? [];
        list.push(row);
        grouped.set(uName, list);
      }
      for (const [uName, list] of grouped.entries()) {
        pushUnit(uName, list);
      }
    } else {
      pushUnit(fallbackUnitName, data);
    }
  } else if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (typeof obj.name === "string" && obj.name.trim()) bookName = obj.name.trim();
    if (Array.isArray(obj.units)) {
      for (let i = 0; i < obj.units.length; i++) {
        const u = obj.units[i] as Record<string, unknown>;
        if (u && typeof u === "object" && Array.isArray(u.words)) {
          pushUnit(
            typeof u.name === "string" ? u.name : `${fallbackUnitName} ${i + 1}`,
            u.words,
            typeof u.code === "string" ? u.code : undefined,
            typeof u.subtitle === "string" ? u.subtitle : undefined
          );
        }
      }
    } else if (Array.isArray(obj.words)) {
      pushUnit(fallbackUnitName, obj.words);
    }
  }

  const totalWords = units.reduce((acc, u) => acc + u.words.length, 0);
  return { name: bookName, units, totalWords, skippedLines: 0, format: "json" };
}

function tryParseCsv(
  text: string,
  fallbackName: string,
  fallbackUnitName: string
): ParseResult | null {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return null;

  const first = lines[0].toLowerCase();
  const hasTab = first.includes("\t") && lines.every((l) => l.includes("\t") || isUnitHeaderLine(l) !== null);
  const looksLikeHeader =
    /(english|word|\ben\b|单词|英文)/.test(first) &&
    /(chinese|meaning|\bzh\b|中文|释义|unit|单元)/.test(first);
  const hasQuotedCsv = lines.some((l) => l.includes('"') && l.includes(","));

  if (!looksLikeHeader && !hasTab && !hasQuotedCsv) {
    return null;
  }

  const delimiter = hasTab && !first.includes(",") ? "\t" : ",";
  const rows = parseCsvRows(text, delimiter);
  if (rows.length === 0) return null;

  let startIdx = 0;
  let unitCol = -1;
  let enCol = 0;
  let zhCol = 1;
  let phCol = -1;

  if (looksLikeHeader) {
    startIdx = 1;
    const headers = rows[0].map((h) => h.toLowerCase().trim());
    unitCol = headers.findIndex((h) => /^(unit|lesson|chapter|单元)$/.test(h));
    const foundEn = headers.findIndex((h) => /^(en|english|word|term|单词|英文)$/.test(h));
    const foundZh = headers.findIndex((h) => /^(zh|cn|chinese|meaning|translation|中文|释义)$/.test(h));
    const foundPh = headers.findIndex((h) => /^(phonetic|ipa|pronunciation|音标)$/.test(h));
    if (foundEn >= 0) enCol = foundEn;
    if (foundZh >= 0) zhCol = foundZh;
    if (foundPh >= 0) phCol = foundPh;
  } else if (rows[0].length >= 3 && /^[A-Za-z0-9\s._-]+$/.test(rows[0][0]) && /[A-Za-z]/.test(rows[0][1])) {
    const third = rows[0][2] ?? "";
    if (/[\u4e00-\u9fff]/.test(third)) {
      unitCol = 0;
      enCol = 1;
      zhCol = 2;
      phCol = rows[0].length >= 4 ? 3 : -1;
    }
  }

  const grouped = new Map<string, WordEntry[]>();
  let skippedLines = 0;

  for (let i = startIdx; i < rows.length; i++) {
    const row = rows[i];
    if (row.length === 1) {
      const hdr = isUnitHeaderLine(row[0]);
      if (hdr) {
        if (!grouped.has(hdr)) grouped.set(hdr, []);
        continue;
      }
    }
    const unitName = unitCol >= 0 && row[unitCol] ? row[unitCol].trim() : fallbackUnitName;
    const rawEn = row[enCol] ?? "";
    const rawZh = zhCol >= 0 ? row[zhCol] ?? "" : "";
    const rawPh = phCol >= 0 ? row[phCol] ?? "" : "";
    const { cleanParts, phonetic } = extractPhonetic([rawEn, rawPh]);
    const en = sanitizeEnglish(cleanParts[0] ?? "");
    if (!en || !/[A-Za-z0-9]/.test(en)) {
      skippedLines++;
      continue;
    }
    const entry: WordEntry = {
      en,
      zh: rawZh.trim(),
      phonetic: phonetic || (rawPh.trim() || undefined),
    };
    const list = grouped.get(unitName) ?? [];
    list.push(entry);
    grouped.set(unitName, list);
  }

  const units: UnitPack[] = [];
  let idx = 0;
  for (const [uName, words] of grouped.entries()) {
    if (words.length === 0) continue;
    units.push({
      id: `custom-u-${Date.now()}-${idx}`,
      code: makeCode(idx),
      name: uName,
      words,
    });
    idx++;
  }

  const totalWords = units.reduce((acc, u) => acc + u.words.length, 0);
  return { name: fallbackName, units, totalWords, skippedLines, format: "csv" };
}

export function parseWordbookText(
  raw: string,
  fallbackName = "自定义词库",
  fallbackUnitName = "Unit 1"
): ParseResult {
  const clean = raw.replace(/^\uFEFF/, "").trim();
  if (!clean) {
    return { name: fallbackName, units: [], totalWords: 0, skippedLines: 0, format: "text" };
  }

  const jsonResult = tryParseJson(clean, fallbackName, fallbackUnitName);
  if (jsonResult) return jsonResult;

  const csvResult = tryParseCsv(clean, fallbackName, fallbackUnitName);
  if (csvResult) return csvResult;

  const lines = clean.split(/\r?\n/);
  const units: UnitPack[] = [];
  let currentName = fallbackUnitName;
  let currentWords: WordEntry[] = [];
  let skippedLines = 0;

  const flushUnit = () => {
    if (currentWords.length > 0) {
      const idx = units.length;
      units.push({
        id: `custom-u-${Date.now()}-${idx}`,
        code: makeCode(idx),
        name: currentName,
        words: currentWords,
      });
      currentWords = [];
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const header = isUnitHeaderLine(trimmed);
    if (header !== null) {
      flushUnit();
      currentName = header;
      continue;
    }

    const parsed = splitWordLine(trimmed);
    if (parsed) {
      currentWords.push(parsed);
    } else {
      skippedLines++;
    }
  }
  flushUnit();

  const totalWords = units.reduce((acc, u) => acc + u.words.length, 0);
  return { name: fallbackName, units, totalWords, skippedLines, format: "text" };
}

export function buildWordbookFromParse(parsed: ParseResult, nameOverride?: string): Wordbook {
  const stamp = Date.now();
  const title = (nameOverride ?? parsed.name).trim() || "自定义词库";
  return {
    id: `custom-${stamp}-${Math.floor(Math.random() * 10000)}`,
    name: title,
    description: `自定义导入 · ${parsed.units.length} 个单元 · ${parsed.totalWords} 个单词`,
    builtin: false,
    units: parsed.units.map((u, idx) => ({
      ...u,
      id: `custom-${stamp}-u${idx + 1}`,
      code: u.code || makeCode(idx),
    })),
  };
}
