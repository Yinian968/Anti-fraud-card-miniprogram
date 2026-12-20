#!/usr/bin/env node
/**
 * 云函数 api（login / startRun / submitStep / myRuns）本地模拟测试。
 * 用内存假数据库 + 假 wx-server-sdk 替换 require，不需要真实云环境。
 * 运行：node content/tests/test-cloud-api.mjs
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const Module = require('node:module')
const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const pack = JSON.parse(readFileSync(resolve(root, 'content/levels/level_02.pack.json'), 'utf8'))

/* ---------------- 内存假数据库 ---------------- */
const store = { users: {}, runs: {}, run_steps: {}, packs: {}, pack_versions: {} }
store.packs.level_02 = { _id: 'level_02', code: 'level_02', status: 'published', currentVersion: 1, title: pack.meta.title }
store.pack_versions.level_02_v1 = {
  _id: 'level_02_v1', packId: 'level_02', packCode: 'level_02', version: 1,
  status: 'published', payload: pack, payloadHash: 'test',
}
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
let seqId = 0

function docRef(coll, id) {
  return {
    async get() {
      const v = store[coll] && store[coll][id]
      if (!v) throw new Error('document not exist: ' + coll + '/' + id)
      return { data: clone(v) }
    },
    async set({ data }) {
      store[coll][id] = Object.assign({ _id: id }, clone(data))
      return { _id: id }
    },
    async update({ data }) {
      const cur = store[coll] && store[coll][id]
      if (!cur) throw new Error('document not exist: ' + coll + '/' + id)
      Object.assign(cur, clone(data))
      return { updated: 1 }
    },
  }
}
function collection(coll) {
  if (!store[coll]) store[coll] = {}
  return {
    doc: (id) => docRef(coll, id),
    async add({ data }) {
      seqId += 1
      const id = coll + '_' + seqId
      store[coll][id] = Object.assign({ _id: id }, clone(data))
      return { _id: id }
    },
    where(cond) {
      const q = {
        _order: null,
        _limit: 20,
        orderBy(field, dir) { q._order = { field, dir }; return q },
        limit(n) { q._limit = n; return q },
        async get() {
          let list = Object.values(store[coll]).filter((d) =>
            Object.keys(cond).every((k) => d[k] === cond[k])
          )
          if (q._order) {
            const { field, dir } = q._order
            list = list.slice().sort((a, b) => {
              const av = a[field] instanceof Date || typeof a[field] === 'string' ? String(a[field]) : a[field]
              const bv = b[field] instanceof Date || typeof b[field] === 'string' ? String(b[field]) : b[field]
              return (av > bv ? 1 : av < bv ? -1 : 0) * (dir === 'desc' ? -1 : 1)
            })
          }
          return { data: list.slice(0, q._limit).map(clone) }
        },
      }
      return q
    },
  }
}
let currentOpenid = 'openid_A'
const fakeCloud = {
  DYNAMIC_CURRENT_ENV: 'test-env',
  init() {},
  getWXContext() { return { OPENID: currentOpenid } },
  database() { return { collection } },
}
const origLoad = Module._load
Module._load = function (request, parent, isMain) {
  if (request === 'wx-server-sdk') return fakeCloud
  return origLoad.apply(this, arguments)
}

const api = require('../../cloudfunctions/api/index.js')
const call = (action, payload) => api.main({ action, payload })

let passed = 0
let failed = 0
function ok(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg) }
  else { failed++; console.error('  ✗ ' + msg) }
}

