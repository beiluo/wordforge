import { computed, effect, Picker, Scroll, signal, Text, View } from "nsh";
import { Button, Dialog, Input } from "nsh/base";
import { buildWordbookFromParse, parseWordbookText, SAMPLE_IMPORT_TEXT } from "../data/importer";
import type { Wordbook } from "../types";

export interface ImportDraft {
  seq: number;
  name: string;
  unitName: string;
  text: string;
}

export interface ImportModalProps {
  open: () => boolean;
  draft: () => ImportDraft;
  onClose: () => void;
  onImportWordbook: (book: Wordbook) => void;
}

export function ImportModal(props: ImportModalProps) {
  const bookName = signal("我的自定义词库");
  const unitName = signal("Unit 1");
  const rawText = signal("");
  const statusMsg = signal("");
  const picking = signal(false);

  let lastAppliedSeq = -1;
  effect(() => {
    const d = props.draft();
    if (d.seq !== lastAppliedSeq) {
      lastAppliedSeq = d.seq;
      if (d.name) bookName.set(d.name);
      if (d.unitName) unitName.set(d.unitName);
      if (d.text) rawText.set(d.text);
      statusMsg.set("");
    }
  });

  const parsed = computed(() =>
    parseWordbookText(
      rawText(),
      bookName().trim() || "自定义词库",
      unitName().trim() || "Unit 1"
    )
  );

  const previewWords = computed(() =>
    parsed()
      .units.flatMap((u) => u.words.map((w) => ({ unit: u.name, entry: w })))
      .slice(0, 10)
  );

  const handlePickFiles = async () => {
    if (picking()) return;
    picking.set(true);
    statusMsg.set("");
    try {
      const picked = await Picker.pickFiles({
        multiple: true,
        filters: [{ name: "词库文件 (TXT / CSV / TSV / JSON)", extensions: ["txt", "csv", "tsv", "json"] }],
      });
      if (picked.length === 0) {
        picking.set(false);
        return;
      }

      if (picked.length === 1) {
        const item = picked[0];
        if (!item.file) {
          statusMsg.set(`文件过大或无法读取：${item.name}`);
          picking.set(false);
          return;
        }
        const content = await item.file.text();
        const baseName = item.name.replace(/\.[^.]+$/, "");
        bookName.set(baseName || "导入词库");
        rawText.set(content);
        statusMsg.set(`已读取文件：${item.name}`);
      } else {
        const blocks: string[] = [];
        for (const item of picked) {
          if (!item.file) continue;
          const content = await item.file.text();
          const baseName = item.name.replace(/\.[^.]+$/, "");
          const trimmed = content.replace(/^\uFEFF/, "").trim();
          if (!trimmed) continue;
          if (/^#{1,3}\s+/m.test(trimmed) || /^(?:Unit|Lesson|第[一二三四五六七八九十\d]+单元)/im.test(trimmed)) {
            blocks.push(trimmed);
          } else {
            blocks.push(`# ${baseName}\n${trimmed}`);
          }
        }
        if (blocks.length > 0) {
          bookName.set("批量导入词库");
          rawText.set(blocks.join("\n\n"));
          statusMsg.set(`已合并读取 ${blocks.length} 个词库文件`);
        }
      }
    } catch (err) {
      statusMsg.set(`读取文件失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      picking.set(false);
    }
  };

  const handleConfirm = () => {
    const res = parsed();
    if (res.totalWords === 0) {
      statusMsg.set("未识别到有效英文单词，请检查格式或点击“填入四年级示例”。");
      return;
    }
    const newBook = buildWordbookFromParse(res, bookName());
    props.onImportWordbook(newBook);
    statusMsg.set("");
    props.onClose();
  };

  return (
    <Dialog
      testID="import-modal"
      open={props.open()}
      animation="fade"
      onOpenChange={({ open }) => {
        if (!open) props.onClose();
      }}
      backdropStyle={{ backgroundColor: "rgba(16, 12, 10, 0.55)", backdropFilter: "blur(4px)" }}
      style={{
        margin: "auto",
        width: 840,
        maxWidth: "92%",
        maxHeight: "90%",
        backgroundColor: "#FBF6EF",
        borderRadius: 14,
        borderWidth: 1,
        borderColor: "rgba(40, 26, 14, 0.08)",
        padding: 22,
        gap: 12,
        boxShadow: "0 24px 64px rgba(18, 10, 4, 0.38)",
      }}
    >
      {/* Header */}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <View style={{ gap: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
            <View style={{ width: 18, height: 2, borderRadius: 1, backgroundColor: "#FF5520" }} />
            <Text style={{ fontSize: 10.5, fontWeight: "800", letterSpacing: 1.8, color: "#F04A16" }}>
              IMPORT · 导入
            </Text>
          </View>
          <Text
            style={{
              fontSize: 22,
              fontWeight: "900",
              color: "#161413",
              fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif',
            }}
          >
            导入自定义单词 · IMPORT WORDBOOK
          </Text>
          <Text style={{ fontSize: 12, color: "#7A6E62", fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif' }}>
            支持 .txt / .csv / .tsv / .json，支持直接拖拽文件到窗口或批量多选单元文件
          </Text>
        </View>
        <Button
          testID="btn-close-import"
          onPress={() => props.onClose()}
          style={{
            paddingHorizontal: 13,
            paddingVertical: 8,
            borderRadius: 7,
            backgroundColor: "rgba(255, 255, 255, 0.7)",
            borderWidth: 1,
            borderColor: "rgba(40, 26, 14, 0.1)",
          }}
          hoverStyle={{ backgroundColor: "rgba(255, 255, 255, 0.96)" }}
        >
          <Text style={{ fontSize: 13, fontWeight: "700", color: "#2D2926" }}>关闭</Text>
        </Button>
      </View>

      {/* Quick Actions */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Button
          testID="btn-pick-files"
          onPress={handlePickFiles}
          disabled={picking()}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: 7,
            backgroundColor: "#1D1B19",
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.14)",
          }}
          hoverStyle={{ backgroundColor: "#2A2725" }}
        >
          <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
            {picking() ? "正在读取..." : "选择文件 (.txt / .csv / .json)"}
          </Text>
        </Button>

        <Button
          testID="btn-fill-sample"
          onPress={() => {
            bookName.set("人教四年级自定义示例");
            unitName.set("Unit 1 My classroom");
            rawText.set(SAMPLE_IMPORT_TEXT);
            statusMsg.set("已填入人教四年级上册 Unit 1–2 示例格式");
          }}
          style={{
            paddingHorizontal: 13,
            paddingVertical: 8,
            borderRadius: 7,
            backgroundColor: "rgba(255, 255, 255, 0.7)",
            borderWidth: 1,
            borderColor: "rgba(40, 26, 14, 0.1)",
          }}
          hoverStyle={{ backgroundColor: "#FFFFFF" }}
        >
          <Text style={{ fontSize: 12, fontWeight: "700", color: "#2D2926" }}>填入四年级示例</Text>
        </Button>

        <Button
          testID="btn-clear-import"
          onPress={() => {
            rawText.set("");
            statusMsg.set("");
          }}
          style={{
            paddingHorizontal: 11,
            paddingVertical: 8,
            borderRadius: 7,
            backgroundColor: "transparent",
          }}
          hoverStyle={{ backgroundColor: "rgba(40, 26, 14, 0.06)" }}
        >
          <Text style={{ fontSize: 12, fontWeight: "700", color: "#6B6157" }}>清空</Text>
        </Button>
      </View>

      {/* Book & Unit Names */}
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 2, gap: 4 }}>
          <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#5C534B" }}>词库名称</Text>
          <Input
            testID="input-wordbook-name"
            value={bookName()}
            onChange={({ value }) => bookName.set(value)}
            placeholder="例如：人教版四年级上册单元拓展"
            style={{
              fontSize: 14,
              paddingHorizontal: 11,
              paddingVertical: 8,
              borderRadius: 7,
              backgroundColor: "#FFFFFF",
              borderWidth: 1,
              borderColor: "rgba(40, 26, 14, 0.12)",
              color: "#161413",
            }}
          />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#5C534B" }}>默认单元名（无标题行时）</Text>
          <Input
            testID="input-unit-name"
            value={unitName()}
            onChange={({ value }) => unitName.set(value)}
            placeholder="Unit 1"
            style={{
              fontSize: 14,
              paddingHorizontal: 11,
              paddingVertical: 8,
              borderRadius: 7,
              backgroundColor: "#FFFFFF",
              borderWidth: 1,
              borderColor: "rgba(40, 26, 14, 0.12)",
              color: "#161413",
            }}
          />
        </View>
      </View>

      {/* Multiline Editor */}
      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#5C534B", fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif' }}>
          单词内容（支持 # Unit 1 分单元；每行支持 classroom | /ˈklɑːsruːm/ | 教室 或 classroom 教室 或 CSV）
        </Text>
        <Input
          testID="input-wordbook-text"
          multiline
          value={rawText()}
          onChange={({ value }) => rawText.set(value)}
          placeholder={"# Unit 1 My classroom\nclassroom | 教室\nwindow | 窗户\nteacher's desk | 讲台"}
          style={{
            height: 168,
            fontSize: 13,
            padding: 11,
            borderRadius: 8,
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: "rgba(40, 26, 14, 0.12)",
            color: "#161413",
            lineHeight: 21,
            fontFamily: '"Cascadia Mono", "Consolas", "Microsoft YaHei UI", monospace',
          }}
        />
      </View>

      {/* Live Preview */}
      <View
        style={{
          borderRadius: 10,
          backgroundColor: "#1B1917",
          borderWidth: 1,
          borderColor: "rgba(255, 255, 255, 0.08)",
          boxShadow: "0 6px 18px rgba(24, 14, 8, 0.18)",
          paddingHorizontal: 13,
          paddingVertical: 11,
          gap: 9,
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 13, fontWeight: "800", color: "#FBF4EB" }}>
            实时解析：{parsed().units.length} 个单元 · {parsed().totalWords} 个单词
          </Text>
          <If when={parsed().skippedLines > 0}>
            <Text style={{ fontSize: 11, color: "#FFB594", fontWeight: "700" }}>
              跳过 {parsed().skippedLines} 行无效内容
            </Text>
          </If>
        </View>

        <Scroll style={{ maxHeight: 98 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            <If
              when={previewWords().length > 0}
              else={
                <Text style={{ fontSize: 12, color: "#A99C8E", fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif' }}>
                  等待输入或选择文件…（可直接把 .txt / .csv / .json 拖拽到主窗口）
                </Text>
              }
            >
              <Each of={previewWords()}>
                {(item) => (
                  <View
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 5,
                      backgroundColor: "rgba(255, 255, 255, 0.06)",
                      borderWidth: 1,
                      borderColor: "rgba(255, 255, 255, 0.1)",
                    }}
                  >
                    <Text style={{ fontSize: 12, color: "#F6EFE6", fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif' }}>
                      <Text style={{ fontSize: 12, color: "#FF9A6B", fontWeight: "800" }}>[{item().unit}] </Text>
                      {item().entry.en}
                      {item().entry.phonetic ? ` ${item().entry.phonetic}` : ""}
                      {item().entry.zh ? ` · ${item().entry.zh}` : ""}
                    </Text>
                  </View>
                )}
              </Each>
            </If>
          </View>
        </Scroll>
      </View>

      {/* Footer Status & Confirm */}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ fontSize: 12, fontWeight: "600", color: "#B82514", flex: 1 }}>
          {statusMsg()}
        </Text>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button
            onPress={() => props.onClose()}
            style={{
              paddingHorizontal: 15,
              paddingVertical: 9,
              borderRadius: 7,
              backgroundColor: "rgba(255, 255, 255, 0.7)",
              borderWidth: 1,
              borderColor: "rgba(40, 26, 14, 0.1)",
            }}
            hoverStyle={{ backgroundColor: "#FFFFFF" }}
          >
            <Text style={{ fontSize: 13, fontWeight: "700", color: "#2D2926" }}>取消</Text>
          </Button>
          <Button
            testID="btn-confirm-import"
            onPress={handleConfirm}
            style={{
              paddingHorizontal: 18,
              paddingVertical: 9,
              borderRadius: 7,
              backgroundColor: parsed().totalWords > 0 ? "#EE4B1B" : "#C9BFB2",
              boxShadow:
                parsed().totalWords > 0 ? "0 3px 10px rgba(238, 75, 27, 0.22)" : undefined,
            }}
            hoverStyle={{ backgroundColor: parsed().totalWords > 0 ? "#DA4215" : "#C9BFB2" }}
          >
            <Text style={{ fontSize: 13, fontWeight: "800", color: "#FFFFFF" }}>
              导入并开始练习
            </Text>
          </Button>
        </View>
      </View>
    </Dialog>
  );
}
