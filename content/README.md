# 关卡内容管线（手写 Markdown → pack JSON → 校验 → 入库）

第一版（v1）不上 AI，关卡数据由手写 `levels/level_02.md` 直接生成。
这条管线同时是以后接 AI 的“验收底座”：**AI 产出最终也要落成同一种 pack JSON，并过同一套校验器**。

## 目录

```
content/
├─ levels/
│  ├─ level_02.md              # 手写关卡模板（已清理：删除不可达结局）
│  ├─ level_02.pack.json       # md2pack 生成的关卡包
│  └─ level_02.validate.json   # 校验报告（可达性/示例路径/统计）
├─ schema/pack.schema.json     # 字段说明（最终裁判是 validate.mjs）
├─ scripts/
│  ├─ md2pack.mjs              # Markdown 解析器
│  ├─ validate.mjs             # 三层校验器（结构/数值/规则）
│  ├─ build-import.mjs         # 生成云开发导入文件 + 小程序兜底包
│  └─ sync-shared.mjs          # 同步 engine.js 到云函数、pack 到 miniprogram/data
├─ tests/
│  ├─ test.mjs                 # 解析/校验/引擎/篡改反向测试
│  └─ test-cloud-api.mjs       # 云函数 api 的内存假数据库测试
└─ import/
   ├─ packs.json / packs.jsonl          # 同内容：JSON Lines（每行一个对象）
   └─ pack_versions.json / pack_versions.jsonl
```

## 常用命令（在项目根 `D:\Anti-Fraud\demo1216` 执行）

```bash
# 1. md → pack JSON
node content/scripts/md2pack.mjs content/levels/level_02.md --out content/levels/level_02.pack.json

# 2. 校验（结构/数值/可达性），可同时写报告
node content/scripts/validate.mjs content/levels/level_02.pack.json --report content/levels/level_02.validate.json

# 3. 测试
node content/tests/test.mjs
node content/tests/test-cloud-api.mjs

# 4. 生成云开发导入文件 + 小程序离线兜底包
node content/scripts/build-import.mjs

# 5. 同步共享文件（改了 engine.js / pack 后务必执行）
node content/scripts/sync-shared.mjs
```

> 注意顺序：改完 `md` 或 `engine.js` 后按 1→2→3→4→5 走一遍。
> `build-import.mjs` 每次都会重新生成 `packs.jsonl`（新的时间戳）——只有需要重新导入时才跑。

## 本版对 level_02.md 做的改动

| 改动 | 原因 |
| --- | --- |
| 删除 G2 断线、G4 惊弓、G6 空局 | 结构上不可达（信任最低 21、警觉最高 79、信息只增不减） |
| 删除 G5 透明（信息触 100） | 按“选择后立即判死”：信息只能靠 ▷ 增长，而 ▷ 同时降警觉，警觉先归零（G3）——G5 同样到不了 |
| 规则写进 md：范围、破线、判死顺序 G1→G3→G7、判定时机（立即）、单卡上限 | 规则由数据文件自己声明，解析器/引擎/校验器读取，不写死在代码 |
| 危险卡与结局区分 | `☠【E..】` 只是危险卡记录（不结束游戏）；只有 G / W1 才结束本局 |
| 说明里明确 E04→G7、E01→G1 仅作导览标注 | `endingHint` 只用于展示，不参与判定 |

**保留结局：W1 / G1 / G3 / G7。** 若后续想恢复“信息触 100 → G5 透明”，
需要改数据（例如调低信息失败线、改初始值或调数值让信息先到顶），改完重新跑 `validate` 会立刻告诉你能不可达。

## 手写关卡模板要点（写新关卡照 level_02.md 抄）

- `## 1｜四维账本`：
  - `- 起始｜信任 40｜警觉 25｜信息 15｜资产 2000`
  - `- 范围｜信任 0-100｜警觉 0-100｜信息 0-100｜资产 0-2000`
  - `- 单卡上限｜两个选项的三维变动绝对值合计 ≤30（资产另记）`（三维 = 非资产维度）
  - `- 破线｜信任=100 → G1｜警觉=0 → G3｜资产=0 → G7（触线立即判负）`（没有失败线的维度不写，如当前的信息）
  - `- 判死顺序｜G1 → G3 → G7`
  - `- 胜利｜走完 20 张且四维未破 → W1`
  - `- 判定时机｜每次选择（含追问选项）结算后立即判定，触线即结束本局`
- `## 2｜主线棋盘`：回合嵌套大纲（一层 4 空格）：
  - `- 【NN·标题】〔承接：…〕「骗子台词」`
    - `- ◁「选项」〔三维±n … 资产±n〕` → `- 「回话」` → `- ↩ 并入回 NN+1`（或 `☠【E.. 名】旁白`）
    - `- ▷「选项」〔…〕` → `- 「回话」` → `- ☠【E.. 名】旁白`
    - 有追问的回合：▷ 后不写回话，直接写 `- 【追问NN·标题】「台词」`，其下再写 ◁/▷ 两组选项+回话+结算（缩进比回合 +12/+16/+20）
    - 下一张牌 `- 【NN+1·标题】…` 写在上一回合同一缩进层级（+4）
- `## 3｜结局`：`- 🏆W1 名字（条件）｜文案`、`- ☠G1 名字（条件）｜文案`
- `## 4｜手法索引`：`- E01 验证码｜来源｜回NN`（与正文 E 卡一一对应，校验器会对账）

## 校验器会拦什么（实测通过 38 项自测 + 9 项篡改反向）

- 结构：回合数/编号、双选项、追问只能在 ▷ 下、结局表与破线/判死顺序一致、孤立结局、E 卡图鉴与引用一致。
- 数值：deltas 必须是整数且维度齐全；主选项 + 追问的“三维绝对值合计”各自 ≤ 上限；初值在范围内。
- 规则：用 **真实运行时引擎**（`miniprogram/lib/engine.js`）做 BFS 枚举全部可达状态：
  - 每个定义结局必须可达（当前 G1、G3、G7、W1）；
  - 不允许触发未定义结局；
  - 三维维度上“没有绑定失败线的边界”一旦被任意路径触达即报错（删掉 G2/G4/G6/G5 后的安全网）。

## 数据模型摘要（pack JSON，schemaVersion = 1）

- `meta.meters[]`：`key/zh/init/min/max/fail({op,value,ending}|null)/countInCap`
- `meta.judgeOrder[]`、`meta.winEnding`、`meta.singleCardCap({sumAbsMax, meters})`、`meta.acts[]`
- `rounds[]`：`id(rNN)/index/title/carry/question/act/choices{left,right}/followup|null`
  - choice：`side/text/deltas{四维整数}/reply/result`
  - result：`{type:'merge', text}` 或 `{type:'danger', code,name,narration}`
- `dangerCards{}`：按 E 码去重（`code/name/narration/endingHint?`）
- `endings{}`：`code/type(name win|fail)/name/condition/text`
- `payloadHash`：canonical JSON（key 排序）的 sha256，存于 `pack_versions.payloadHash`
