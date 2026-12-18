import { describe, expect, open, test } from "nsh/test";
import { parseWordbookText } from "./src/data/importer";
import type { Wordbook } from "./src/types";

describe("Wordbook importer parser", () => {
  test("parses multi-unit PEP Grade 4 text with phonetics and phrases", () => {
    const raw = `
# Unit 1 My classroom
classroom | /ˈklɑːsruːm/ | 教室
teacher's desk | /ˈtiːtʃəz desk/ | 讲台
living room 客厅

# Unit 2 My schoolbag
1. schoolbag - 书包
2. English book : 英语书
`;
    const res = parseWordbookText(raw, "人教四上");
    expect(res.units.length).toBe(2);
    expect(res.totalWords).toBe(5);
    expect(res.units[0].name).toBe("Unit 1 My classroom");
    expect(res.units[0].words[0]).toEqual({
      en: "classroom",
      phonetic: "/ˈklɑːsruːm/",
      zh: "教室",
    });
    expect(res.units[0].words[1].en).toBe("teacher's desk");
    expect(res.units[0].words[1].zh).toBe("讲台");
    expect(res.units[0].words[2]).toEqual({
      en: "living room",
      zh: "客厅",
      phonetic: undefined,
    });
    expect(res.units[1].words[1]).toEqual({
      en: "English book",
      zh: "英语书",
      phonetic: undefined,
    });
  });

  test("parses UTF-8 BOM CSV with quoted fields and unit column", () => {
    const csv = `\uFEFFunit,english,chinese,phonetic
Unit 3 My friends,strong,"强壮的, 有力的",/strɒŋ/
Unit 4 My home,fridge,冰箱,/frɪdʒ/`;
    const res = parseWordbookText(csv, "PEP CSV");
    expect(res.format).toBe("csv");
    expect(res.units.length).toBe(2);
    expect(res.units[0].name).toBe("Unit 3 My friends");
    expect(res.units[0].words[0].zh).toBe("强壮的, 有力的");
    expect(res.units[1].words[0].en).toBe("fridge");
  });

  test("parses JSON wordbook", () => {
    const json = JSON.stringify({
      name: "JSON 单元测试",
      units: [
        {
          code: "01",
          name: "Unit 1",
          words: [{ en: "apple", zh: "苹果", phonetic: "/ˈæpl/" }],
        },
      ],
    });
    const res = parseWordbookText(json);
    expect(res.format).toBe("json");
    expect(res.name).toBe("JSON 单元测试");
    expect(res.units[0].words[0].zh).toBe("苹果");
  });
});

