import { Text, View } from "nsh";
import { Button } from "nsh/base";
import type { BilingualMode, CaseMode } from "../types";
import type { HudSnapshot } from "../game/engine";

export interface GameHudProps {
  hud: () => HudSnapshot;
  darkTheme: () => boolean;
  /** Reference-window scale factor (1 at 1220 × 760; larger windows scale the HUD up too). */
  uiScale?: () => number;
  wordbookName: () => string;
  bilingualMode: () => BilingualMode;
  caseMode: () => CaseMode;
  muted: () => boolean;
  onOpenWordbooks: () => void;
  onOpenImport: () => void;
  onCycleBilingual: () => void;
  onToggleCase: () => void;
  onToggleMute: () => void;
  onPeekHint: () => void;
}

const MODE_LABELS: Record<BilingualMode, string> = {
  both: "中英辅助",
  dictation: "默写挑战",
  "en-only": "纯英沉浸",
  "hint-on-miss": "错显中文",
};

const SEGMENT_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const CN_FONT = '"Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif';
const EN_FONT = '"Segoe UI", "Arial Black", "Impact", sans-serif';
const ACCENT = "#E5351A";
const TITLE_BAR_HEIGHT = 38;

export function GameHud(props: GameHudProps) {
  const us = () => (props.uiScale ? props.uiScale() : 1);

  // Cream type on the dark stage; warm ink on the paper / on-fire stages.
  const lightStage = () => props.darkTheme() && props.hud().feverBlend < 0.5;
  const fg = () => (lightStage() ? "#F5EFE8" : "#171310");
  const fgSoft = () => (lightStage() ? "rgba(245, 239, 232, 0.6)" : "rgba(23, 19, 16, 0.56)");
  const hairline = () => (lightStage() ? "rgba(255, 244, 234, 0.24)" : "rgba(40, 26, 14, 0.16)");
  const chipBg = () => (lightStage() ? "rgba(255, 255, 255, 0.09)" : "rgba(255, 252, 246, 0.55)");
  const hoverBg = () => (lightStage() ? "rgba(255, 255, 255, 0.12)" : "rgba(40, 26, 14, 0.07)");
  const zhAccent = () => (lightStage() ? "#FFB594" : "#BE360E");

  const filledSegments = () => {
    const snap = props.hud();
    if (snap.totalWords <= 0) return 0;
    return Math.min(10, Math.round((snap.wordIndex / snap.totalWords) * 10));
  };

  const wordDisplayForQueue = (raw: string) =>
    props.caseMode() === "upper" ? raw.toUpperCase() : raw;

  const paddedScore = () => String(props.hud().score).padStart(5, "0");

  const expectingSpace = (): boolean => {
    const snap = props.hud();
    if (snap.phase !== "playing" || !snap.currentWord) return false;
    return Array.from(snap.currentWord.en)[snap.charIndex] === " ";
  };

  const auxText = (): { show: boolean; enText: string; phonetic: string; zhText: string; isFlash: boolean } => {
    const snap = props.hud();
    const mode = props.bilingualMode();
    const word = snap.currentWord;
    if (!word) return { show: false, enText: "", phonetic: "", zhText: "", isFlash: false };

    if (mode === "both") {
      return {
        show: true,
        enText: word.en,
        phonetic: word.phonetic ?? "",
        zhText: word.zh,
        isFlash: false,
      };
    }
    if (mode === "dictation") {
      return {
        show: true,
        enText: "",
        phonetic: word.phonetic ?? "",
        zhText: word.zh || "（无中文释义）",
        isFlash: false,
      };
    }
    if (mode === "hint-on-miss") {
      if (snap.wordMistyped) {
        return {
          show: true,
          enText: word.en,
          phonetic: word.phonetic ?? "",
          zhText: word.zh,
          isFlash: false,
        };
      }
      return { show: false, enText: "", phonetic: "", zhText: "", isFlash: false };
    }
    // en-only: flash previous word's Chinese briefly after clearing
    if (snap.recentClearedWord && snap.recentClearedTimer > 0) {
      return {
        show: true,
        enText: snap.recentClearedWord.en,
        phonetic: snap.recentClearedWord.phonetic ?? "",
        zhText: snap.recentClearedWord.zh,
        isFlash: true,
      };
    }
    return { show: false, enText: "", phonetic: "", zhText: "", isFlash: false };
  };

  const isCaps = () => props.caseMode() === "upper";
  const isDictation = () => props.bilingualMode() === "dictation";

  const toolbarButton = () => ({
    paddingHorizontal: 9 * us(),
    paddingVertical: 5 * us(),
    borderRadius: 4 * us(),
    backgroundColor: "transparent",
  });

  return (
    <If when={props.hud().phase === "playing"}>
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          paddingHorizontal: 26 * us(),
          paddingTop: TITLE_BAR_HEIGHT + 18 * us(),
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "flex-start",
          pointerEvents: "box-none",
        }}
      >
        {/* ---------------- Top-Left: unit + level readout ---------------- */}
        <View style={{ gap: 10 * us(), minWidth: 280 * us(), pointerEvents: "box-none", alignItems: "flex-start" }}>
          <Button
            testID="btn-unit-header"
            onPress={() => props.onOpenWordbooks()}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12 * us(),
              padding: 0,
              backgroundColor: "transparent",
            }}
            hoverStyle={{ opacity: 0.78 }}
          >
            <Text
              style={{
                fontSize: 34 * us(),
                fontWeight: "900",
                color: fg(),
                fontFamily: EN_FONT,
                fontVariant: ["tabular-nums"],
                letterSpacing: -0.6 * us(),
                lineHeight: 36 * us(),
              }}
            >
              {props.hud().unitCode}
            </Text>
            <View style={{ gap: 4 * us() }}>
              <Text
                style={{
                  fontSize: 12 * us(),
                  fontWeight: "800",
                  color: fg(),
                  letterSpacing: 1.3 * us(),
                  lineHeight: 15 * us(),
                }}
              >
                {props.hud().unitName.toUpperCase()}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 * us() }}>
                <View style={{ width: 5 * us(), height: 5 * us(), backgroundColor: ACCENT }} />
                <Text
                  style={{
                    fontSize: 10.5 * us(),
                    fontWeight: "600",
                    color: fgSoft(),
                    fontFamily: CN_FONT,
                  }}
                >
                  {props.wordbookName()}
                </Text>
              </View>
            </View>
            <Text style={{ fontSize: 12 * us(), fontWeight: "700", color: fgSoft(), marginLeft: 2 * us() }}>⌄</Text>
          </Button>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 9 * us() }}>
            <Text style={{ fontSize: 9 * us(), fontWeight: "800", letterSpacing: 1.7 * us(), color: fgSoft() }}>
              LEVEL
            </Text>
            <View style={{ flexDirection: "row", gap: 3 * us(), alignItems: "center" }}>
              {SEGMENT_INDICES.map((idx) => (
                <View
                  style={{
                    width: 8 * us(),
                    height: 8 * us(),
                    borderRadius: 2 * us(),
                    backgroundColor: idx < filledSegments() ? ACCENT : "transparent",
                    borderWidth: 1,
                    borderColor: idx < filledSegments() ? ACCENT : hairline(),
                  }}
                />
              ))}
            </View>
            <Text
              style={{
                fontSize: 10.5 * us(),
                fontWeight: "800",
                color: fgSoft(),
                fontVariant: ["tabular-nums"],
                marginLeft: 2 * us(),
              }}
            >
              {props.hud().wordIndex + 1}/{Math.max(1, props.hud().totalWords)}
            </Text>
          </View>
        </View>

        {/* ---------------- Top-Center: queue + auxiliary line ---------------- */}
        <View
          style={{
            alignItems: "center",
            gap: 5 * us(),
            minWidth: 280 * us(),
            maxWidth: 440 * us(),
            pointerEvents: "box-none",
          }}
        >
          <View style={{ minHeight: 48 * us(), alignItems: "center", justifyContent: "flex-end", gap: 1 * us() }}>
            <If when={props.hud().upcomingWords.length === 2}>
              <Text
                style={{
                  fontSize: 13 * us(),
                  fontWeight: "800",
                  color: fgSoft(),
                  letterSpacing: 0.7 * us(),
                  opacity: 0.62,
                }}
              >
                {isDictation()
                  ? props.hud().upcomingWords[0]?.zh || "..."
                  : wordDisplayForQueue(props.hud().upcomingWords[0]?.en ?? "")}
              </Text>
            </If>
            <If when={props.hud().upcomingWords.length >= 1}>
              <Text
                style={{
                  fontSize: 22 * us(),
                  fontWeight: "900",
                  color: fg(),
                  letterSpacing: 0.6 * us(),
                  lineHeight: 26 * us(),
                }}
              >
                {(() => {
                  const list = props.hud().upcomingWords;
                  const next = list[list.length - 1];
                  if (!next) return "";
                  return isDictation()
                    ? next.zh || "..."
                    : wordDisplayForQueue(next.en);
                })()}
              </Text>
            </If>
          </View>

          <If when={auxText().show}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8 * us(),
                paddingHorizontal: 10 * us(),
                paddingVertical: 4 * us(),
                borderRadius: 5 * us(),
                backgroundColor: chipBg(),
                borderWidth: 1,
                borderColor: auxText().isFlash ? ACCENT : hairline(),
                marginTop: 2 * us(),
              }}
            >
              <View style={{ width: 4 * us(), height: 4 * us(), backgroundColor: ACCENT }} />
              <If when={Boolean(auxText().enText)}>
                <Text style={{ fontSize: 13 * us(), fontWeight: "700", color: fg() }}>
                  {auxText().enText}
                </Text>
              </If>
              <If when={Boolean(auxText().phonetic)}>
                <Text style={{ fontSize: 12 * us(), fontWeight: "500", color: fgSoft() }}>
                  {auxText().phonetic}
                </Text>
              </If>
              <If when={Boolean(auxText().zhText)}>
                <Text
                  style={{
                    fontSize: (isDictation() ? 17 : 14.5) * us(),
                    fontWeight: isDictation() ? "800" : "700",
                    color: isDictation() ? ACCENT : zhAccent(),
                    fontFamily: CN_FONT,
                  }}
                >
                  {auxText().zhText}
                </Text>
              </If>
              <If when={expectingSpace()}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4 * us(),
                    paddingHorizontal: 6 * us(),
                    paddingVertical: 1.5 * us(),
                    borderRadius: 3 * us(),
                    backgroundColor: "rgba(229, 53, 26, 0.12)",
                    borderWidth: 1,
                    borderColor: "rgba(229, 53, 26, 0.36)",
                    marginLeft: 2 * us(),
                  }}
                >
                  <Text
                    style={{
                      fontSize: 10 * us(),
                      fontWeight: "800",
                      letterSpacing: 0.8 * us(),
                      color: ACCENT,
                    }}
                  >
                    SPACE
                  </Text>
                  <Text
                    style={{
                      fontSize: 10.5 * us(),
                      fontWeight: "700",
                      color: zhAccent(),
                      fontFamily: CN_FONT,
                    }}
                  >
                    空格
                  </Text>
                </View>
              </If>
              <If when={isDictation()}>
                <Button
                  testID="btn-dictation-peek"
                  onPress={() => props.onPeekHint()}
                  style={{
                    paddingHorizontal: 7 * us(),
                    paddingVertical: 2 * us(),
                    borderRadius: 4 * us(),
                    backgroundColor: "rgba(229, 53, 26, 0.1)",
                    borderWidth: 1,
                    borderColor: "rgba(229, 53, 26, 0.3)",
                    marginLeft: 2 * us(),
                  }}
                  hoverStyle={{ backgroundColor: "rgba(229, 53, 26, 0.2)" }}
                >
                  <Text style={{ fontSize: 11 * us(), fontWeight: "800", color: ACCENT, fontFamily: CN_FONT }}>
                    提示?
                  </Text>
                </Button>
              </If>
            </View>
          </If>
        </View>

        {/* ---------------- Top-Right: combo / score + flat toolbar ---------------- */}
        <View style={{ alignItems: "flex-end", gap: 8 * us(), minWidth: 280 * us() }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 * us(), paddingRight: 2 * us() }}>
            <Text
              style={{
                fontSize: 19 * us(),
                fontWeight: "900",
                color: props.hud().isFever ? ACCENT : fg(),
                fontVariant: ["tabular-nums"],
                letterSpacing: 0.2 * us(),
                lineHeight: 22 * us(),
              }}
            >
              x{props.hud().combo}
            </Text>
            <View style={{ width: 1, height: 17 * us(), backgroundColor: hairline() }} />
            <Text
              testID="hud-score"
              style={{
                fontSize: 29 * us(),
                fontWeight: "900",
                color: fg(),
                fontVariant: ["tabular-nums"],
                letterSpacing: 1.2 * us(),
                lineHeight: 31 * us(),
              }}
            >
              {paddedScore()}
            </Text>
          </View>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 1 * us(),
              marginRight: -9 * us(),
            }}
          >
            <Button
              testID="btn-bilingual-mode"
              onPress={() => props.onCycleBilingual()}
              style={toolbarButton()}
              hoverStyle={{ backgroundColor: hoverBg() }}
            >
              <Text style={{ fontSize: 12 * us(), fontWeight: "700", color: fg(), fontFamily: CN_FONT }}>
                {MODE_LABELS[props.bilingualMode()]}
              </Text>
            </Button>

            <Button
              testID="btn-case-mode"
              onPress={() => props.onToggleCase()}
              style={toolbarButton()}
              hoverStyle={{ backgroundColor: hoverBg() }}
            >
              <Text style={{ fontSize: 12 * us(), fontWeight: "800", color: fg(), fontFamily: EN_FONT }}>
                {isCaps() ? "AA" : "Aa"}
              </Text>
            </Button>

            <Button
              testID="btn-wordbooks"
              onPress={() => props.onOpenWordbooks()}
              style={toolbarButton()}
              hoverStyle={{ backgroundColor: hoverBg() }}
            >
              <Text style={{ fontSize: 12 * us(), fontWeight: "700", color: fg(), fontFamily: CN_FONT }}>
                词库
              </Text>
            </Button>

            <Button
              testID="btn-import"
              onPress={() => props.onOpenImport()}
              style={{
                paddingHorizontal: 11 * us(),
                paddingVertical: 5 * us(),
                borderRadius: 4 * us(),
                backgroundColor: ACCENT,
                marginLeft: 4 * us(),
              }}
              hoverStyle={{ backgroundColor: "#CF2F17" }}
            >
              <Text style={{ fontSize: 12 * us(), fontWeight: "800", color: "#FFFFFF", fontFamily: CN_FONT }}>
                + 导入
              </Text>
            </Button>

            <Button
              testID="btn-sound"
              onPress={() => props.onToggleMute()}
              style={toolbarButton()}
              hoverStyle={{ backgroundColor: hoverBg() }}
            >
              <Text style={{ fontSize: 12 * us(), fontWeight: "700", color: fg(), fontFamily: CN_FONT }}>
                {props.muted() ? "静音" : "声音"}
              </Text>
            </Button>
          </View>
        </View>
      </View>
    </If>
  );
}
