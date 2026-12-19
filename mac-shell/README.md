# WORDFORGE macOS 13.4 shell

NSH 原生运行时最低要求 macOS 14，这个目录用 Electron 33 把同一份 NSH Web 构建包起来，支持 **macOS 13.4 及以上**（Intel + Apple Silicon 通用）。

## 结构

- `main.js`：Electron 主进程，创建原生窗口、菜单与单实例锁。
- `server.js`：仅监听 `127.0.0.1` 的静态服务器，让 WebAssembly / fetch / localStorage 正常工作。
- `web/`：构建时从 NSH Web bundle 复制，不提交。
- `scripts/afterPack.js`：universal 合并后做 ad-hoc 签名（Apple Silicon 必需）。
- `.github/workflows/macos13.yml`：CI 构建 universal dmg + zip 并上传 Release。

## 本地构建

需要 macOS 与 Node.js 20+：

```bash
cd ..
nsh package --target web -o webdist
rm -rf mac-shell/web && mkdir -p mac-shell/web
cp -R webdist/WORDFORGE/. mac-shell/web/
cd mac-shell
npm install
npx electron-builder --mac --universal --publish never
```

产物在 `mac-shell/dist/`，包括 `WORDFORGE-1.0.4-mac13-universal.dmg` 和 `.zip`。

## 说明

- 应用使用系统原生标题栏和红黄绿按钮，最小化 / 关闭 / 全屏均由 macOS 处理。
- 本地服务器固定使用 `127.0.0.1:54071`，保证 localStorage 的 origin 稳定；端口被占用时会自动顺延。
- 发布包为 ad-hoc 签名，首次打开请右键 → 打开，或执行 `xattr -dr com.apple.quarantine WORDFORGE.app`。