async function main() {
  console.log('[cloud api] login')
  let r = await call('login', {})
  ok(r.ok && r.data.firstTime === true, '首次 login 创建用户')
  ok(store.users.openid_A && store.users.openid_A._openid === 'openid_A', 'users 文档以 OPENID 为 _id 并带 _openid')
  r = await call('login', {})
  ok(r.ok && r.data.firstTime === false, '再次 login 不重复创建')

  console.log('[cloud api] startRun + 全 ◁ 通关（20 步）')
  r = await call('startRun', { packCode: 'level_02', packVersion: 1, schemaVersion: 1 })
  ok(r.ok && r.data.runId, 'startRun 返回 runId')
  const runAllLeft = r.data.runId
  let meters = r.data.meters
  ok(meters.trust === 40 && meters.alert === 25 && meters.info === 15 && meters.asset === 2000, '初始四维正确')

  for (let i = 1; i <= 20; i++) {
    const res = await call('submitStep', { runId: runAllLeft, roundIndex: i, side: 'left', followupSide: null, latencyMs: 1200 })
    if (!res.ok) { ok(false, `第 ${i} 步提交失败：${res.error}`); break }
    meters = res.data.meters
    if (i === 20) {
      ok(res.data.endingCode === 'W1' && res.data.status === 'ended', '第 20 步结束并判 W1')
    }
  }
  ok(store.runs[runAllLeft].status === 'ended' && store.runs[runAllLeft].endingCode === 'W1', 'runs 文档状态=ended / endingCode=W1')
  ok(Object.keys(store.run_steps).length === 20, 'run_steps 写入 20 条')
  ok(store.run_steps[runAllLeft + '_1']._openid === 'openid_A', 'run_steps 带 _openid')

  console.log('[cloud api] 幂等 / 回合校验 / 越权')
  r = await call('submitStep', { runId: runAllLeft, roundIndex: 20, side: 'left', latencyMs: 10 })
  ok(r.ok && r.data.duplicate === true, '重复提交第 20 步 → 幂等返回 duplicate')
  r = await call('submitStep', { runId: runAllLeft, roundIndex: 21, side: 'left', latencyMs: 10 })
  ok(!r.ok && /已结束/.test(r.error || ''), '对局结束后再提交新回合被拒绝：' + (r.error || ''))
  currentOpenid = 'openid_B'
  r = await call('submitStep', { runId: runAllLeft, roundIndex: 20, side: 'left', latencyMs: 10 })
  ok(!r.ok && /无权/.test(r.error || ''), '他人无法提交/读取该对局（越权拒绝）')
  currentOpenid = 'openid_A'

  console.log('[cloud api] 全 ▷ 立即判死 → G3')
  r = await call('startRun', { packCode: 'level_02', packVersion: 1, schemaVersion: 1 })
  const runAllRight = r.data.runId
  let last = null
  for (let i = 1; i <= 4; i++) {
    last = await call('submitStep', { runId: runAllRight, roundIndex: i, side: 'right', followupSide: null, latencyMs: 800 })
    if (!last.ok) { ok(false, '全 ▷ 第 ' + i + ' 步失败：' + last.error); break }
  }
  ok(last && last.ok && last.data.endingCode === 'G3' && last.data.status === 'ended', '第 4 步立即判 G3（不跑完 20 步）')
  ok(last && last.data.meters && last.data.meters.alert === 0, '警觉归零')

  console.log('[cloud api] 追问（R05 ▷ 带 followupSide）')
  r = await call('startRun', { packCode: 'level_02', packVersion: 1, schemaVersion: 1 })
  const runFollow = r.data.runId
  for (let i = 1; i <= 4; i++) {
    r = await call('submitStep', { runId: runFollow, roundIndex: i, side: 'left', latencyMs: 1000 })
    if (!r.ok) { ok(false, 'R' + i + ' 失败'); break }
  }
  r = await call('submitStep', { runId: runFollow, roundIndex: 5, side: 'right', followupSide: null, latencyMs: 1000 })
  ok(!r.ok && /追问/.test(r.error || ''), 'R05 ▷ 未带 followupSide 被拒绝')
  r = await call('submitStep', { runId: runFollow, roundIndex: 5, side: 'right', followupSide: 'left', latencyMs: 1000 })
  ok(r.ok && r.data.roundIndex === 6 && r.data.status === 'playing', 'R05 ▷+◁ 成功并进入第 6 回合')
  const step5 = store.run_steps[runFollow + '_5']
  ok(step5 && step5.followupSide === 'left' && step5.dangerCodes.includes('E24'), 'run_steps 记录追问选择与危险卡 E24')
  ok(step5.metersAfter.asset === 800 && step5.metersAfter.trust === 46, '追问后四维与引擎一致（资产 800 / 信任 46）')

  console.log('[cloud api] myRuns')
  r = await call('myRuns', { limit: 10 })
  ok(r.ok && r.data.runs.length >= 3, 'myRuns 返回历史对局（' + (r.ok ? r.data.runs.length : r.error) + ' 局）')

  console.log('[cloud api] 非法入参')
  r = await call('startRun', { packCode: '../etc/passwd' })
  ok(!r.ok, '非法 packCode 被拒绝')
  r = await call('submitStep', { runId: runFollow, roundIndex: 6, side: 'up' })
  ok(!r.ok, '非法 side 被拒绝')
  r = await call('unknownAction', {})
  ok(!r.ok, '未知 action 被拒绝')

  console.log(`\n结果: ${passed} passed, ${failed} failed`)
  process.exit(failed ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
