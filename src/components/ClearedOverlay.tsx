import { Text, View } from "nsh";
import { Button } from "nsh/base";
import type { HudSnapshot } from "../game/engine";

export interface ClearedOverlayProps {
  hud: () => HudSnapshot;
  /** Reference-window scale factor (1 at 1220 × 760). */
  uiScale?: () => number;
  wordbookName: () => string;
  hasNextUnit: () => boolean;
  onNextUnit: () => void;
  onRetryUnit: () => void;
  onOpenWordbooks: () => void;
}

const STAR_SLOTS = [1, 2, 3];
const CN_FONT = '"Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif';
const EN_FONT = '"Segoe UI", "Arial Black", "Impact", sans-serif';
const ACCENT = "#E5351A";
const INK = "#171310";
const TITLE_BAR_HEIGHT = 38;

export function ClearedOverlay(props: ClearedOverlayProps) {
  const us = () => (props.uiScale ? props.uiScale() : 1);

  const coachLine = () => {
    const weak = props.hud().weakKeys;
    if (weak.length === 0) return "NO WEAK KEYS. GO FASTER.";
    return `WEAK KEYS: ${weak.join(", ")} · 多加练习`;
  };

  const actionRowStyle = (primary: boolean) => ({
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 10 * us(),
    paddingVertical: 6 * us(),
    paddingHorizontal: 8 * us(),
    borderRadius: 4 * us(),
    alignSelf: "stretch" as const,
    backgroundColor: primary ? ACCENT : "transparent",
    borderWidth: primary ? 0 : 1,
    borderColor: "rgba(40, 26, 14, 0.14)",
  });

  const keyCapStyle = (primary: boolean) => ({
    minWidth: 62 * us(),
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingHorizontal: 7 * us(),
    paddingVertical: 3 * us(),
    borderRadius: 3 * us(),
    backgroundColor: primary ? "rgba(255, 255, 255, 0.16)" : "#1D1B19",
    borderWidth: primary ? 1 : 0,
    borderColor: "rgba(255, 255, 255, 0.28)",
  });

  const actionLabelColor = (primary: boolean) => (primary ? "#FFFFFF" : INK);
  const actionSubColor = (primary: boolean) => (primary ? "rgba(255, 246, 236, 0.9)" : "rgba(23, 19, 16, 0.64)");

  return (
    <View
      testID="cleared-overlay"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        paddingHorizontal: 28 * us(),
        paddingTop: TITLE_BAR_HEIGHT + 16 * us(),
        alignItems: "center",
        pointerEvents: "box-none",
      }}
    >
      <View
        style={{
          width: "100%",
          maxWidth: 1040 * us(),
          borderRadius: 8 * us(),
          paddingHorizontal: 24 * us(),
          paddingTop: 16 * us(),
          paddingBottom: 18 * us(),
          backgroundColor: "#FAF5EE",
          borderWidth: 1,
          borderColor: "rgba(40, 26, 14, 0.13)",
          boxShadow: "0 16px 40px rgba(40, 24, 10, 0.18)",
          gap: 11 * us(),
          pointerEvents: "auto",
        }}
      >
        {/* Header */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 11 * us() }}>
            <Text
              style={{
                fontSize: 30 * us(),
                fontWeight: "900",
                color: INK,
                fontVariant: ["tabular-nums"],
                letterSpacing: -0.5 * us(),
                lineHeight: 32 * us(),
                fontFamily: EN_FONT,
              }}
            >
              {props.hud().unitCode}
            </Text>
            <View style={{ gap: 3 * us() }}>
              <Text style={{ fontSize: 12 * us(), fontWeight: "800", color: INK, letterSpacing: 1.2 * us() }}>
                {props.hud().unitName.toUpperCase()}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 * us() }}>
                <View style={{ width: 5 * us(), height: 5 * us(), backgroundColor: ACCENT }} />
                <Text style={{ fontSize: 10.5 * us(), fontWeight: "600", color: "rgba(23, 19, 16, 0.56)", fontFamily: CN_FONT }}>
                  {props.wordbookName()}
                </Text>
              </View>
            </View>
          </View>

          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 * us() }}>
            <Text style={{ fontSize: 9.5 * us(), fontWeight: "800", letterSpacing: 1.5 * us(), color: "rgba(23, 19, 16, 0.52)" }}>
              SCORE
            </Text>
            <Text
              style={{
                fontSize: 18 * us(),
                fontWeight: "900",
                color: INK,
                fontVariant: ["tabular-nums"],
                letterSpacing: 0.8 * us(),
              }}
            >
              {String(props.hud().score).padStart(5, "0")}
            </Text>
          </View>
        </View>

        <View style={{ height: 1, backgroundColor: "rgba(40, 26, 14, 0.12)" }} />

        {/* Hero */}
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 22 * us() }}>
          {/* Left: title + numbers */}
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 7 * us() }}>
              <View style={{ width: 14 * us(), height: 2 * us(), backgroundColor: ACCENT }} />
              <Text style={{ fontSize: 10 * us(), fontWeight: "800", letterSpacing: 1.6 * us(), color: ACCENT }}>
                UNIT COMPLETE · 单元通关
              </Text>
            </View>

            <Text
              style={{
                fontSize: 46 * us(),
                fontWeight: "900",
                color: INK,
                letterSpacing: 1.4 * us(),
                lineHeight: 50 * us(),
                marginTop: 3 * us(),
                fontFamily: EN_FONT,
              }}
            >
              CLEARED
            </Text>

            <View style={{ flexDirection: "row", alignItems: "stretch", marginTop: 8 * us() }}>
              <View style={{ flex: 1, paddingRight: 16 * us() }}>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 5 * us() }}>
                  <Text
                    testID="cleared-wpm"
                    style={{
                      fontSize: 58 * us(),
                      fontWeight: "900",
                      color: INK,
                      lineHeight: 60 * us(),
                      fontVariant: ["tabular-nums"],
                      letterSpacing: -1.2 * us(),
                    }}
                  >
                    {props.hud().wpm}
                  </Text>
                  <Text style={{ fontSize: 13 * us(), fontWeight: "800", color: ACCENT, letterSpacing: 0.6 * us() }}>WPM</Text>
                </View>
                <Text style={{ fontSize: 9.5 * us(), fontWeight: "800", color: "rgba(23, 19, 16, 0.52)", letterSpacing: 1.5 * us() }}>
                  WORDS PER MINUTE
                </Text>
              </View>

              <View style={{ width: 1, backgroundColor: "rgba(40, 26, 14, 0.12)", marginVertical: 6 * us() }} />

              <View style={{ flex: 1, paddingLeft: 18 * us() }}>
                <View style={{ flexDirection: "row", alignItems: "baseline" }}>
                  <Text
                    testID="cleared-accuracy"
                    style={{
                      fontSize: 58 * us(),
                      fontWeight: "900",
                      color: INK,
                      lineHeight: 60 * us(),
                      fontVariant: ["tabular-nums"],
                      letterSpacing: -1.2 * us(),
                    }}
                  >
                    {props.hud().accuracy}
                  </Text>
                  <Text style={{ fontSize: 23 * us(), fontWeight: "900", color: ACCENT, marginLeft: 2 * us() }}>%</Text>
                </View>
                <Text style={{ fontSize: 9.5 * us(), fontWeight: "800", color: "rgba(23, 19, 16, 0.52)", letterSpacing: 1.5 * us() }}>
                  ACCURACY
                </Text>
              </View>
            </View>
          </View>

          {/* Right: stars, missed words, actions */}
          <View style={{ width: 322 * us(), gap: 8 * us() }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 * us() }}>
              {STAR_SLOTS.map((slot) => (
                <Text
                  style={{
                    fontSize: 27 * us(),
                    fontWeight: "900",
                    color: slot <= props.hud().stars ? ACCENT : "rgba(20, 19, 18, 0.15)",
                    lineHeight: 30 * us(),
                  }}
                >
                  ★
                </Text>
              ))}
              <Text
                style={{
                  fontSize: 10.5 * us(),
                  fontWeight: "700",
                  color: "rgba(23, 19, 16, 0.6)",
                  fontFamily: CN_FONT,
                  marginLeft: 8 * us(),
                  flex: 1,
                }}
              >
                {coachLine()}
              </Text>
            </View>

            <If when={props.hud().missedWords.length > 0}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 * us() }}>
                <Each of={props.hud().missedWords.slice(0, 6)}>
                  {(w) => (
                    <View
                      style={{
                        paddingHorizontal: 6 * us(),
                        paddingVertical: 2 * us(),
                        borderRadius: 3 * us(),
                        backgroundColor: "rgba(238, 75, 27, 0.06)",
                        borderWidth: 1,
                        borderColor: "rgba(238, 75, 27, 0.26)",
                      }}
                    >
                      <Text style={{ fontSize: 11 * us(), fontWeight: "600", color: "#2A2420", fontFamily: CN_FONT }}>
                        {w().en} {w().zh ? `· ${w().zh}` : ""}
                      </Text>
                    </View>
                  )}
                </Each>
              </View>
            </If>

            <View style={{ height: 1, backgroundColor: "rgba(40, 26, 14, 0.1)", marginVertical: 1 * us() }} />

            <View style={{ gap: 5 * us() }}>
              <If when={props.hasNextUnit()}>
                <Button
                  testID="btn-next-unit"
                  onPress={() => props.onNextUnit()}
                  style={actionRowStyle(true)}
                  hoverStyle={{ backgroundColor: "#CF2F17" }}
                >
                  <View style={keyCapStyle(true)}>
                    <Text style={{ fontSize: 10 * us(), fontWeight: "900", color: "#FFFFFF", letterSpacing: 0.5 * us() }}>
                      ENTER
                    </Text>
                  </View>
                  <Text style={{ fontSize: 12.5 * us(), fontWeight: "800", color: actionLabelColor(true) }}>
                    NEXT LEVEL · 下一单元
                  </Text>
                </Button>
              </If>

              <Button
                testID="btn-retry-unit"
                onPress={() => props.onRetryUnit()}
                style={actionRowStyle(false)}
                hoverStyle={{ backgroundColor: "rgba(40, 26, 14, 0.06)" }}
              >
                <View style={keyCapStyle(false)}>
                  <Text style={{ fontSize: 10 * us(), fontWeight: "900", color: "#FBF4EB" }}>R</Text>
                </View>
                <Text style={{ fontSize: 12.5 * us(), fontWeight: "700", color: actionLabelColor(false) }}>
                  RETRY · 再练一次
                </Text>
              </Button>

              <Button
                testID="btn-cleared-levels"
                onPress={() => props.onOpenWordbooks()}
                style={actionRowStyle(false)}
                hoverStyle={{ backgroundColor: "rgba(40, 26, 14, 0.06)" }}
              >
                <View style={keyCapStyle(false)}>
                  <Text style={{ fontSize: 9 * us(), fontWeight: "900", color: "#FBF4EB", letterSpacing: 0.2 * us() }}>
                    BACKSPACE
                  </Text>
                </View>
                <Text style={{ fontSize: 12.5 * us(), fontWeight: "700", color: actionSubColor(false) }}>
                  LEVELS · 选择单元与词库
                </Text>
              </Button>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}
