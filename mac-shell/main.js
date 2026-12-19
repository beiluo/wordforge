// Electron main process for the macOS 13.4-compatible WORDFORGE shell.
// The NSH app is shipped as a web bundle and served over loopback HTTP so that
// fetch(), WebAssembly, localStorage and IndexedDB keep their normal behaviour.
const { app, BrowserWindow, Menu, shell } = require("electron");
const path = require("path");
const { startServer } = require("./server");

const PORT = 54071;
const TITLE = "WORDFORGE · 锻词";

let mainWindow = null;
let localServer = null;
let localPort = PORT;

function focusMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

async function createWindow() {
  if (!localServer) {
    localServer = await startServer(path.join(__dirname, "web"), { port: PORT });
    localPort = localServer.address().port;
  }

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 600,
    title: TITLE,
    backgroundColor: "#EFE6D9",
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // Keep the app inside its own origin; open real links in the user's browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    const allowed = `http://127.0.0.1:${localPort}/`;
    if (!url.startsWith(allowed)) event.preventDefault();
  });
  mainWindow.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false);
  });

  await mainWindow.loadURL(`http://127.0.0.1:${localPort}/?shell=mac13`);
  // The Electron window already has the native macOS title bar.
  await mainWindow.webContents.insertCSS('[data-testid="app-titlebar"]{display:none !important;}');
  mainWindow.show();
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac
      ? [{
          label: app.name,
          submenu: [
            { role: "about" },
            { type: "separator" },
            { role: "hide" },
            { role: "hideOthers" },
            { role: "unhide" },
            { type: "separator" },
            { role: "quit" },
          ],
        }]
      : []),
    {
      label: "编辑",
      submenu: [
        { role: "undo", label: "撤销" },
        { role: "redo", label: "重做" },
        { type: "separator" },
        { role: "cut", label: "剪切" },
        { role: "copy", label: "复制" },
        { role: "paste", label: "粘贴" },
        { role: "selectAll", label: "全选" },
      ],
    },
    {
      label: "显示",
      submenu: [
        { role: "reload", label: "重新载入" },
        { type: "separator" },
        { role: "resetZoom", label: "实际大小" },
        { role: "zoomIn", label: "放大" },
        { role: "zoomOut", label: "缩小" },
        { type: "separator" },
        { role: "togglefullscreen", label: "切换全屏" },
      ],
    },
    {
      label: "窗口",
      submenu: [
        { role: "minimize", label: "最小化" },
        { role: "zoom", label: "缩放" },
        ...(isMac ? [{ type: "separator" }, { role: "front", label: "前置全部窗口" }] : [{ role: "close", label: "关闭" }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", focusMainWindow);

  app.whenReady().then(async () => {
    app.setName("WORDFORGE");
    buildMenu();
    try {
      await createWindow();
    } catch (error) {
      console.error("Failed to open WORDFORGE:", error);
      app.quit();
    }

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow().catch((error) => console.error("Failed to reopen WORDFORGE:", error));
      } else {
        focusMainWindow();
      }
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("before-quit", () => {
    if (localServer) {
      localServer.close();
      localServer = null;
    }
  });

  process.on("exit", () => {
    if (localServer) localServer.close();
  });
}