describe("Hot Keys desktop app", () => {
  test("launches with Jingtong Grade 4 Unit 1 and bilingual display", async () => {
    const app = await open("./App.tsx", {
      platform: "windows",
      width: 1220,
      height: 760,
    });
    const texts = app.texts();
    expect(texts).toContain("01");
    expect(texts).toContain("SPORTS");
    expect(texts).toContain("跳");
    expect(texts).toContain("00000");
  });

  test("types a word via hardware keyboard and advances to next word", async () => {
    const app = await open("./App.tsx", {
      platform: "windows",
      width: 1220,
      height: 760,
    });

    for (const ch of "jump") {
      await app.keyboard.press(ch);
    }

    const texts = app.texts();
    expect(texts).toContain("x4");
    expect(texts).toContain("绳");
    expect(texts).not.toContain("00000");
  });

  test("cycles bilingual display modes via HUD button", async () => {
    const app = await open("./App.tsx", {
      platform: "windows",
      width: 1220,
      height: 760,
    });

    expect(app.texts()).toContain("中英辅助");
    await app.press("id:btn-bilingual-mode");
    expect(app.texts()).toContain("默写挑战");
    await app.press("id:btn-bilingual-mode");
    expect(app.texts()).toContain("纯英沉浸");
    await app.press("id:btn-bilingual-mode");
    expect(app.texts()).toContain("错显中文");
    await app.press("id:btn-bilingual-mode");
    expect(app.texts()).toContain("中英辅助");
  });

  test("imports custom words via modal, plays them, and shows CLEARED summary", async () => {
    const app = await open("./App.tsx", {
      platform: "windows",
      width: 1220,
      height: 760,
    });

    await app.press("id:btn-import");
    await app.clear("id:input-wordbook-name");
    await app.type("id:input-wordbook-name", "四年级自测词库");
    await app.clear("id:input-wordbook-text");
    await app.type("id:input-wordbook-text", "apple | 苹果\nbook | 书");
    await app.press("id:btn-confirm-import");

    expect(app.texts()).toContain("苹果");

    for (const ch of "apple") {
      await app.keyboard.press(ch);
    }
    expect(app.texts()).toContain("书");

    for (const ch of "book") {
      await app.keyboard.press(ch);
    }

    await app.waitFor("id:cleared-overlay");
    const texts = app.texts();
    expect(texts).toContain("CLEARED");
    expect(texts).toContain("WORDS PER MINUTE");
    expect(texts).toContain("ACCURACY");
  });

  test("imports custom wordbook via Picker.pickFiles", async () => {
    const app = await open("./App.tsx", {
      platform: "windows",
      width: 1220,
      height: 760,
    });

    app.onPick(() => [
      {
        name: "pep4-custom.txt",
        type: "text/plain",
        data: new TextEncoder().encode("# Unit 1 Custom\nnotebook | 笔记本"),
      },
    ]);

    await app.press("id:btn-import");
    await app.press("id:btn-pick-files");
    await app.press("id:btn-confirm-import");

    expect(app.texts()).toContain("笔记本");
  });

  test("pressing Space on the CLEARED screen moves to the next unit", async () => {
    const book: Wordbook = {
      id: "space-next-book",
      name: "空格下一单元测试",
      builtin: false,
      units: [
        {
          id: "sn-u1",
          code: "01",
          name: "Unit One",
          words: [{ en: "apple", zh: "苹果" }],
        },
        {
          id: "sn-u2",
          code: "02",
          name: "Unit Two",
          words: [{ en: "banana", zh: "香蕉" }],
        },
      ],
    };

    const app = await open("./App.tsx", {
      platform: "windows",
      width: 1220,
      height: 760,
      storage: {
        "hotkeys:customWordbooks": JSON.stringify([book]),
        "hotkeys:settings": JSON.stringify({
          activeWordbookId: "space-next-book",
          activeUnitId: "sn-u1",
        }),
      },
    });

    for (const ch of "apple") {
      await app.keyboard.press(ch);
    }
    await app.waitFor("id:cleared-overlay");
    expect(app.texts()).toContain("CLEARED");

    await app.keyboard.press("space");
    await app.waitFor("id:cleared-overlay", { state: "gone" });
    const texts = app.texts();
    expect(texts).toContain("02");
    expect(texts).toContain("UNIT TWO");
    expect(texts).toContain("香蕉");
  });

  test("loads persisted custom wordbook from storage", async () => {
    const savedBook: Wordbook = {
      id: "saved-custom-1",
      name: "我的期末复习词库",
      builtin: false,
      units: [
        {
          id: "saved-u1",
          code: "01",
          name: "Review Unit",
          words: [{ en: "panda", zh: "熊猫" }],
        },
      ],
    };

    const app = await open("./App.tsx", {
      platform: "windows",
      width: 1220,
      height: 760,
      storage: {
        "hotkeys:customWordbooks": JSON.stringify([savedBook]),
      },
    });

    await app.press("id:btn-wordbooks");
    expect(app.texts()).toContain("我的期末复习词库");
  });

  test("opens Jingtong Grade 4 Down wordbook units and types the first word", async () => {
    const app = await open("./App.tsx", {
      platform: "windows",
      width: 1220,
      height: 760,
      storage: {
        "hotkeys:settings": JSON.stringify({
          activeWordbookId: "jt-grade4-down",
          activeUnitId: "jt4d-u1",
        }),
      },
    });
    expect(app.texts()).toContain("TRANSPORT");
    expect(app.texts()).toContain("（表示方式）");

    for (const ch of "by") {
      await app.keyboard.press(ch);
    }
    const texts = app.texts();
    expect(texts).toContain("x2");
    expect(texts).toContain("小汽车；轿车");
  });
});
