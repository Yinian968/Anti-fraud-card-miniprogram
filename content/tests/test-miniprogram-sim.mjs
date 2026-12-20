#!/usr/bin/env node
/**
 * 小程序页面逻辑仿真（不需要微信开发者工具）：
 *   用假的 wx / Page 全局对象加载真实的 pages/*.js，
 *   验证：加载兜底包 → 全 ◁ 通关 W1 → 追问流程 → 全 ▷ 立即判 G3 → 存档 → 首页“继续” → 海报数据。
 * 运行：node content/tests/test-miniprogram-sim.mjs
 */
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/* ---------------- 全局 wx / Page mock ---------------- */
const storage = {}
const calls = { cloud: [], nav: [], toasts: [] }
let cloudRunId = 0

global.wx = {
  getStorageSync(k) {
    return storage[k] === undefined ? '' : JSON.parse(JSON.stringify(storage[k]))
  },
  setStorageSync(k, v) {
    storage[k] = JSON.parse(JSON.stringify(v))
  },
  removeStorageSync(k) {
    delete storage[k]
  },
  showShareMenu() {},
  showToast(o) {
    calls.toasts.push(o.title)
  },
  showModal(o) {
    if (o && o.success) o.success({ confirm: true, cancel: false })
  },
  navigateTo(o) {
    calls.nav.push(o.url)
  },
  navigateBack() {},
  reLaunch(o) {
    calls.nav.push('reLaunch:' + (o && o.url))
  },
  cloud: {
    init() {},
    callFunction(opts) {
      const name = opts && opts.name
      const data = (opts && opts.data) || {}
      calls.cloud.push({ name, action: data.action })
      setTimeout(() => {
        let result
        if (name === 'api') {
          if (data.action === 'login') result = { ok: true, data: { firstTime: true, serverTime: new Date().toISOString() } }
          else if (data.action === 'startRun') result = { ok: true, data: { runId: 'run_' + ++cloudRunId } }
          else result = { ok: true, data: { duplicate: false } }
        } else {
          result = { ok: false, error: 'mock: qrcode 未部署' }
        }
        if (opts.success) opts.success({ result })
      }, 0)
    },
    database() {
      return {
        collection() {
          return {
            where() { return this },
            limit() { return this },
            get() { return Promise.reject(new Error('mock offline')) },
          }
        },
      }
    },
  },
}

let capturedPage = null
global.Page = (options) => {
  capturedPage = options
}
global.App = () => {}

function instantiate(options) {
  const inst = Object.assign({}, options)
  inst.data = JSON.parse(JSON.stringify(options.data || {}))
  inst.setData = function (patch) {
    Object.assign(this.data, patch)
  }
  return inst
}

let passed = 0
let failed = 0
function ok(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg) }
  else { failed++; console.error('  ✗ ' + msg) }
}

async function newGamePage(query) {
  delete require.cache[require.resolve('../../miniprogram/pages/game/game.js')]
  require('../../miniprogram/pages/game/game.js')
  const page = instantiate(capturedPage)
  page.onLoad(query || {})
  for (let i = 0; i < 50 && page.data.loading; i++) await wait(10)
  await wait(10)
  return page
}

async function press(page, side) {
  // 通过直接调用按钮 handler 走完整流程（内部有 170ms 滑出动画）
  const before = page.data.view
  if (side === 'left') page.onChooseLeft()
  else page.onChooseRight()
  for (let i = 0; i < 60; i++) {
    await wait(15)
    if (page.data.view !== before && (page.data.view === 'result' || page.data.view === 'followup' || page.data.view === 'ended')) break
  }
}

