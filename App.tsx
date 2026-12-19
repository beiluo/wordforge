import { readFile } from "fs/promises";
import { Canvas, cleanup, computed, mount, platform, signal, Text, View } from "nsh";
import { Window } from "nsh/desktop";
import { fileURLToPath } from "url";
import { sfx } from "./src/audio/sfx";
import { AppTitleBar } from "./src/components/AppTitleBar";
import { ClearedOverlay } from "./src/components/ClearedOverlay";
import { GameHud } from "./src/components/GameHud";
import { GameKeyBinder } from "./src/components/GameKeyBinder";
import { ImportModal, type ImportDraft } from "./src/components/ImportModal";
import { WordbookModal } from "./src/components/WordbookModal";
import { BUILTIN_WORDBOOKS } from "./src/data/builtinWordbooks";
import {
  loadPersistedState,
  saveCustomWordbooks,
  saveRecords,
  saveSettings,
} from "./src/data/storage";
import { HotKeysEngine, type HudSnapshot, type UnitClearSummary } from "./src/game/engine";
import { hitTestKeyboard, projectKeyboard } from "./src/game/keyboardLayout";
import { drawBackdropPlates, renderHotKeysScene } from "./src/game/renderer";
import { computeUiScale } from "./src/game/uiScale";
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type BilingualMode,
  type UnitPack,
  type UnitRecord,
  type Wordbook,
} from "./src/types";

const BILINGUAL_ORDER: BilingualMode[] = ["both", "dictation", "en-only", "hint-on-miss"];

// A physical Space can arrive through both the keymap binding and the view's
// key event; treat the near-simultaneous pair as one press.
let lastSpaceInputAt = 0;

function findWordbookAndUnit(
  books: Wordbook[],
  bookId: string,
  unitId: string
): { book: Wordbook; unit: UnitPack; unitIndex: number } {
  const book = books.find((b) => b.id === bookId) ?? books[0];
  let unitIdx = book.units.findIndex((u) => u.id === unitId);
  if (unitIdx < 0) unitIdx = 0;
  return { book, unit: book.units[unitIdx], unitIndex: unitIdx };
}

