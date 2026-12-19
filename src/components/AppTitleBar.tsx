import { platform, Text, View } from "nsh";
import { currentWindow } from "nsh/desktop";
import { titleBarContentScale } from "../game/uiScale";

export interface AppTitleBarProps {
  /** Cream ink was chosen for the dark stage; otherwise warm ink reads on paper / on-fire stages. */
  isCream: () => boolean;
  uiScale: () => number;
}

const CN_FONT = '"Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif';
const EN_FONT = '"Segoe UI", "Arial Black", "Impact", sans-serif';
const BRAND_ORANGE = "#EE4B1B";

/** The Electron wrapper already has a native macOS title bar. */
function runningInMacShell(): boolean {
  const g = globalThis as { location?: { search?: string } };
  return Boolean(g.location?.search?.includes("shell=mac13"));
}

export function AppTitleBar(props: AppTitleBarProps) {
  if (runningInMacShell()) return null;

  // The web, iOS and Android render the app in one surface: there is no native
  // window to ask for title-bar geometry. Keep the brand strip but skip all
  // window-specific chrome there.
  const hasWindow = platform.os !== "web";
  const win = hasWindow ? currentWindow() : null;
  const tb = () => (win ? win.titleBar() : { height: 38, left: 0, right: 0 });
  const barHeight = () => Math.max(tb().height || 38, 38);
  const ts = () => titleBarContentScale(props.uiScale ? props.uiScale() : 1);
  const isMaximized = () => (win ? win.state()?.mode === "maximized" : false);

  const fg = () => (props.isCream() ? "#F5EFE8" : "#1B1714");
  const fgSoft = () => (props.isCream() ? "rgba(245, 239, 232, 0.6)" : "rgba(27, 23, 20, 0.56)");
  const hairline = () => (props.isCream() ? "rgba(245, 239, 232, 0.22)" : "rgba(27, 23, 20, 0.18)");
  const hoverBg = () => (props.isCream() ? "rgba(245, 239, 232, 0.12)" : "rgba(27, 23, 20, 0.07)");
  const activeBg = () => (props.isCream() ? "rgba(245, 239, 232, 0.2)" : "rgba(27, 23, 20, 0.12)");

  const scrim = () =>
    props.isCream()
      ? "linear-gradient(180deg, rgba(8, 8, 12, 0.46) 0%, rgba(8, 8, 12, 0.14) 56%, rgba(8, 8, 12, 0) 100%)"
      : "linear-gradient(180deg, rgba(250, 244, 236, 0.4) 0%, rgba(250, 244, 236, 0) 100%)";

  const buttonStyle = () => ({
    width: 40 * Math.max(1, ts()),
    height: barHeight(),
    alignItems: "center" as const,
    justifyContent: "center" as const,
  });

  return (
    <View
      testID="app-titlebar"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        pointerEvents: "box-none",
      }}
    >
      {/* Soft veil that lets the bar melt into the stage instead of cutting it off */}
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 64,
          backgroundImage: scrim(),
          pointerEvents: "none",
        }}
      />

      <View
        desktop={hasWindow ? { windowDrag: true } : undefined}
        style={{
          height: barHeight(),
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingLeft: tb().left + 14,
          paddingRight: tb().right,
        }}
      >
        {/* Brand */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 * ts() }}>
          <View
            style={{
              width: 18 * ts(),
              height: 18 * ts(),
              borderRadius: 3 * ts(),
              backgroundColor: fg(),
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: 2.4 * ts(),
                height: 13 * ts(),
                borderRadius: 1.2,
                backgroundColor: BRAND_ORANGE,
                transform: "rotate(26deg)",
              }}
            />
          </View>
          <Text
            style={{
              fontSize: 11.5 * ts(),
              fontWeight: "900",
              letterSpacing: 2 * ts(),
              color: fg(),
              fontFamily: EN_FONT,
              lineHeight: 14 * ts(),
            }}
          >
            WORDFORGE
          </Text>
          <View
            style={{
              width: 1,
              height: 10 * ts(),
              backgroundColor: hairline(),
              marginHorizontal: 1 * ts(),
            }}
          />
          <Text
            style={{
              fontSize: 11.5 * ts(),
              fontWeight: "700",
              letterSpacing: 1.6 * ts(),
              color: fgSoft(),
              fontFamily: CN_FONT,
              lineHeight: 14 * ts(),
            }}
          >
            锻词
          </Text>
        </View>

        {/* Windows / Linux draw their own buttons; macOS keeps the real
            traffic lights, so drawing Windows-style buttons there is wrong. */}
        <If when={platform.os !== "macos" && platform.os !== "web"}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View
            desktop={{ windowControl: "minimize" }}
            style={buttonStyle()}
            hoverStyle={{ backgroundColor: hoverBg() }}
            activeStyle={{ backgroundColor: activeBg() }}
          >
            <View
              style={{
                width: 11 * ts(),
                height: 1.2 * ts(),
                backgroundColor: fg(),
              }}
            />
          </View>

          <View
            desktop={{ windowControl: "maximize" }}
            style={buttonStyle()}
            hoverStyle={{ backgroundColor: hoverBg() }}
            activeStyle={{ backgroundColor: activeBg() }}
          >
            <If when={!isMaximized()}>
              <View
                style={{
                  width: 10 * ts(),
                  height: 10 * ts(),
                  borderRadius: 1.6 * ts(),
                  borderWidth: 1.2,
                  borderColor: fg(),
                }}
              />
            </If>
            <If when={isMaximized()}>
              <View style={{ width: 11 * ts(), height: 11 * ts(), alignItems: "center", justifyContent: "center" }}>
                <View
                  style={{
                    position: "absolute",
                    top: 0,
                    right: 0,
                    width: 8 * ts(),
                    height: 8 * ts(),
                    borderRadius: 1.2 * ts(),
                    borderWidth: 1.1,
                    borderColor: fg(),
                  }}
                />
                <View
                  style={{
                    position: "absolute",
                    bottom: 0,
                    left: 0,
                    width: 8 * ts(),
                    height: 8 * ts(),
                    borderRadius: 1.2 * ts(),
                    borderWidth: 1.1,
                    borderColor: fg(),
                    backgroundColor: props.isCream() ? "#1B1714" : "#F4EDE4",
                  }}
                />
              </View>
            </If>
          </View>

          <View
            desktop={{ windowControl: "close" }}
            style={buttonStyle()}
            hoverStyle={{ backgroundColor: "rgba(229, 53, 26, 0.16)" }}
            activeStyle={{ backgroundColor: "rgba(229, 53, 26, 0.28)" }}
          >
            <View
              style={{
                width: 12 * ts(),
                height: 12 * ts(),
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  position: "absolute",
                  width: 12.5 * ts(),
                  height: 1.3 * ts(),
                  borderRadius: 0.65,
                  backgroundColor: fg(),
                  transform: "rotate(45deg)",
                }}
              />
              <View
                style={{
                  position: "absolute",
                  width: 12.5 * ts(),
                  height: 1.3 * ts(),
                  borderRadius: 0.65,
                  backgroundColor: fg(),
                  transform: "rotate(-45deg)",
                }}
              />
            </View>
          </View>
        </View>
        </If>
      </View>
    </View>
  );
}
