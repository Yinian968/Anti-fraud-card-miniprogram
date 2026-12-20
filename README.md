# 三十天温柔狩猎 · 微信小程序（v1）

> 王权式反诈卡牌：左右滑动卡牌做出选择，每张牌结算后**立即判定**，四维触线即结束。
> 技术栈：原生微信小程序 + 微信云开发（云数据库 / 云函数）+ 分享海报（canvas 2D + 小程序码）。
> **v1 范围**：手动关卡（`level_02`，20 回合）+ 云端战绩 + 分享海报；**不含 AI 功能**（AI 生成 / AI 分析按 v2 方案在后续阶段接入）。

> **新成员 / 接手的 AI 请先读：[docs/工作总结与交接说明.md](docs/工作总结与交接说明.md)**（项目历史、关键决策、当前状态、AI 阶段路线、交接 Prompt）。

## 快速开始

1. 用 **微信开发者工具** 打开本项目目录（AppID：`wxaec8fe6efb64c79a`，已写在 `project.config.json`）。
2. 确认云环境为 `demo-1216-d2gn0d2onbfff6954`（已写在 `miniprogram/app.js` 的 `ENV_ID`）。
3. 按 **[docs/云开发操作清单.md](docs/云开发操作清单.md)** 做 4 步（约 10 分钟）：
   - 建 5 个集合：`packs`、`pack_versions`、`users`、`runs`、`run_steps`；
   - 权限用控制台预设：`packs` / `pack_versions` 选 **ADMINWRITE**（所有人可读、仅管理端可写），`users` / `runs` / `run_steps` 选 **ADMINONLY**（只有云函数/管理端能读写）；
   - 导入 `content/import/packs.json`、`content/import/pack_versions.json`（`.json` 扩展名 + JSON Lines 内容，每行一个对象；同内容 `.jsonl` 也在同目录）；
   - 右键上传并部署云函数 `api`、`qrcode`（选「云端安装依赖」）。
4. 点「编译」即可玩。

> 没配云开发也能玩：小程序会回退到包内兜底关卡 `miniprogram/data/level_02.pack.js`，只是战绩不上云。
> 云端读库失败 / 云函数未部署时会静默降级并打日志，不影响本地游玩与存档。

## 目录结构

```
demo1216/
├─ miniprogram/                    小程序
│  ├─ app.js / app.json / app.wxss 入口（云环境初始化、全局样式/配色）
│  ├─ pages/
│  │  ├─ index/                   标题屏（继续 / 开始 / 关于 / 分享）
│  │  ├─ game/                    游戏屏（拖拽、数值栏、结果、结局、海报入口）
│  │  └─ poster/                  海报页（canvas 2D 绘制 + 保存相册）
│  ├─ lib/
│  │  ├─ engine.js                纯逻辑引擎（单源，同步到云函数 api）
│  │  ├─ store.js                 wx.storage 存档
│  │  ├─ pack.js                  关卡包加载（云数据库 → 缓存 → 包内兜底）
│  │  └─ api.js                   云函数调用 + 弱网 outbox
│  ├─ data/level_02.pack.js       离线兜底关卡包（CommonJS 模块，require 用）
│  └─ assets/art/                 沿用 Web 版的 SVG 素材（11 个）
├─ cloudfunctions/
│  ├─ api/                        login / startRun / submitStep / myRuns（含同步的 engine.js）
│  └─ qrcode/                     wxacode.getUnlimited 生成海报小程序码
├─ content/                       关卡内容管线（md2pack / validate / tests / import）
│  └─ README.md                   模板写法、校验规则、命令
├─ docs/
│  └─ 云开发操作清单.md            控制台逐步操作 + 验收清单 + FAQ
├─ project.config.json            AppID / 目录结构（已改）
└─ project.private.config.json    开发者工具本地配置（不入库）
```

## 游戏规则（数据驱动，全部在 `content/levels/level_02.md` 的「四维账本」里）

- 四维：**信任** 40 / **警觉** 25 / **信息** 15 / **资产** 2000；范围：0-100、0-100、0-100、0-2000。
- 每回合（20 回合 × 四幕各 5）：◁ 左滑 / ▷ 右滑两个选项，带数值；▷ 有回话 + 危险卡（E 卡只记录、不结束）；第 5/10/14/17 回合 ▷ 后会多一张**追问卡**（再选一次，同样立即结算）。
- **立即判死**：每次选择（含追问）结算后夹取数值，再按判死顺序 **G1 → G3 → G7** 检查：
  - 信任 = 100 → **G1 交出**
  - 警觉 = 0 → **G3 不设防**
  - 资产 = 0 → **G7 骗光**
  - （信息维度当前没有失败线；G2/G4/G5/G6 已因结构性不可达删除，见 `content/README.md`）
