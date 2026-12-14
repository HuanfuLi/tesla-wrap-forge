# tesla-wrap-forge

把角色美术图和一句需求变成**特斯拉 Paint Shop 车贴**，也就是车机 Toybox → Paint Shop 里显示的自定义车贴 PNG。图案跨过车门缝、绕到车的另一面也能对齐，不会在接缝处断开。

[English](README.md)

![旋转展示的 Model 3，二次元车贴跨过车门和引擎盖](docs/images/turntable.webp)

**两分钟演示视频：[哔哩哔哩](https://www.bilibili.com/video/BV1pTCQzrEPW/) · [YouTube（英文版）](https://youtu.be/PD8IhxaD1EI)**

上图用本仓库在 2017–2023 款 Model 3 上做成：输入是三张原创角色（AI 生成）的图和一句话需求，agent 一共生成了六轮，直到全部检查通过。

- **用你自己的订阅**：图片在你已经付费的网页应用里生成，即 Google AI Studio、Gemini App 或 ChatGPT。不需要 API key。
- **用你自己的 agent**：支持 Claude Code、Codex、Antigravity、OpenCode。你只需要把图丢进去、说出需求，其余全由 agent 完成。
- **所有有对应 3D 车模的特斯拉车型**，见[支持的车型](#支持的车型)。

![灰模图和分区图](docs/images/ortho6b_clay_and_zones.png)

## 为什么要做这个

Paint Shop 车贴是一张 1024×1024 的 PNG，按车的 UV 模板排布，模板由几十块互相独立的车身面板组成。大多数生成工具让生图模型直接在模板上画，每块面板各画各的，结果角色在每道门缝处都被切断、画重复或错位。

本项目改成**在车上设计**：

1. 把真实车模渲染成一张图里的六个正交灰模视角（上图左）：左侧、右侧、俯视引擎盖、俯视后备箱、车头、车尾。另附一张分区图（上图右），标出哪里可以画脸和文字。
2. 生图模型把这一整张图重绘成完整的车贴设计，所以六个视角是一致的。
3. 脚本把画好的图烘焙回 3D 车模，写进特斯拉的 UV 模板，再导出 PNG。

**代码从不画画。**车上的每一种颜色都来自生成的图。代码只按车的几何决定每块车面从哪个视角取色。

## 使用方式

**把仓库 clone 到本地，在仓库目录里打开你的 AI agent，直接提需求。**

这个仓库是一个工作区，不是插件。agent 会从目录里读取项目说明（`AGENTS.md` / `CLAUDE.md`）和流程 skill（`.agents/skills/tesla-wrap-forge/`），运行仓库里的 Node 脚本，结果写到 `out/`。

它不通过插件市场或 skill 市场分发，因为光有 skill 完成不了工作。它还需要：
- 仓库里的脚本；
- 安装时下载到本地的车模；
- 你放在 `refs/` 里的参考图；
- 一个输出目录。

## 需要什么

- Windows、macOS 或 Linux。目前完整跑通过的组合是 Linux + Claude Code + AI Studio + Model 3 2017–2023。Windows、macOS、
  Gemini App、ChatGPT 和其他车型还没有用真实设计完整跑过，欢迎反馈。
- Node.js 20 或更新版本，以及 git。不需要别的，所有脚本都是 Node。
- **一个 agent**：

  | Agent | 从哪里找到 skill | 操作生图网站的浏览器工具 | 测试情况 |
  |---|---|---|---|
  | [Claude Code](https://claude.com/claude-code) | `.claude/skills/`（同步的完整副本）+ `CLAUDE.md` | Claude in Chrome 或 Chrome DevTools MCP | 完整流程 |
  | [Codex](https://developers.openai.com/codex) | `.agents/skills/` + `AGENTS.md` | Chrome DevTools MCP | 能加载 skill 和规则 |
  | [Antigravity](https://antigravity.google) | `.agents/skills/` + `AGENTS.md` | Chrome DevTools MCP | 能加载 skill 和规则 |
  | [OpenCode](https://opencode.ai) | `.agents/skills/` 或 `.claude/skills/` + `AGENTS.md` | Chrome DevTools MCP | 能加载 skill 和规则 |

  agent 一律在**你自己已登录的 Chrome** 里操作生图网站，这样用的才是你的订阅额度。没有 Chrome DevTools MCP 的 agent 就用 computer use 操作你的桌面。绝不用无头浏览器或 agent 自带的浏览器。
- **一个你已登录的生图网站**：

  | 网站 | 说明 |
  |---|---|
  | Google AI Studio | 最推荐。Gemini Nano Banana，可以设置 2:3 比例，每天有少量免费额度 |
  | Gemini App | 同一个模型，走 Google AI 订阅 |
  | ChatGPT | 备用。它容易重画俯视图，还会改变车形 |

## 支持的车型

| `<car>` | 车型 | 模板（`vendor/custom-wraps/`） |
|---|---|---|
| `model3_classic` | Model 3 2017–2023 | `model3` |
| `model3_2024` | Model 3 2024+ 标准版 / 长续航 | `model3-2024-base` |
| `model3_2024_performance` | Model 3 2024+ 高性能版（近似*） | `model3-2024-performance` |
| `modely_classic` | Model Y 2020–2024 | `modely` |
| `modely_2025_standard` | Model Y 2025+ 标准版 | `modely-2025-base` |
| `modely_2025_premium` | Model Y 2025+ 长续航 | `modely-2025-premium` |
| `modely_2025_performance` | Model Y 2025+ 高性能版（近似*） | `modely-2025-performance` |
| `models_2021` / `models_2025_plaid` | Model S 2021+ / Plaid 2025+ | `models-2021` / `models-2025-plaid` |
| `modelx_2021` | Model X 2021+ | `modelx-2021` |
| `cybertruck` | Cybertruck | `cybertruck` |

所有车型都通过了 `tools/test-pattern.mjs`：把一个在 3D 空间里连续的测试图案画进六视图，烘焙后渲染到车上。覆盖率都是 100%，图案跨过每道缝都没有错位。完整的设计流程已在 `model3_classic` 上端到端跑通。

\* 目前没有带高性能版 UV 的车模，所以用标准版或长续航版的车模，配高性能版的模板（两种模板重合 94%）。只有高性能版才有的面板，由相邻的颜色填充。Model Y L 不支持（没有对应的车模）。

## 教程：做第一张车贴

### 1. 安装（只需一次）

```sh
git clone --recursive https://github.com/HuanfuLi/tesla-wrap-forge.git
cd tesla-wrap-forge
npm ci
npm run setup        # 特斯拉官方模板（git 子模块）+ 车模（约 80 MB，scripts/fetch-meshes.mjs）
```

车模来自 [starbadboy/tesla](https://github.com/starbadboy/tesla) 项目，脚本固定拉取其中一个提交，看起来是特斯拉自己的可视化资源。车模存放在 `assets/meshes/`，不进 git，只能个人使用，不要再分发。

### 2. 放入参考图

把角色美术图直接丢进 `refs/`，文件名随意，数量不限。agent 会逐张查看，自己决定哪个姿势用在哪里。它只在副本上处理，不会改你的文件名。用官方原图的全尺寸版本效果最好。

### 3. 让 agent 连上你的 Chrome（只需一次）

图是在你已登录的 Chrome 里生成的，所以 agent 必须能操作它：

- **Claude Code**：安装 Claude in Chrome 扩展，并在 Claude Code 里启用（参考 Claude in Chrome 的文档）。
- **Codex、OpenCode、Antigravity**（以及不装扩展的 Claude Code）：用 Chrome DevTools MCP。
  1. 在 Chrome 144 或更新版本里打开 `chrome://inspect/#remote-debugging`，开启远程调试。
  2. 把 `npx -y chrome-devtools-mcp@latest --autoConnect` 加成 MCP 服务：
     - Codex：`codex mcp add chrome-devtools -- npx -y chrome-devtools-mcp@latest --autoConnect`
     - OpenCode：写进 `opencode.json`：
       `"mcp": {"chrome-devtools": {"type": "local", "command": ["npx", "-y", "chrome-devtools-mcp@latest", "--autoConnect"]}}`
     - Antigravity：在它的 MCP 设置里添加同一条命令。
  3. 每次连接时 Chrome 会弹窗请你允许。

  开启后 agent 能访问你的浏览器资料，用的时候再开。
- **两种都不支持的 agent**：让它用 computer use 操作你的桌面。

### 4. 提需求

在仓库目录里打开 agent（`claude`、`codex`、`agy`、`opencode`，或用 IDE 打开这个目录），说出你要什么，例如：

> 用 refs 里的图给我的 2023 款 Model 3 做一张车贴，粉白配色，标题 "MY TITLE"。

agent 会按 skill 的流程走：

1. 认出车型，查看你的参考图，给两侧和引擎盖各挑一个姿势，规划构图：每侧一个主角，引擎盖放肖像，标题作为大图形。只有拿不准的地方（比如车的年款）才会问你。
2. 为你的车渲染灰模图和分区图。
3. 填好提示词模板，**把提示词和要上传的文件给你看。你同意之前不会生成任何图。**
4. 在你的 Chrome 里生成图片并保存结果。默认用 AI Studio；想用 Gemini App 或 ChatGPT 的话直接说。
5. 检查这张图：车的位置没有偏移，图案没有画到玻璃或车灯上，脸和文字放在该放的地方。
6. 烘焙（约 45 秒）并导出 PNG，然后从各个方向渲染整车，并放大看转角处。这些渲染图它先自己检查一遍，再连同一个 3D 预览页面一起给你。

每次生成消耗你订阅里的一张图的额度。一张好的初稿通常最多再修改一次。

### 5. 查看与修改

每次出结果，agent 都会给你渲染图和一个 3D 预览页面 `out/<car>/viewer/<名字>.html`：双击就在 Chrome 里打开，可以拖动旋转、切换车衣。它是一个包含车模的单文件，只留着自己看，别外传。想自己给任意一张车衣生成预览：

```sh
node scripts/build-viewer.mjs <car> out/<car>/wrap/MyWrap.png   # 生成 out/<car>/viewer/MyWrap.html
```

要改哪里就直接说，比如「引擎盖的肖像再大一点」「后备箱标题拼错了」。agent 会在同一个对话里发一次修改请求（「其他完全不变，只改……」），然后重新烘焙。

### 6. 装到车上

成品是 `out/<car>/wrap/<Name>.png`：PNG 格式，512–1024 px，不超过 1 MB，文件名最多 30 个字符，只能用 `[A-Za-z0-9_ ]`。有两种方法传到车上：
- 放进 U 盘里名为 `Wraps` 的文件夹；
- 在 Tesla App（v4.59 及以上）里上传：Creations → Wrap → Upload。PNG 要作为文件传到手机上（数据线、AirDrop、网盘、存到「文件」App），不要经过相册或聊天软件，它们可能把图转成 JPEG，App 就会报「必须是 PNG」。

然后在车机上打开 **Toybox → Paint Shop → Wraps** 选用。

## agent 运行的命令

```sh
CAR=model3_classic
node scripts/render-layout.mjs $CAR ortho6b            # -> out/$CAR/layouts/ortho6b.png + ortho6b_zones.png
# 用 prompts/ortho6b.txt 写提示词 -> 在你的 Chrome 里生成 -> 用 XFER 按钮保存，或者：
node tools/inbox.mjs $CAR mywrap_0                     # 把最新下载的图放进 out/$CAR/inbox/mywrap_0.jpg
node scripts/check-output.mjs $CAR ortho6b out/$CAR/inbox/mywrap_0.jpg
node scripts/register.mjs $CAR ortho6b out/$CAR/inbox/mywrap_0.jpg     # 只有某个视角偏了才需要
node scripts/bake.mjs $CAR ortho6b out/$CAR/inbox/mywrap_0.jpg out/$CAR/bake/mywrap.png
node scripts/export.mjs $CAR out/$CAR/bake/mywrap.png MyWrap
node scripts/preview.mjs $CAR out/$CAR/wrap/MyWrap.png --base front_left_34 rear_right_34 hood_front trunk_rear
```

设计规则（每块面板放什么、哪些地方要避开、文字怎么放）见 [`.agents/skills/tesla-wrap-forge/references/design.md`](.agents/skills/tesla-wrap-forge/references/design.md)。

## 常见问题

- **`check-output` 报 FAIL**：
  - 轮廓 IoU 低于 0.98：模型移动或缩放了某个视角。先跑 `register.mjs`，还不行就重新生成。
  - 图案画到车窗上，或者车标、车牌上及其周围有文字或图案：都是真问题，agent 会发修改请求修掉。车灯、轮毂被重画只作提示。具体位置看 `.check.png` 叠加图。
- **`bake` 报 "aspect mismatch"**：网站返回的图不是 2:3。设置或在提示词里写明 2:3 后重新生成，不要裁剪或填充。
- **车上有毛边、接缝或糊的地方**：不要盖住它，先追查。`node tools/debug/trace-texel.mjs <sheet> x,y` 会显示每个视角给这个纹素读的是图里哪个像素。详见 [`references/bake.md`](.agents/skills/tesla-wrap-forge/references/bake.md)。
- **额度用完**：等额度恢复，或换另一个你已登录的网站。
- **想先验证车型、不花生图额度**：`node tools/test-pattern.mjs <car>`。

## 目录结构

| 路径 | 内容 |
|---|---|
| `AGENTS.md`、`CLAUDE.md` | 给 agent 的项目说明（`CLAUDE.md` 引用 `AGENTS.md`） |
| `.agents/skills/tesla-wrap-forge/` | 流程 skill：步骤、设计规则、生图网站、烘焙原理 |
| `refs/` | 把参考图丢进来（不进 git） |
| `prompts/` | 提示词模板：首次生成和修改 |
| `scripts/` | 灰模图、检查、配准、烘焙、导出、渲染、3D 查看器、车模下载、UV 校验 |
| `src/` | glTF 加载和车型配置、光栅化、机位和布局、分区、接缝、表面填充、装饰条槽位 |
| `tools/` | `recv.mjs` + `xfer_inject.js`（传图）、`serve.mjs`（查看器）、`inbox.mjs`（从下载文件夹取图）、`contact-sheet.mjs`（参考图总览）、`test-pattern.mjs`、`debug/` |
| `vendor/custom-wraps` | 特斯拉官方模板（子模块） |

## 法律

- 本仓库的代码和文档采用 MIT 许可（`LICENSE`）。
- **以下内容不在这个许可范围内**：
  - 特斯拉官方模板（`vendor/custom-wraps`，子模块，适用特斯拉的条款）；
  - 车模：由脚本下载，不属于本仓库。不要再分发车模，也不要分发内嵌了车模的东西，比如构建好的查看器；
  - 角色美术：版权归原作者。没有授权的话，用别人的角色做的车贴只限个人使用；
  - 演示渲染图 `docs/images/turntable.webp`：画面里有特斯拉的车身造型和我们的演示角色。
- 本项目与 Tesla, Inc.、Google、OpenAI、Anthropic 没有任何关联，也未获得它们的认可。
