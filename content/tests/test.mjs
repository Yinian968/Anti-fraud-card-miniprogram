#!/usr/bin/env node
/**
 * 关卡内容管线自测：
 *   1. md → pack 解析（数量、结局表）
 *   2. 校验器对 level_02 应 PASS
 *   3. 引擎行为：全 ◁ 到 W1；全 ▷ 在第 4 回合触警觉 0 → G3；追问流程；立即判死
 *   4. 反向测试（篡改数据，校验器必须报错）：
 *      - 单卡三维合计超限
 *      - 删除结局 / 结局表与规则不一致
 *      - 引用未定义危险卡
 *      - 触达“未绑定失败线”的边界（信息=0）
 *
 * 运行：node content/tests/test.mjs
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { parseLevel, payloadHash } from '../scripts/md2pack.mjs'
import { validatePack } from '../scripts/validate.mjs'

const require = createRequire(import.meta.url)
const engine = require('../../miniprogram/lib/engine.js')
const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')

let passed = 0
let failed = 0
function ok(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`) }
  else { failed++; console.error(`  ✗ ${msg}`) }
}
function deepClone(o) { return JSON.parse(JSON.stringify(o)) }

const md = readFileSync(resolve(root, 'levels/level_02.md'), 'utf8')
const { pack, stats } = parseLevel(md, { code: 'level_02' })

// ---------- 1. 解析 ----------
console.log('\n[1] md2pack 解析')
ok(stats.rounds === 20, `回合数 = 20 (实际 ${stats.rounds})`)
ok(stats.followups === 4, `追问数 = 4 (实际 ${stats.followups})`)
ok(stats.dangerCards === 24, `危险卡 = 24 (实际 ${stats.dangerCards})`)
ok(stats.endings === 4, `结局 = 4 (实际 ${stats.endings})`)
ok(JSON.stringify(Object.keys(pack.endings).sort()) === JSON.stringify(['G1', 'G3', 'G7', 'W1']), '结局表 = G1/G3/G7/W1')
ok(pack.meta.totalRounds === 20, 'meta.totalRounds = 20')
ok(pack.meta.judgeOrder.join('>') === 'G1>G3>G7', `判死顺序 = ${pack.meta.judgeOrder.join('>')}`)
ok(pack.meta.meters.find((m) => m.key === 'info').fail === null, 'info 维度无失败线（G5 已删）')
ok(/^[0-9a-f]{64}$/.test(payloadHash(pack)), 'payloadHash 为 sha256')

// ---------- 2. 校验器 PASS ----------
console.log('\n[2] validatePack(level_02)')
const res = validatePack(pack)
ok(res.ok, `校验通过${res.ok ? '' : '：' + res.errors.join('; ')}`)
if (res.report) {
  const r = res.report.reachability
  ok(r.winReachable, 'W1 可达')
  ok(Object.keys(r.endings).sort().join(',') === 'G1,G3,G7,W1', `可达结局 = ${Object.keys(r.endings).sort().join(',')}`)
  ok(res.report.stats.rounds === 20, 'report.rounds = 20')
}

// 辅助：用引擎把一串决定跑完
function runDecisions(packObj, decisions) {
  let s = engine.start(packObj)
  s = engine.continueGame(packObj, engine.chooseSide(packObj, s, decisions.shift()))
  let guard = 0
  while (s.phase !== 'ended' && guard++ < 100) {
    if (s.phase === 'followup') {
      const fs = decisions.shift() || 'left'
      s = engine.chooseFollowup(packObj, s, fs)
      s = engine.continueGame(packObj, s)
    } else if (s.phase === 'choosing') {
      s = engine.chooseSide(packObj, s, decisions.shift())
      if (s.phase === 'result') s = engine.continueGame(packObj, s)
      // followup: 回到循环头处理
    } else {
      throw new Error('unexpected phase ' + s.phase)
    }
  }
  return s
}

// ---------- 3. 引擎行为 ----------
console.log('\n[3] engine 行为')
{
  const s = runDecisions(pack, Array(20).fill('left'))
  ok(s.phase === 'ended' && s.endingCode === 'W1', `全 ◁ → W1（实际 ${s.endingCode}）`)
}
{
  const s = runDecisions(pack, Array(20).fill('right'))
  ok(s.phase === 'ended' && s.endingCode === 'G3', `全 ▷ 立即判死 → G3（实际 ${s.endingCode}）`)
  ok(s.log.length === 4, `全 ▷ 在第 4 回合结束（log=${s.log.length}）`)
  ok(s.meters.alert === 0, `警觉归零（实际 ${s.meters.alert}）`)
}
{
  // 走到 R05 右滑触发追问：先 ◁×4 到 R05，再 ▷ → followup
  let s = engine.start(pack)
  for (let i = 0; i < 4; i++) {
    s = engine.chooseSide(pack, s, 'left')
    s = engine.continueGame(pack, s)
  }
  ok(s.roundIndex === 5 && s.phase === 'choosing', '4 回合后到 R05 choosing')
  const before = { ...s.meters }
  s = engine.chooseSide(pack, s, 'right')
  ok(s.phase === 'followup', 'R05 ▷ 进入追问阶段')
  ok(s.meters.trust === before.trust + 8 && s.meters.asset === before.asset - 1200, '追问前已立即结算主选项数值')
  const afterMain = { ...s.meters }
  const s2 = engine.chooseFollowup(pack, s, 'left')
  ok(s2.phase === 'result', '追问选择后进入 result')
  ok(s2.lastStep.followupSide === 'left' && s2.lastStep.side === 'right', 'lastStep 记录主/追问方向')
  ok(s2.meters.trust === afterMain.trust - 2 && s2.meters.alert === afterMain.alert + 2, '追问选项数值已结算')
  ok(s2.dangerCodes.includes('E24'), `记入危险卡 E24（实际 ${s2.dangerCodes.join(',')}）`)
  ok(s2.lastStep.endingCode === null, 'R05 未触线')
  const s3 = engine.continueGame(pack, s2)
  ok(s3.phase === 'choosing' && s3.roundIndex === 6, '继续后进入 R06')
}
{
  // 引擎不修改旧 state
  const s0 = engine.start(pack)
  const snap = JSON.stringify(s0)
  engine.chooseSide(pack, s0, 'left')
  ok(JSON.stringify(s0) === snap, 'chooseSide 不修改入参 state')
}
{
  // JSON 往返存档
  const s = engine.start(pack)
  const s1 = engine.chooseSide(pack, s, 'left')
  const restored = engine.restore(pack, JSON.parse(JSON.stringify(s1)))
  ok(restored.phase === 'result' && restored.meters.trust === s1.meters.trust, 'restore 能恢复存档')
}

// ---------- 4. 反向测试 ----------
console.log('\n[4] 反向测试（篡改后校验器必须报错）')
function expectError(name, mutate, keyword) {
  const bad = deepClone(pack)
  mutate(bad)
  const r = validatePack(bad)
  const hit = r.errors.some((e) => e.includes(keyword))
  ok(!r.ok && hit, `${name} → 报错含「${keyword}」${r.ok ? '（却通过了！）' : ''}`)
}

expectError('单卡三维合计超限', (p) => { p.rounds[0].choices.left.deltas.trust += 20 }, '超过上限')
expectError('引用未定义危险卡', (p) => { p.rounds[0].choices.right.result.code = 'E99' }, '不存在的危险卡')
expectError('删掉 W1 结局', (p) => { delete p.endings.W1 }, '未定义胜利结局')
expectError('孤立结局（多写一个 G5）', (p) => { p.endings.G5 = { code: 'G5', type: 'fail', name: '透明', condition: '信息触 100', text: 'x' } }, '孤立结局')
expectError('触达未绑定失败线的阈值（信息=0）', (p) => {
  p.meta.meters.find((m) => m.key === 'info').init = 5
  p.rounds[0].choices.left.deltas.info = -5
}, '未绑定失败线')
expectError('判死顺序与破线不一致', (p) => { p.meta.judgeOrder = ['G1', 'G3', 'G5', 'G7'] }, 'G5')
expectError('危险卡图鉴缺项', (p) => { delete p.dangerCards.E13 }, '不存在的危险卡')
expectError('deltas 缺维度', (p) => { delete p.rounds[0].choices.left.deltas.asset }, '不是整数')
expectError('回合数不符', (p) => { p.meta.totalRounds = 19 }, 'totalRounds')

// 反向：修改 md 规则让它指向被删的 G5 → md2pack 应拒绝
console.log('\n[5] md2pack 反向')
{
  let threw = false
  try {
    parseLevel(md.replace('- 判死顺序｜G1 → G3 → G7', '- 判死顺序｜G1 → G3 → G5 → G7'), { code: 'bad' })
  } catch (e) {
    threw = /G5/.test(e.message)
  }
  ok(threw, 'md 判死顺序引用未定义 G5 → 解析失败')
}

console.log(`\n结果: ${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
