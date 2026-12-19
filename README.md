<p align="center">
  <img src="icon.png" width="112" alt="WORDFORGE 应用图标" />
</p>

<h1 align="center">WORDFORGE · 锻词</h1>

<p align="center">
  把单词敲碎、锻造成型的 3D 桌面打字练习应用
  <br />
  基于 <a href="https://nsh.dev/docs/">NSH</a>（TSX + 原生渲染 + Canvas）构建 · 参考 <a href="https://rive.app/realm/?post=hot-keys-aoxnto">Hot Keys</a> 的 3D 打字机质感
</p>

![WORDFORGE 主界面](docs/screenshots/main-light.png)

## 目录

- [下载](#下载)
- [截图](#截图)
- [功能特性](#功能特性)
- [快速开始](#快速开始)
- [玩法与快捷键](#玩法与快捷键)
- [词库与自定义导入](#词库与自定义导入)
- [中英文显示模式](#中英文显示模式)
- [实现说明](#实现说明)
- [目录结构](#目录结构)
- [开发与资源生成](#开发与资源生成)
- [数据存储](#数据存储)
- [致谢与声明](#致谢与声明)
- [开源协议](#开源协议)

## 下载

- **Windows 10/11**：[WORDFORGE-setup.exe](https://github.com/beiluo/wordforge/releases/latest/download/WORDFORGE-setup.exe)
- **macOS 14+（Intel + Apple Silicon 通用）**：[WORDFORGE-1.0.4-macos-universal.zip](https://github.com/beiluo/wordforge/releases/latest/download/WORDFORGE-1.0.4-macos-universal.zip) — NSH 原生包。
- **macOS 13.4–13.x（Intel + Apple Silicon 通用）**：[WORDFORGE-1.0.4-mac13-universal.dmg](https://github.com/beiluo/wordforge/releases/latest/download/WORDFORGE-1.0.4-mac13-universal.dmg) — Electron 兼容包，支持 macOS 13.4 及以上。

> macOS 原生包基于 NSH 运行时，最低支持 macOS 14；macOS 13.4–13.x 请下载 Electron 兼容包。两个 macOS 包均为 ad-hoc 签名，首次打开请右键 → 打开，或执行 `xattr -dr com.apple.quarantine WORDFORGE.app`。

## 截图

| 亮色纸张舞台（默认） | 深色聚光舞台 |
| --- | --- |
| ![亮色舞台](docs/screenshots/main-light.png) | ![深色舞台](docs/screenshots/main-dark.png) |
| **金橙 FEVER 舞台（连击 20+）** | **通关结算 CLEARED** |
| ![FEVER 舞台](docs/screenshots/fever.png) | ![通关结算](docs/screenshots/cleared.png) |

> 三种舞台会随单元与连击自动切换：浅色纸张 → 深色聚光 → 金橙烈焰；标题栏、HUD 与结算面板的配色同步适配。

## 功能特性

- **真 3D 烘焙字母**：离线用 SDF 高度场 + 光照（倒角 / 高光 / 边缘光）+ 侧壁挤出烘焙 A–Z 的石墨 / 黄金字母、碎裂切片与碎块贴图，运行时逐帧绘制，不是普通字体描边。
- **实时碎裂 + 连击 FEVER**：每敲对一个字母，字母碎裂成带熔缝的 3D 切片；整词击破触发冲击波、碎块、飞字、星爆与镜头震动；连击 20 触发 FEVER，整套舞台切换为金橙烈焰并出现黄金字母。
- **完整 3D 场景**：透视投影键盘、逐键高亮 / 按压回弹 / 键帽弹字、背光、尘埃、火花、彩纸、余烬、光束、光晕转盘等全部由 Canvas 实时绘制。
- **一体化无边框标题栏**：Windows / Linux 隐藏系统标题栏与边框，自绘品牌标题 + 最小化 / 最大化 / 关闭按钮与窗口缩放边缘；macOS 使用原生红黄绿窗口控件。标题栏透明融入场景并随舞台自动切换深浅墨色。
- **随窗口等比放大**：舞台、键盘、字母、HUD、结算面板、标题栏内容都会随窗口尺寸等比缩放（以 1220×760 为基准，0.78×–1.75×），大屏不显空旷。
- **双语友好**：四种中英文显示模式（中英辅助 / 默写挑战 / 纯英沉浸 / 错显中文），中文始终作为可切换的辅助提示；内置人教精通版四年级上 / 下册（2025 新版）、人教版 PEP 旧版四年级上 / 下册与 Hot Keys 经典模式词库。
- **自由导入词库**：支持 `.txt` / `.csv` / `.tsv` / `.json`，文件选择、拖拽到窗口、直接粘贴文本均可；实时解析预览，自动识别单元、英文、音标与中文释义。
- **程序化合成音效**：按键、碎裂、整词击破、PERFECT、FEVER、失误、通关等全部音效由 `src/audio/sfx.ts` 用数学波形实时合成（32 kHz WAV 字节 + `Sound` 播放），不依赖外部音频文件。
- **本地持久化与结算**：词库、设置、各单元成绩（星级 / 最佳 WPM / 准确率 / 得分）自动保存；通关后展示 CLEARED 结算、薄弱键位与错词回顾。
- **零外部运行时素材**：所有视觉与音频资源均由仓库内脚本生成或运行时合成。

## 快速开始

### 环境要求

- 已安装 **NSH CLI**（安装与平台要求见 [nsh.dev/docs](https://nsh.dev/docs/)）。
- 桌面端（Windows / macOS / Linux）用于 `nsh run` 真实窗口运行；`nsh test` 默认无头运行。

### 运行与构建

```bash
nsh run      # 启动桌面应用（开发模式）
nsh check    # TypeScript 类型检查
nsh test     # 自动化测试（词库解析 + 桌面交互，共 11 项）
nsh build    # 构建 JS / 字节码到 .nsh/out
```

> `.nsh/` 缓存与构建产物、`target/` 已在 `.gitignore` 中忽略，克隆后直接执行上面的命令即可。

## 玩法与快捷键

目标：把屏幕上显示的单词逐个字母敲出来。敲对推进字母、累计连击与得分；敲错重置连击并记录薄弱键位；完成整词获得额外奖励并进入下一个单词。

| 操作 | 说明 |
| --- | --- |
| 字母 / 数字 / 空格 / 标点 | 直接输入（实体键盘） |
| 鼠标点击屏幕键盘 | 同样可输入（含 Space / Backspace） |
| `Tab` | 循环切换中英文显示模式 |
| `Shift` + `/` | 「默写挑战」模式下提示下一个字母（或点击 `提示?`） |
| `Enter` / `空格` | 通关结算后进入下一单元 |
| `R` | 通关结算后重练当前单元 |
| `Backspace` | 通关结算后打开词库 / 单元选择 |
| 右上角 `AA` / `Aa` | 切换大写显示 / 原始大小写 |
| 右上角 `词库` | 打开词库与单元选择（可切换顺序 / 乱序、撇号连字符规则） |
| 右上角 `+ 导入` | 打开自定义词库导入弹窗 |
| 右上角 `声音` / `静音` | 开关程序化合成音效 |
| 拖拽文件到窗口 | 直接导入词库文件 |

**计分要点**

- 每敲对一个字母：`10 + min(45, 当前连击)` 分，连击越高单字母得分越高。
- 连续 20 连击进入 **FEVER**：舞台燃起金橙色调、字母变为黄金材质，音效与粒子同步升级。
- 完成整词：`80 + 单词长度 × 10 + min(220, 连击 × 4)`，零失误额外 `+30` 并触发 `PERFECT` / `FLAWLESS`。
- 结算星级：按 WPM 与准确率综合评定（最高 ★★★），并展示薄弱键位与错词。

## 词库与自定义导入

### 内置词库（共 426 词，带音标与中文释义）

| 词库 | 单元 | 说明 |
| --- | --- | --- |
| **人教精通版 四年级上册（默认）** | 6 个单元（117 词） | Sports / Hobbies / Weather / Fun activities / Animals / My day（2025 新版，Unit 1 从 `jump` 开始） |
| 人教精通版 四年级下册 | 6 个单元（105 词） | Transport / School subjects / After-school activities / Weekend activities / Special days / Asking for directions（2025 新版） |
| 人教版 PEP（旧版）四年级上册 | 6 个单元 | My classroom / My schoolbag / My friends / My home / Dinner's ready / Meet my family!（旧课标词表） |
| 人教版 PEP（旧版）四年级下册 | 6 个单元 | My school / What time is it? / Weather / At the farm / My clothes / Shopping（旧课标词表） |
| Hot Keys 经典模式 | GRAVITY / KEYBOARD FLOW | 复刻参考作品词汇，含中文辅助释义 |

### 导入入口

- 点击右上角 **`+ 导入`**：选择文件或直接粘贴文本，编辑词库名称 / 默认单元名，下方实时预览解析结果（单元数、词数、跳过行数）。
- 把 `.txt` / `.csv` / `.tsv` / `.json` 文件直接拖进主窗口。
- 弹窗内可点击 **填入四年级示例** 快速体验。

### 文本 / TXT（最常用）

```text
# Unit 1 My classroom 我的教室
classroom | /ˈklɑːsruːm/ | 教室
window | /ˈwɪndəʊ/ | 窗户
blackboard 黑板
1. teacher's desk - 讲台
```

- 单元标题支持：`# Unit 1 ...`、`[Unit 1 ...]`、`== Unit 1 ...`、`Unit 1 My classroom`、`第一单元 ...`。
- 每行单词支持：`English | /音标/ | 中文`、`English | 中文`、`English, 中文`、`English - 中文`、`English 中文`、`English\t中文`。
- 自动跳过空行和注释；音标可省略。

### CSV / TSV

```csv
unit,english,chinese,phonetic
Unit 3 My friends,strong,强壮的,/strɒŋ/
Unit 3 My friends,friendly,友好的,/ˈfrendli/
```

- 支持带引号字段（例如 `"强壮的, 有力的"`）、UTF-8 BOM、无表头（首列视为单元列分组）。
- 识别 `unit` / `english` / `chinese` / `phonetic`（以及常见中英文别名）表头。

### JSON

对象形式：

```json
{
  "name": "我的词库",
  "units": [
    {
      "name": "Unit 1",
      "words": [
        { "en": "apple", "zh": "苹果", "phonetic": "/ˈæpl/" }
      ]
    }
  ]
}
```

数组形式同样支持：

```json
[
  { "unit": "Unit 1", "en": "apple", "zh": "苹果" },
  { "unit": "Unit 1", "en": "banana", "zh": "香蕉" }
]
```

或 `[{ "name": "Unit 1", "words": [ ... ] }]`。

仓库 `samples/` 目录附带了可直接导入的人教版四年级示例文件：

- `samples/pep-grade4-custom-sample.txt`
- `samples/pep-grade4-custom-sample.csv`

## 中英文显示模式

中文作为**辅助显示**，在任何模式下都可以随时通过 `Tab` 或右上角模式按钮切换：

| 模式 | 英文单词 | 中文 / 音标 | 适用场景 |
| --- | --- | --- | --- |
| **中英辅助** | 始终显示 | 始终显示（英文 + 音标 + 中文） | 初次学习、熟悉词形与词义 |
| **默写挑战** | 隐藏为字母槽位 | 仅显示中文释义与音标；可按 `Shift+/` / `提示?` 揭示下一个字母 | 看中文默写英文 |
| **纯英沉浸** | 始终显示 | 隐藏；拼对后短暂闪现上一词释义 | 纯英文输入练习 |
| **错显中文** | 始终显示 | 仅拼错该词后显示释义 | 先测试、出错再提示 |

结算与词库弹窗均支持中文释义和音标显示；标题与辅助条会根据当前模式自动调整排版。

## 实现说明

- **字母贴图烘焙**（`tools/bake_letters.py`）：以系统字体 Segoe UI Black 为字形来源，在 2× 分辨率下用有符号距离场构造倒角高度，叠加漫反射 / 高光 / 边缘光与 18 层侧壁挤出，烘焙出：
  - 完整石墨 / 黄金字母（A–Z）
  - 每个字母 3 块带锯齿切口的碎裂切片（切面烘焙橙色熔光与光晕）
  - 24 个石墨 / 黄金碎块粒子贴图
  - 打包成 5 张图集 `src/game/assets/*.png`，同时生成锚点元数据 `src/game/glyphMeta.ts`。
- **运行时绘制**（`src/game/renderer.ts` + `glyphs.ts`）：用 `drawImage` 按锚点精确放置贴图，完整字母支持石墨 ↔ 黄金随 FEVER 渐变；碎裂字母按 `typedAge` 做滑开 / 回弹动画；非 A–Z 字符回退到 Canvas 文本绘制。
- **场景与动效**（`src/game/engine.ts`）：纯数据引擎，负责输入判定、连击、FEVER、计分、结算、粒子系统（碎块 / 尘埃 / 火花 / 彩纸 / 冲击波 / 飞字 / 键帽弹字 / 镜头抖动与推近）与 `hasActiveMotion()` 按需唤醒渲染循环。
- **舞台主题**：`drawBackdrop` 在亮色纸张、深色聚光、金橙烈焰三套调色板间随单元与 `feverBlend` 混合；深色舞台带聚光灯光锥、光晕转盘、光柱与浮尘；FEVER 带余烬、热浪与金橙光斑。
- **窗口缩放**（`src/game/uiScale.ts`）：按 `min(width/1220, height/760)` 计算系数（限制在 0.78–1.75），传入渲染器、HUD、结算面板与标题栏，窗口尺寸与自绘缩放边缘调整时实时响应。
- **无边框标题栏**（`src/components/AppTitleBar.tsx`）：`nsh.json` 与 `<Window>` 设置 `titleBar.style: "hidden"` + `frame: "none"`；标题栏视图使用 `desktop={{ windowDrag: true }}` 拖动窗口，按钮使用 `windowControl`（minimize / maximize / close），四边四角使用 `windowResize` 缩放窗口。
- **程序化音效**（`src/audio/sfx.ts`）：启动时按需合成 13 种音效（4 种音高的按键声、拨弦提示音、玻璃碎裂、3 档单词击破、PERFECT、FEVER 上升音、失误、通关琶音、切换风声），按键音随连击沿五声音阶逐级升高。

## 目录结构

```text
App.tsx                    主应用：Window、全局状态、Canvas、HUD、弹窗、窗口缩放边缘
App.test.tsx               词库解析单元测试 + 桌面交互测试（11 项）
nsh.json                   应用清单（名称 / ID / 图标 / 入口 / 无边框隐藏标题栏窗口配置）
LICENSE                    MIT 开源协议
icon.png                   应用图标（1024×1024，由 tools/make_icon.py 生成）
tsconfig.json              TypeScript 配置
samples/                   导入格式示例（人教版四年级 TXT / CSV）
docs/screenshots/          README 截图
src/
  types.ts                 单词、单元、词库、设置等类型与默认值
  data/
    builtinWordbooks.ts    内置词库汇总（精通版四上/四下 + PEP 旧版四上/四下 + Hot Keys 经典模式）
    jingtongGrade4Up.ts    人教精通版（三起）四年级上册单词表数据
    jingtongGrade4Down.ts  人教精通版（三起）四年级下册单词表数据
    importer.ts            TXT / CSV / TSV / JSON 词库解析器
    storage.ts             词库 / 成绩 / 设置的本地持久化
  game/
    engine.ts              打字引擎：判定、连击、FEVER、计分、粒子与结算
    keyboardLayout.ts      透视键盘几何投影、键位布局与点击命中测试
    renderer.ts            Canvas 场景渲染：舞台、3D 字母、粒子、键盘、镜头
    glyphs.ts              烘焙字母 / 切片 / 碎块贴图绘制辅助
    glyphMeta.ts           字母图集元数据（由 bake_letters.py 生成，勿手改）
    uiScale.ts             窗口尺寸 → 全局缩放系数
    assets/                烘焙字母、切片、碎块图集 PNG
  audio/sfx.ts             运行时 WAV 合成与音效播放
  components/
    AppTitleBar.tsx        一体化透明标题栏（品牌 + 自绘窗口按钮）
    GameHud.tsx            顶部 HUD：单元信息、关卡进度、队列、双语辅助条、工具栏
    GameKeyBinder.tsx      硬件键盘按键绑定（含 Space 通关）
    ClearedOverlay.tsx     通关结算浮层
    WordbookModal.tsx      词库 / 单元选择、成绩与单词表弹窗
    ImportModal.tsx        自定义导入弹窗（文件选择 / 示例 / 粘贴 / 实时预览）
tools/
  bake_letters.py          烘焙 3D 字母 / 切片 / 碎块图集与 glyphMeta.ts
  make_icon.py             生成 icon.png 应用图标
  preview.py               生成字母贴图预览图（开发辅助）
```

## 开发与资源生成

### 测试

```bash
nsh test                      # 无头测试：解析器 + 桌面交互（11 项）
nsh test --target windows     # 在 Windows 桌面渲染下运行，可配合 app.screenshot() 生成真实截图
```

覆盖范围：

- 词库解析器：多单元 PEP 文本、带 UTF-8 BOM 的 CSV、JSON 词库。
- 桌面交互：启动与双语标题展示、硬件键盘输入与单词推进、双语模式循环切换、弹窗导入并通关结算、`Picker` 文件选择导入、Space 键通关进入下一单元、本地存储词库恢复。

### 重新生成字母贴图（可选）

```bash
python tools/bake_letters.py
```

依赖 Python 3 与 `Pillow`、`numpy`、`scipy`。默认字体路径为 `C:/Windows/Fonts/seguibl.ttf`（Segoe UI Black），在其他系统上请先修改脚本顶部的 `FONT_PATH`。

### 重新生成应用图标（可选）

```bash
python tools/make_icon.py
```

依赖 `Pillow`、`numpy`、`scipy`；产物为 `icon.png`（1024×1024 RGBA）。设计元素：深石墨圆角底板 + 奶油色 3D 立体 `W` + 斜向橙色熔缝裂痕与火花。

## 数据存储

通过 NSH 的 `Storage` 保存在应用数据目录，键名保持 `hotkeys:*` 前缀以兼容早期版本：

| 键名 | 内容 |
| --- | --- |
| `hotkeys:customWordbooks` | 自定义导入的词库列表 |
| `hotkeys:records` | 各单元成绩（最佳 WPM / 准确率 / 星级 / 得分） |
| `hotkeys:settings` | 当前词库 / 单元、显示模式、大小写、静音、乱序、标点选项 |

## 致谢与声明

> 本项目的**代码**以 MIT 协议开源，见文末 [开源协议](#开源协议)。
- **灵感与参考**：[Guido Rosso — Hot Keys](https://rive.app/realm/?post=hot-keys-aoxnto)（原版 3D 打字机质感与关卡词汇）。
- **框架**：[NSH](https://nsh.dev/docs/) —— 用 TSX 写原生桌面应用的框架，本项目的窗口、Canvas、文件选择、存储与测试均基于其 API。
- **字体**：烘焙贴图基于 Windows 系统字体 Segoe UI Black 生成；仓库未分发字体文件，内置 PEP 词库与示例整理自公开教材内容，仅供学习与交流使用。如用于商业用途，请自行确认相关字体与教材内容的授权许可。

> 上述字体贴图、内置教材词库与第三方灵感/名称仅作说明与致谢；MIT 协议覆盖本项目自有代码，不构成对第三方字体、教材内容或商标的权利授予。

## 开源协议

本项目代码基于 [MIT License](LICENSE) 开源：

```text
MIT License

Copyright (c) 2026 WORDFORGE

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

完整文本见仓库根目录 [`LICENSE`](LICENSE)。
