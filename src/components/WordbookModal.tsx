import { Scroll, signal, Text, View } from "nsh";
import { Button, Dialog } from "nsh/base";
import type { UnitPack, UnitRecord, Wordbook } from "../types";

export interface WordbookModalProps {
  open: () => boolean;
  wordbooks: () => Wordbook[];
  activeWordbookId: () => string;
  activeUnitId: () => string;
  records: () => Record<string, UnitRecord>;
  shuffle: () => boolean;
  simplePunctuation: () => boolean;
  onClose: () => void;
  onSelectUnit: (wordbookId: string, unitId: string) => void;
  onOpenImport: () => void;
  onDeleteWordbook: (wordbookId: string) => void;
  onToggleShuffle: () => void;
  onToggleSimplePunctuation: () => void;
}

export function WordbookModal(props: WordbookModalProps) {
  const tabId = signal<string | null>(null);
  const expandedUnitId = signal<string | null>(null);

  const selectedBook = (): Wordbook | undefined => {
    const books = props.wordbooks();
    const wanted = tabId() ?? props.activeWordbookId();
    return books.find((b) => b.id === wanted) ?? books.find((b) => b.id === props.activeWordbookId()) ?? books[0];
  };

  const renderStars = (stars: number) => {
    const out: string[] = [];
    for (let i = 1; i <= 3; i++) {
      out.push(i <= stars ? "★" : "☆");
    }
    return out.join("");
  };

  return (
    <Dialog
      testID="wordbook-modal"
      open={props.open()}
      animation="fade"
      onOpenChange={({ open }) => {
        if (!open) {
          tabId.set(null);
          expandedUnitId.set(null);
          props.onClose();
        }
      }}
      backdropStyle={{ backgroundColor: "rgba(16, 12, 10, 0.55)", backdropFilter: "blur(4px)" }}
      style={{
        margin: "auto",
        width: 880,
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
      {/* Modal Header */}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <View style={{ gap: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
            <View style={{ width: 18, height: 2, borderRadius: 1, backgroundColor: "#FF5520" }} />
            <Text style={{ fontSize: 10.5, fontWeight: "800", letterSpacing: 1.8, color: "#F04A16" }}>
              LIBRARY · 词库
            </Text>
          </View>
          <Text
            style={{
              fontSize: 22,
              fontWeight: "900",
              color: "#161413",
              fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif',
              letterSpacing: 0.2,
            }}
          >
            词库与单元选择 · WORDBOOKS
          </Text>
          <Text style={{ fontSize: 12, color: "#7A6E62", fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif' }}>
            内置人教精通版四年级上/下册（2025 新版）、人教版 PEP 旧版四年级上/下册与经典模式，支持导入任意自定义单元单词
          </Text>
        </View>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Button
            testID="btn-modal-import"
            onPress={() => {
              props.onClose();
              props.onOpenImport();
            }}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 7,
              backgroundColor: "#EE4B1B",
              boxShadow: "0 3px 10px rgba(238, 75, 27, 0.24)",
            }}
            hoverStyle={{ backgroundColor: "#DA4215" }}
          >
            <Text style={{ fontSize: 13, fontWeight: "800", color: "#FFFFFF" }}>+ 导入自定义词库</Text>
          </Button>
          <Button
            testID="btn-close-wordbooks"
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
      </View>

      {/* Wordbook Tabs */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Each of={props.wordbooks()} key={(b) => b.id}>
          {(book) => {
            const isSelected = () => selectedBook()?.id === book().id;
            return (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Button
                  testID={`wordbook-tab-${book().id}`}
                  onPress={() => {
                    tabId.set(book().id);
                    expandedUnitId.set(null);
                  }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 6,
                    backgroundColor: isSelected() ? "#1D1B19" : "rgba(255, 255, 255, 0.7)",
                    borderWidth: 1,
                    borderColor: isSelected() ? "#1D1B19" : "rgba(40, 26, 14, 0.1)",
                  }}
                  hoverStyle={{ opacity: 0.88 }}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "700",
                      color: isSelected() ? "#F8F4EE" : "#2D2926",
                      fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif',
                    }}
                  >
                    {book().name}
                  </Text>
                </Button>
                <If when={!book().builtin}>
                  <Button
                    testID={`delete-wordbook-${book().id}`}
                    onPress={() => props.onDeleteWordbook(book().id)}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 6,
                      borderRadius: 5,
                      backgroundColor: "rgba(210, 46, 28, 0.08)",
                      borderWidth: 1,
                      borderColor: "rgba(210, 46, 28, 0.2)",
                    }}
                    hoverStyle={{ backgroundColor: "rgba(210, 46, 28, 0.22)" }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: "#B82514" }}>删</Text>
                  </Button>
                </If>
              </View>
            );
          }}
        </Each>
      </View>

      {/* Study Options Bar */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: 12,
          paddingVertical: 7,
          borderRadius: 8,
          backgroundColor: "rgba(255, 255, 255, 0.55)",
          borderWidth: 1,
          borderColor: "rgba(40, 26, 14, 0.08)",
        }}
      >
        <Text style={{ fontSize: 12, color: "#6B6157", flex: 1, fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif' }}>
          {selectedBook()?.description ?? ""}
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button
            testID="btn-toggle-shuffle"
            onPress={() => props.onToggleShuffle()}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 6,
              backgroundColor: props.shuffle() ? "#EE4B1B" : "#FFFFFF",
              borderWidth: 1,
              borderColor: props.shuffle() ? "#EE4B1B" : "rgba(40, 26, 14, 0.14)",
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: props.shuffle() ? "#FFFFFF" : "#2D2926" }}>
              {props.shuffle() ? "乱序出题: 开" : "顺序出题"}
            </Text>
          </Button>
          <Button
            testID="btn-toggle-punctuation"
            onPress={() => props.onToggleSimplePunctuation()}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 6,
              backgroundColor: props.simplePunctuation() ? "#1D1B19" : "#FFFFFF",
              borderWidth: 1,
              borderColor: props.simplePunctuation() ? "#1D1B19" : "rgba(40, 26, 14, 0.14)",
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: props.simplePunctuation() ? "#FFFFFF" : "#2D2926",
              }}
            >
              {props.simplePunctuation() ? "跳过撇号/连字符" : "严格标点模式"}
            </Text>
          </Button>
        </View>
      </View>

      {/* Unit List */}
      <Scroll style={{ maxHeight: 430 }}>
        <View style={{ gap: 10, paddingBottom: 8 }}>
        <Each of={selectedBook()?.units ?? []} key={(u) => u.id}>
          {(unit: () => UnitPack) => {
            const isCurrent = () => unit().id === props.activeUnitId();
            const isExpanded = () => expandedUnitId() === unit().id;
            const rec = () => props.records()[unit().id];
            const previewSlice = () =>
              unit()
                .words.slice(0, 6)
                .map((w) => (w.zh ? `${w.en} ${w.zh}` : w.en))
                .join("  ·  ");

            return (
              <View
                style={{
                  borderRadius: 10,
                  backgroundColor: isCurrent() ? "#FFFCF8" : "rgba(255, 255, 255, 0.75)",
                  borderWidth: isCurrent() ? 1.5 : 1,
                  borderColor: isCurrent() ? "#EE4B1B" : "rgba(40, 26, 14, 0.09)",
                  padding: 13,
                  gap: 10,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 8,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: isCurrent() ? "#EE4B1B" : "#EFE7DC",
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 18,
                          fontWeight: "900",
                          color: isCurrent() ? "#FFFFFF" : "#201B18",
                          fontVariant: ["tabular-nums"],
                          lineHeight: 21,
                        }}
                      >
                        {unit().code}
                      </Text>
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                        <Text style={{ fontSize: 15.5, fontWeight: "800", color: "#181615" }}>
                          {unit().name}
                        </Text>
                        <If when={Boolean(unit().subtitle)}>
                          <Text style={{ fontSize: 12, color: "#8A7D70", fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif' }}>
                            {unit().subtitle}
                          </Text>
                        </If>
                      </View>

                      <Text style={{ fontSize: 12, color: "#7A6E62", numberOfLines: 1, fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif' }}>
                        {unit().words.length} 词  ·  {previewSlice()}
                      </Text>

                      <If when={Boolean(rec())}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          <Text style={{ fontSize: 12.5, fontWeight: "800", color: "#EE4B1B" }}>
                            {renderStars(rec()?.stars ?? 0)}
                          </Text>
                          <Text style={{ fontSize: 11, fontWeight: "700", color: "#6B6157" }}>
                            最佳 {rec()?.bestWpm ?? 0} WPM · {rec()?.bestAccuracy ?? 0}% · {rec()?.bestScore ?? 0} 分
                          </Text>
                        </View>
                      </If>
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Button
                      onPress={() =>
                        expandedUnitId.set(isExpanded() ? null : unit().id)
                      }
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 6,
                        backgroundColor: "rgba(255, 255, 255, 0.86)",
                        borderWidth: 1,
                        borderColor: "rgba(40, 26, 14, 0.1)",
                      }}
                      hoverStyle={{ backgroundColor: "#FFFFFF" }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#2D2926" }}>
                        {isExpanded() ? "收起单词" : "单词表"}
                      </Text>
                    </Button>
                    <Button
                      testID={`start-unit-${unit().id}`}
                      onPress={() => {
                        const bk = selectedBook();
                        if (bk) {
                          props.onSelectUnit(bk.id, unit().id);
                          props.onClose();
                        }
                      }}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 7,
                        borderRadius: 6,
                        backgroundColor: isCurrent() ? "#EE4B1B" : "#1D1B19",
                        boxShadow: isCurrent() ? "0 2px 8px rgba(238, 75, 27, 0.22)" : undefined,
                      }}
                      hoverStyle={{ opacity: 0.88 }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                        {isCurrent() ? "重新练习" : "开始练习"}
                      </Text>
                    </Button>
                  </View>
                </View>

                <If when={isExpanded()}>
                  <View
                    style={{
                      flexDirection: "row",
                      flexWrap: "wrap",
                      gap: 6,
                      paddingTop: 8,
                      borderTopWidth: 1,
                      borderTopColor: "#ECE3D7",
                    }}
                  >
                    <Each of={unit().words}>
                      {(w) => (
                        <View
                          style={{
                            paddingHorizontal: 9,
                            paddingVertical: 4,
                            borderRadius: 5,
                            backgroundColor: "#FFFFFF",
                            borderWidth: 1,
                            borderColor: "rgba(40, 26, 14, 0.09)",
                          }}
                        >
                          <Text style={{ fontSize: 12, color: "#1E1C1A", fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif' }}>
                            {w().en} {w().phonetic ? `${w().phonetic} ` : ""}
                            {w().zh ? `· ${w().zh}` : ""}
                          </Text>
                        </View>
                      )}
                    </Each>
                  </View>
                </If>
              </View>
            );
          }}
        </Each>
        </View>
      </Scroll>
    </Dialog>
  );
}