- 走完 20 回合且全程未触线 → **W1 完美防御**。
- 结局页：生成分享海报（带小程序码；未发布正式版时为占位）、再玩一次、返回首页。

## 数据与云端

| 集合 | 文档 | 说明 |
| --- | --- | --- |
| `packs` | `_id = level_02` | `status=published, currentVersion=1` |
| `pack_versions` | `_id = level_02_v1` | `payload`（整包 JSON）+ `payloadHash` |
| `users` | `_id = OPENID` | 首次 login 自动建 |
| `runs` | 每次开局一条 | `roundIndex/seq/meters/dangerCodes/endingCode/status...` |
| `run_steps` | `_id = runId_回合号` | 每步选择、Before/After 数值、危险卡、时长，幂等 |

- 客户端读内容集合（安全规则只允许读 `status=published`），玩家写操作全部走 `api` 云函数（自动取 OPENID）。
- 云函数用与小程序的**同一份 `engine.js`** 独立重算每一步，不信任客户端数值；同一步重复提交幂等返回。
- 弱网：提交失败的步骤进本地 outbox，回到小程序 / 下次成功后自动补发；开局若云函数失败则本局不计云端战绩。

## 内容管线（改关卡 / 加关卡）

在项目根执行（详见 [content/README.md](content/README.md)）：

```bash
node content/scripts/md2pack.mjs content/levels/level_02.md --out content/levels/level_02.pack.json
node content/scripts/validate.mjs content/levels/level_02.pack.json --report content/levels/level_02.validate.json
node content/tests/test.mjs
node content/tests/test-cloud-api.mjs
node content/tests/test-miniprogram-sim.mjs
node content/scripts/build-import.mjs
node content/scripts/sync-shared.mjs
```

- 改了 `miniprogram/lib/engine.js` 或 pack：**务必跑 `sync-shared.mjs`**（会同步到 `cloudfunctions/api/engine.js` 和 `miniprogram/data/`）。
- 改了 `level_02.md` 并重新生成 pack 后：要重新导入云数据库的 `pack_versions`（`packs.jsonl` 的 `currentVersion` 不变时可不动 `packs`）。

## 测试现状

| 测试 | 覆盖 | 结果 |
| --- | --- | --- |
| `content/tests/test.mjs` | md2pack 解析、校验器 PASS、引擎（全◁→W1、全▷→第4回合G3、追问、存档）、9 项篡改反向 | 38 通过 |
| `content/tests/test-cloud-api.mjs` | 云函数 api：登录、开局、20 步通关、幂等、越权拒绝、追问、非法入参 | 22 通过 |
| `content/tests/test-miniprogram-sim.mjs` | 页面逻辑仿真：读档/继续、全◁通关、追问流程、全▷立即判死、海报数据 | 31 通过 |

## 已知限制 / 后续

- **海报小程序码**：`wxacode.getUnlimited` 生成的小程序码默认打开**正式版**；小程序未发布时扫码打不开，海报会显示占位（代码已就绪，发布后验证即可）。开发期想测可把 `miniprogram/pages/poster/poster.js` 里 `envVersion` 改成 `'trial'` / `'develop'`。
- **字体**：Web 版 `NotoSansHans-Medium.otf` 有 8.4MB，放不进小程序包，所以中文用系统字体；英文字体也未内置。
- **素材**：只带了 11 个 SVG（背景、卡背、2 个骗子立绘、骷髅、5 张结局插画、won 等），沿用 Web 版配色与版式。
- **角色立绘写死为「内部渠道 · 老陈」**（`pages/game/game.wxml` 的 `card__who`），将来多关卡可放到 pack meta 里做数据驱动。
- **AI（v2 方案后续阶段）**：`reports / skills / gen_jobs` 集合、`genPack / cronGen / genAnalyze` 云函数、DeepSeek 环境变量、四道闸门与分段生成状态机——v1 全部未做，接口与 schema 已为此预留（pack JSON、`run_steps` 明细）。