function HotKeysApp() {
  const customWordbooks = signal<Wordbook[]>([]);
  const records = signal<Record<string, UnitRecord>>({});
  const settings = signal<AppSettings>({ ...DEFAULT_SETTINGS });
  const activeModal = signal<"wordbooks" | "import" | null>(null);
  const draggingFiles = signal(false);
  const canvasSize = signal({ width: 1220, height: 760 });
  const importDraft = signal<ImportDraft>({
    seq: 0,
    name: "我的自定义词库",
    unitName: "Unit 1",
    text: "",
  });

  const allWordbooks = computed<Wordbook[]>(() => [
    ...BUILTIN_WORDBOOKS,
    ...customWordbooks(),
  ]);

  const activeLocation = computed(() =>
    findWordbookAndUnit(
      allWordbooks(),
      settings().activeWordbookId,
      settings().activeUnitId
    )
  );

  const hasNextUnit = computed(() => {
    const loc = activeLocation();
    return loc.unitIndex + 1 < loc.book.units.length;
  });

  // Units alternate between the warm paper studio (odd) and the dark stage (even).
  const darkTheme = computed(() => {
    const digits = activeLocation().unit.code.replace(/[^0-9]/g, "");
    const parsed = parseInt(digits, 10);
    return Number.isFinite(parsed) && parsed % 2 === 0;
  });

  const uiScale = computed(() => computeUiScale(canvasSize().width, canvasSize().height));

  const handleUnitCleared = (summary: UnitClearSummary) => {
    const prev = records()[summary.unit.id];
    const nextRec: UnitRecord = {
      stars: Math.max(prev?.stars ?? 0, summary.stars),
      bestWpm: Math.max(prev?.bestWpm ?? 0, summary.wpm),
      bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, summary.accuracy),
      bestScore: Math.max(prev?.bestScore ?? 0, summary.score),
      clears: (prev?.clears ?? 0) + 1,
    };
    const updated = { ...records(), [summary.unit.id]: nextRec };
    records.set(updated);
    void saveRecords(updated);
  };

  const initialLoc = findWordbookAndUnit(
    BUILTIN_WORDBOOKS,
    DEFAULT_SETTINGS.activeWordbookId,
    DEFAULT_SETTINGS.activeUnitId
  );

  const engine = new HotKeysEngine(initialLoc.unit, {
    shuffle: DEFAULT_SETTINGS.shuffle,
    simplePunctuation: DEFAULT_SETTINGS.simplePunctuation,
    onCleared: handleUnitCleared,
  });

  const hud = signal<HudSnapshot>(engine.getHudSnapshot());
  const frameTick = signal(0);
  // Coarse fever value for the static backdrop layer: it only changes when the
  // stage is actually transforming into (or out of) FEVER, so the full-screen
  // studio image is not repainted on every animation frame.
  const bgFever = signal(0);
  // Set when the machine consistently misses frames; drops the heaviest
  // canvas decoration and repaints the scene at 30 fps.
  const lowPower = signal(false);

  let rafId: number | null = null;
  let lastFrameMs = 0;
  let lastPaintMs = 0;
  let slowScore = 0;

  // The HUD is a native view tree: rebuilding it every frame costs far more
  // than the canvas does. Refresh it on input and on word/phase changes only.
  const syncHud = () => hud.set(engine.getHudSnapshot());

  const syncBackdrop = () => {
    const raw = engine.feverBlend;
    const target =
      raw <= 0.002 ? 0 : raw >= 0.998 ? 1 : Math.round(raw * 12) / 12;
    const cur = bgFever();
    if (
      Math.abs(target - cur) >= 0.08 ||
      (target === 0 && cur !== 0) ||
      (target === 1 && cur !== 1)
    ) {
      bgFever.set(target);
    }
  };

  const tickLoop = (nowMs: number) => {
    rafId = null;
    const dt = lastFrameMs > 0 ? (nowMs - lastFrameMs) / 1000 : 1 / 60;
    lastFrameMs = nowMs;

    engine.step(dt);
    syncBackdrop();

    if (dt > 0.024) slowScore = Math.min(120, slowScore + 1);
    else slowScore = Math.max(0, slowScore - 2);
    if (slowScore > 45 && !lowPower()) lowPower.set(true);

    const paintInterval = lowPower() ? 1000 / 30 : 0;
    if (paintInterval === 0 || lastPaintMs === 0 || nowMs - lastPaintMs >= paintInterval) {
      lastPaintMs = nowMs;
      frameTick.update((n) => n + 1);
    }

    if (engine.phase !== hud().phase || engine.wordIndex !== hud().wordIndex) {
      hud.set(engine.getHudSnapshot());
    }

    if (engine.hasActiveMotion()) {
      rafId = requestAnimationFrame(tickLoop);
    } else {
      lastFrameMs = 0;
    }
  };

  const wakeLoop = () => {
    syncHud();
    syncBackdrop();
    lastPaintMs = 0;
    frameTick.update((n) => n + 1);
    if (rafId === null && engine.hasActiveMotion()) {
      lastFrameMs = 0;
      rafId = requestAnimationFrame(tickLoop);
    }
  };

  cleanup(() => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    sfx.dispose();
  });

  // Load persisted custom wordbooks, settings, and records on startup
  void (async () => {
    const persisted = await loadPersistedState();
    customWordbooks.set(persisted.customWordbooks);
    records.set(persisted.records);
    settings.set(persisted.settings);
    sfx.setMuted(persisted.settings.muted);
    sfx.preload();

    const books = [...BUILTIN_WORDBOOKS, ...persisted.customWordbooks];
    const loc = findWordbookAndUnit(
      books,
      persisted.settings.activeWordbookId,
      persisted.settings.activeUnitId
    );
    if (
      loc.unit.id !== engine.unit.id ||
      persisted.settings.shuffle !== DEFAULT_SETTINGS.shuffle ||
      persisted.settings.simplePunctuation !== DEFAULT_SETTINGS.simplePunctuation
    ) {
      engine.startUnit(loc.unit, persisted.settings.shuffle, persisted.settings.simplePunctuation);
    }
    // Always kick the animation loop so the word's entrance animation plays on launch.
    wakeLoop();
  })();

  const updateSettings = (patch: Partial<AppSettings>) => {
    const next = { ...settings(), ...patch };
    settings.set(next);
    void saveSettings(next);
    return next;
  };

  const selectUnit = (bookId: string, unitId: string) => {
    const books = allWordbooks();
    const loc = findWordbookAndUnit(books, bookId, unitId);
    const cur = updateSettings({
      activeWordbookId: loc.book.id,
      activeUnitId: loc.unit.id,
    });
    engine.startUnit(loc.unit, cur.shuffle, cur.simplePunctuation);
    wakeLoop();
  };

  const handleNextUnit = () => {
    const loc = activeLocation();
    const nextUnit = loc.book.units[loc.unitIndex + 1];
    if (nextUnit) {
      selectUnit(loc.book.id, nextUnit.id);
    }
  };

  const handleRetryUnit = () => {
    const cur = settings();
    const loc = activeLocation();
    engine.startUnit(loc.unit, cur.shuffle, cur.simplePunctuation);
    wakeLoop();
  };

  const handleCycleBilingual = () => {
    const cur = settings().bilingualMode;
    const idx = BILINGUAL_ORDER.indexOf(cur);
    const nextMode = BILINGUAL_ORDER[(idx + 1) % BILINGUAL_ORDER.length];
    updateSettings({ bilingualMode: nextMode });
    frameTick.update((n) => n + 1);
  };

  const handleToggleCase = () => {
    const nextCase = settings().caseMode === "upper" ? "original" : "upper";
    updateSettings({ caseMode: nextCase });
    frameTick.update((n) => n + 1);
  };

  const handleToggleMute = () => {
    const nextMuted = !settings().muted;
    sfx.setMuted(nextMuted);
    updateSettings({ muted: nextMuted });
  };

  const handleToggleShuffle = () => {
    const nextShuffle = !settings().shuffle;
    updateSettings({ shuffle: nextShuffle });
    engine.setOptions({ shuffle: nextShuffle });
    wakeLoop();
  };

  const handleTogglePunctuation = () => {
    const nextSimple = !settings().simplePunctuation;
    updateSettings({ simplePunctuation: nextSimple });
    engine.setOptions({ simplePunctuation: nextSimple });
    wakeLoop();
  };

  const handleCharInput = (ch: string) => {
    if (activeModal() !== null) return;
    if (ch === " ") {
      const now = Date.now();
      if (now - lastSpaceInputAt < 45) return;
      lastSpaceInputAt = now;
      if (engine.phase === "cleared") {
        handleNextUnit();
        return;
      }
    }
    sfx.preload();
    engine.handleInputChar(ch);
    wakeLoop();
  };

  const handlePeekHint = () => {
    if (settings().bilingualMode !== "dictation") return;
    if (engine.peekDictationHint()) {
      wakeLoop();
    }
  };

  const handleImportWordbook = (newBook: Wordbook) => {
    const nextBooks = [...customWordbooks(), newBook];
    customWordbooks.set(nextBooks);
    void saveCustomWordbooks(nextBooks);
    const firstUnit = newBook.units[0];
    if (firstUnit) {
      selectUnit(newBook.id, firstUnit.id);
    }
  };

  const handleDeleteWordbook = (bookId: string) => {
    const nextBooks = customWordbooks().filter((b) => b.id !== bookId);
    customWordbooks.set(nextBooks);
    void saveCustomWordbooks(nextBooks);
    if (settings().activeWordbookId === bookId) {
      selectUnit(DEFAULT_SETTINGS.activeWordbookId, DEFAULT_SETTINGS.activeUnitId);
    }
  };

  const handleDroppedFiles = async (event: {
    uris: string[];
    files: { file: File | null; name: string; status: "read" | "tooLarge" }[];
  }) => {
    draggingFiles.set(false);
    const blocks: string[] = [];
    let firstTitle = "";

    for (const f of event.files) {
      if (f.file) {
        try {
          const text = await f.file.text();
          const base = f.name.replace(/\.[^.]+$/, "");
          if (!firstTitle) firstTitle = base;
          const trimmed = text.replace(/^\uFEFF/, "").trim();
          if (trimmed) {
            blocks.push(
              event.files.length > 1 && !/^#{1,3}\s+/m.test(trimmed)
                ? `# ${base}\n${trimmed}`
                : trimmed
            );
          }
        } catch {
          // fallback to URI read below
        }
      }
    }

    if (blocks.length === 0 && event.uris.length > 0) {
      for (const uri of event.uris) {
        try {
          const filePath = fileURLToPath(uri);
          const content = await readFile(filePath, "utf8");
          const parts = filePath.split(/[\\/]/);
          const fileName = parts[parts.length - 1] ?? "导入词库";
          const base = fileName.replace(/\.[^.]+$/, "");
          if (!firstTitle) firstTitle = base;
          const trimmed = content.replace(/^\uFEFF/, "").trim();
          if (trimmed) {
            blocks.push(
              event.uris.length > 1 && !/^#{1,3}\s+/m.test(trimmed)
                ? `# ${base}\n${trimmed}`
                : trimmed
            );
          }
        } catch {
          // ignore unreadable URI
        }
      }
    }

    if (blocks.length > 0) {
      importDraft.update((prev) => ({
        seq: prev.seq + 1,
        name: blocks.length > 1 ? "拖拽导入词库" : firstTitle || "拖拽导入词库",
        unitName: firstTitle || "Unit 1",
        text: blocks.join("\n\n"),
      }));
      activeModal.set("import");
    }
  };

  return (
    <Window
      id="main"
      title="WORDFORGE · 锻词"
      defaultSize={{ width: 1220, height: 760 }}
      minSize={{ width: 920, height: 600 }}
      titleBar={{ style: "hidden", height: 38 }}
      frame={platform.os === "macos" ? "default" : "none"}
      backdrop="none"
    >
      <View
        style={{ flex: 1, position: "relative", backgroundColor: "#EFE6D9", overflow: "hidden" }}
        onKeyDown={(e) => {
            // Belt-and-braces Space fallback: if a focused control swallowed the
            // keymap binding, the bubbling key event still feeds the game.
            if (e.repeat) return;
            if (e.key === " " || e.key === "Spacebar" || e.code === "Space") {
              if (hud().phase === "cleared") {
                handleNextUnit();
              } else {
                handleCharInput(" ");
              }
            }
          }}
          onLayout={(e) => {
            canvasSize.set({ width: e.bounds.size.width, height: e.bounds.size.height });
          }}
          onFileDragEnter={() => draggingFiles.set(true)}
          onFileDragLeave={() => draggingFiles.set(false)}
          onFileDrop={(e) => {
            void handleDroppedFiles(e);
          }}
        >
        <If when={activeModal() === null}>
          <GameKeyBinder
            phase={() => hud().phase}
            onChar={handleCharInput}
            onCycleBilingual={handleCycleBilingual}
            onPeekHint={handlePeekHint}
            onNextUnit={handleNextUnit}
            onRetryUnit={handleRetryUnit}
            onOpenWordbooks={() => activeModal.set("wordbooks")}
          />
        </If>

        {/* Static studio backdrop. Repainted only when the stage theme or
            FEVER crossfade changes, so full-screen sessions don't rasterize a
            full-screen image on every frame. */}
        <Canvas
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            pointerEvents: "none",
          }}
          draw={(cx, { width, height }) => {
            drawBackdropPlates(cx, width, height, darkTheme(), bgFever());
          }}
        />

        {/* Main 3D Studio + Mechanical Keyboard Canvas */}
        <Canvas
          testID="game-canvas"
          style={{ flex: 1 }}
          onStartShouldSetResponder={() => activeModal() === null}
          onResponderRelease={(e) => {
            if (activeModal() !== null) return;
            const { width, height } = canvasSize();
            const kb = projectKeyboard(width, height);
            const hit = hitTestKeyboard(e.locationX, e.locationY, kb);
            if (!hit) return;
            if (hit.kind === "char" || hit.kind === "space") {
              if (hit.kind === "space" && hud().phase === "cleared") {
                handleNextUnit();
              } else if (hit.char) {
                handleCharInput(hit.char);
              }
            } else if (hit.kind === "backspace") {
              if (hud().phase === "cleared") activeModal.set("wordbooks");
            }
          }}
          draw={(cx, { width, height }) => {
            frameTick();
            renderHotKeysScene(cx, width, height, engine, {
              bilingualMode: settings().bilingualMode,
              caseMode: settings().caseMode,
              dark: darkTheme(),
              reduced: lowPower(),
            });
          }}
        />

        {/* Integrated transparent title bar: brand + app-drawn window buttons */}
        <AppTitleBar
          isCream={() => darkTheme() && hud().feverBlend < 0.5}
          uiScale={() => uiScale()}
        />

        {/* Top HUD */}
        <GameHud
          hud={() => hud()}
          darkTheme={() => darkTheme()}
          uiScale={() => uiScale()}
          wordbookName={() => activeLocation().book.name}
          bilingualMode={() => settings().bilingualMode}
          caseMode={() => settings().caseMode}
          muted={() => settings().muted}
          onOpenWordbooks={() => activeModal.set("wordbooks")}
          onOpenImport={() => activeModal.set("import")}
          onCycleBilingual={handleCycleBilingual}
          onToggleCase={handleToggleCase}
          onToggleMute={handleToggleMute}
          onPeekHint={handlePeekHint}
        />

        {/* Unit Cleared Summary */}
        <If when={hud().phase === "cleared"}>
          <ClearedOverlay
            hud={() => hud()}
            uiScale={() => uiScale()}
            wordbookName={() => activeLocation().book.name}
            hasNextUnit={() => hasNextUnit()}
            onNextUnit={handleNextUnit}
            onRetryUnit={handleRetryUnit}
            onOpenWordbooks={() => activeModal.set("wordbooks")}
          />
        </If>

        {/* Drag-and-Drop Overlay */}
        <If when={draggingFiles()}>
          <View
            style={{
              position: "absolute",
              top: 14,
              left: 14,
              right: 14,
              bottom: 14,
              borderRadius: 12,
              borderWidth: 1.5,
              borderColor: "rgba(238, 75, 27, 0.8)",
              backgroundColor: "rgba(252, 247, 240, 0.96)",
              boxShadow: "0 18px 48px rgba(40, 22, 8, 0.24)",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
            }}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 10,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#EE4B1B",
                boxShadow: "0 6px 16px rgba(238, 75, 27, 0.3)",
              }}
            >
              <Text style={{ fontSize: 24, fontWeight: "900", color: "#FFFFFF", lineHeight: 28 }}>↓</Text>
            </View>
            <Text style={{ fontSize: 26, fontWeight: "900", color: "#EE4B1B", letterSpacing: 0.2 }}>
              松开即可导入词库文件
            </Text>
            <Text style={{ fontSize: 13, fontWeight: "600", color: "#6B6157", fontFamily: '"Segoe UI", "Microsoft YaHei UI", sans-serif' }}>
              支持 .txt / .csv / .tsv / .json（自动解析单元与中英文释义）
            </Text>
          </View>
        </If>

        {/* Wordbook & Unit Selector Modal */}
        <WordbookModal
          open={() => activeModal() === "wordbooks"}
          wordbooks={() => allWordbooks()}
          activeWordbookId={() => settings().activeWordbookId}
          activeUnitId={() => settings().activeUnitId}
          records={() => records()}
          shuffle={() => settings().shuffle}
          simplePunctuation={() => settings().simplePunctuation}
          onClose={() => activeModal.set(null)}
          onSelectUnit={selectUnit}
          onOpenImport={() => activeModal.set("import")}
          onDeleteWordbook={handleDeleteWordbook}
          onToggleShuffle={handleToggleShuffle}
          onToggleSimplePunctuation={handleTogglePunctuation}
        />

        {/* Custom Wordbook Import Modal */}
        <ImportModal
          open={() => activeModal() === "import"}
          draft={() => importDraft()}
          onClose={() => activeModal.set(null)}
          onImportWordbook={handleImportWordbook}
        />

        {/* Frameless window resize grips (edges + corners) */}
        <If when={platform.os === "windows" || platform.os === "linux"}>
        <View desktop={{ windowResize: "top" }} style={{ position: "absolute", top: 0, left: 8, right: 8, height: 5 }} />
        <View desktop={{ windowResize: "bottom" }} style={{ position: "absolute", bottom: 0, left: 8, right: 8, height: 5 }} />
        <View desktop={{ windowResize: "left" }} style={{ position: "absolute", left: 0, top: 8, bottom: 8, width: 5 }} />
        <View desktop={{ windowResize: "right" }} style={{ position: "absolute", right: 0, top: 8, bottom: 8, width: 5 }} />
        <View desktop={{ windowResize: "topLeft" }} style={{ position: "absolute", top: 0, left: 0, width: 10, height: 10 }} />
        <View desktop={{ windowResize: "topRight" }} style={{ position: "absolute", top: 0, right: 0, width: 10, height: 10 }} />
        <View desktop={{ windowResize: "bottomLeft" }} style={{ position: "absolute", bottom: 0, left: 0, width: 10, height: 10 }} />
        <View desktop={{ windowResize: "bottomRight" }} style={{ position: "absolute", bottom: 0, right: 0, width: 10, height: 10 }} />
        </If>
      </View>
    </Window>
  );
}

mount(HotKeysApp);