async function main() {
  console.log('[sim] 首页')
  require('../../miniprogram/pages/index/index.js')
  const index = instantiate(capturedPage)
  index.onLoad()
  index.onShow()
  await wait(30)
  ok(index.data.ready === true, '首页 ready')
  ok(/周野/.test(index.data.packTitle), '首页显示关卡标题：' + index.data.packTitle)
  ok(index.data.hasSave === false, '首次进入没有存档')

  console.log('[sim] 全 ◁ 通关 → W1')
  const page = await newGamePage({ new: '1' })
  ok(page.data.view === 'choosing' && page.data.roundNo === 1, '进入第 1 回合 selecting')
  ok(page.data.meters.length === 4 && page.data.meters[0].zh === '信任', 'HUD 渲染四维')
  ok(calls.cloud.some((c) => c.action === 'startRun'), '开局调用云函数 startRun')
  let guard = 0
  while (page.data.view !== 'ended' && guard++ < 80) {
    if (page.data.view === 'choosing') {
      await press(page, 'left')
      if (page.data.view === 'result') page.onContinue()
    } else if (page.data.view === 'followup') {
      await press(page, 'left')
      page.onContinue()
    } else if (page.data.view === 'result') {
      page.onContinue()
    }
    await wait(5)
  }
  ok(page.data.view === 'ended', '走完 20 回合进入结局页')
  ok(page.data.ending && page.data.ending.code === 'W1', '结局 = W1（' + (page.data.ending && page.data.ending.name) + '）')
  ok(page.data.ending && page.data.ending.isWin === true, 'W1 判定为通关样式')
  ok(page.state.log.length === 20, 'state.log 记录 20 回合')
  ok(calls.cloud.filter((c) => c.action === 'submitStep').length === 20, '每一步都提交了 submitStep（' + calls.cloud.filter((c) => c.action === 'submitStep').length + ' 次）')
  ok(storage.wf_save_v1 && storage.wf_save_v1.state.phase === 'ended', '存档写入 ended 状态')
  page.onPoster()
  ok(calls.nav.some((u) => u === '/pages/poster/poster'), '结局页能跳转海报页')
  ok(storage.wf_poster_data && storage.wf_poster_data.endingName === page.data.ending.name, '海报数据已写入 storage')

  console.log('[sim] 首页读档 / 继续')
  index.syncSave()
  ok(index.data.hasSave === false, 'ended 存档不算“可继续”')
  // 模拟一局进行到第 3 回合
  storage.wf_save_v1 = { packCode: 'level_02', packVersion: 1, runId: 'run_x', state: { roundIndex: 3, phase: 'choosing', meters: { trust: 43, alert: 28, info: 18, asset: 2000 }, dangerCodes: [], endingCode: null, log: [], pending: null, lastStep: null, schemaVersion: 1, packCode: 'level_02', totalRounds: 20 } }
  index.onShow()
  ok(index.data.hasSave === true && /3 \/ 20/.test(index.data.progressText), '进行中存档显示“继续 第 3/20 回合”')
  index.onContinue()
  ok(calls.nav[calls.nav.length - 1] === '/pages/game/game', '点继续跳转游戏页')

  console.log('[sim] 追问流程（读档到第 5 回合）')
  const p2 = await newGamePage({ new: '1' })
  // 手动推进到第 5 回合：◁ ×4
  for (let i = 0; i < 4; i++) {
    await press(p2, 'left')
    ok(p2.data.view === 'result', '第 ' + (i + 1) + ' 回合结果页')
    p2.onContinue()
    await wait(5)
  }
  ok(p2.data.roundNo === 5 && p2.data.view === 'choosing', '到达第 5 回合')
  await press(p2, 'right')
  ok(p2.data.view === 'followup' && p2.data.isFollowup === true, '第 5 回合 ▷ 进入追问')
  ok(/担保/.test(p2.data.question), '追问台词正确渲染')
  await press(p2, 'left')
  ok(p2.data.view === 'result', '追问后进入结果页')
  ok(p2.data.result && p2.data.result.danger && p2.data.result.danger.code === 'E24', '显示危险卡 E24 假担保')
  p2.onContinue()
  await wait(5)
  ok(p2.data.roundNo === 6 && p2.data.view === 'choosing', '继续后进入第 6 回合')

  console.log('[sim] 全 ▷ 立即判死（第 4 回合 G3）')
  const p3 = await newGamePage({ new: '1' })
  for (let i = 0; i < 4; i++) {
    await press(p3, 'right')
    if (p3.data.view === 'result' && p3.data.result && p3.data.result.ending) break
    if (p3.data.view === 'result') p3.onContinue()
    await wait(5)
  }
  ok(p3.data.view === 'result' && p3.data.result && p3.data.result.ending && p3.data.result.ending.code === 'G3', '第 4 回合结果页出现 G3 banner')
  p3.onContinue()
  await wait(5)
  ok(p3.data.view === 'ended' && p3.data.ending.code === 'G3' && p3.data.ending.isWin === false, '结局页 G3')
  ok(p3.data.ending.roundsDone === 4, '结束回合并未跑完：4（实际 ' + p3.data.ending.roundsDone + '）')

  console.log('[sim] 海报页初始化（无数据）')
  delete require.cache[require.resolve('../../miniprogram/pages/poster/poster.js')]
  require('../../miniprogram/pages/poster/poster.js')
  const posterEmpty = instantiate(capturedPage)
  storage.wf_poster_data = undefined
  delete storage.wf_poster_data
  posterEmpty.onLoad()
  ok(!!posterEmpty.data.error, '无海报数据时给出提示')

  console.log(`\n结果: ${passed} passed, ${failed} failed`)
  process.exit(failed ? 1 : 0)
}

main().catch((e) => { console.error(e); process.exit(1) })
