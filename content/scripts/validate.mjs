#!/usr/bin/env node
/**
 * validate.mjs —— 关卡包（pack JSON, schema v1）校验器
 *
 * 三层校验：
 *   A. 结构层：回合/选项/追问/结局/危险卡引用完整、编号连续、结局表与规则一致
 *   B. 数值层：deltas 合法、初始值在范围内、单卡“三维绝对值合计”≤ 上限
 *   C. 规则层：用真实运行时引擎（miniprogram/lib/engine.js，与云函数同一份）
 *      BFS 跑完所有可达状态，断言：
 *        - 每个定义的结局（G 失败结局 / W 胜利结局）都可达
 *        - 触达不到“已删除的未绑定阈值”（三维维度上任何未绑定失败线的边界）
 *        - 不存在未定义的结局被触发
 *
 * 用法：
 *   node content/scripts/validate.mjs content/levels/level_02.pack.json --report content/levels/level_02.validate.json
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const engine = require('../../miniprogram/lib/engine.js')

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isInt = (v) => typeof v === 'number' && Number.isInteger(v)

function metersKey(pack, meters) {
  return pack.meta.meters.map((m) => `${m.key}=${meters[m.key]}`).join(',')
}

function pathLabel(roundIndex, side, followupSide) {
  const s = side === 'left' ? '◁' : '▷'
  const f = followupSide ? (followupSide === 'left' ? '◁' : '▷') : ''
  return `R${String(roundIndex).padStart(2, '0')}:${s}${f}`
}

/**
 * @param {any} pack
 * @returns {{ok:boolean, errors:string[], warnings:string[], report:any}}
 */
export function validatePack(pack) {
  const errors = []
  const warnings = []
  const err = (msg) => errors.push(msg)
  const warn = (msg) => warnings.push(msg)

  // ---------- A. 顶层 ----------
  if (!isPlainObject(pack)) {
    return { ok: false, errors: ['pack 不是对象'], warnings, report: null }
  }
  if (pack.schemaVersion !== 1) err(`schemaVersion 应为 1，实际 ${pack.schemaVersion}`)
  if (typeof pack.id !== 'string' || !pack.id) err('缺少 pack.id')
  if (!isPlainObject(pack.meta)) {
    err('缺少 pack.meta')
    return { ok: false, errors, warnings, report: null }
  }
  const meta = pack.meta
  const rounds = Array.isArray(pack.rounds) ? pack.rounds : []
  const dangerCards = isPlainObject(pack.dangerCards) ? pack.dangerCards : {}
  const endings = isPlainObject(pack.endings) ? pack.endings : {}

  if (meta.code && pack.id && meta.code !== pack.id) err(`meta.code(${meta.code}) 与 id(${pack.id}) 不一致`)
  if (!Array.isArray(meta.meters) || meta.meters.length === 0) err('meta.meters 为空')
  const meters = Array.isArray(meta.meters) ? meta.meters : []
  const meterKeys = []
  const meterByKey = {}
  for (const m of meters) {
    if (!m.key || !m.zh) { err('meter 缺少 key/zh'); continue }
    if (meterKeys.includes(m.key)) err(`维度 key 重复: ${m.key}`)
    meterKeys.push(m.key)
    meterByKey[m.key] = m
    if (!isInt(m.init) || !isInt(m.min) || !isInt(m.max)) err(`维度 ${m.key} 的 init/min/max 必须是整数`)
    if (m.min >= m.max) err(`维度 ${m.key} min 应小于 max`)
    if (m.init < m.min || m.init > m.max) err(`维度 ${m.key} 初值 ${m.init} 不在 [${m.min},${m.max}]`)
    if (m.fail) {
      if (!m.fail.ending || !['>=', '<=', '>', '<', '=='].includes(m.fail.op) || !isInt(m.fail.value)) {
        err(`维度 ${m.key} 的 fail 配置不合法`)
      }
    }
  }
  if (meta.totalRounds !== rounds.length) err(`meta.totalRounds(${meta.totalRounds}) ≠ rounds.length(${rounds.length})`)
  if (!Array.isArray(meta.judgeOrder) || !meta.judgeOrder.length) err('缺少 meta.judgeOrder')
  if (meta.judgeTiming !== 'immediate') err('只支持 judgeTiming=immediate')
  if (!meta.winEnding) err('缺少 meta.winEnding')

  // 结局表与规则对账
  const definedEndings = Object.keys(endings)
  const failEndings = [...new Set(meters.map((m) => m.fail && m.fail.ending).filter(Boolean))]
  for (const c of failEndings) {
    if (!endings[c]) err(`维度破线引用了未定义结局 ${c}`)
    else if (endings[c].type !== 'fail') warn(`结局 ${c} 被破线引用但 type 不是 fail`)
  }
  if (meta.winEnding) {
    if (!endings[meta.winEnding]) err(`未定义胜利结局 ${meta.winEnding}`)
    else if (endings[meta.winEnding].type !== 'win') warn(`胜利结局 ${meta.winEnding} 的 type 不是 win`)
  }
  for (const c of definedEndings) {
    if (c === meta.winEnding) continue
    if (!failEndings.includes(c)) err(`结局 ${c} 既不是胜利结局也不绑定任何失败线（孤立结局，必须删除）`)
    if (!endings[c].name || !endings[c].text) err(`结局 ${c} 缺 name/text`)
  }
  const judgeOrder = Array.isArray(meta.judgeOrder) ? meta.judgeOrder : []
  for (const c of failEndings) if (!judgeOrder.includes(c)) err(`破线结局 ${c} 不在 judgeOrder 中`)
  for (const c of judgeOrder) if (!failEndings.includes(c)) err(`judgeOrder 里的 ${c} 没有对应破线`)
  if (new Set(judgeOrder).size !== judgeOrder.length) err('judgeOrder 有重复项')

  const cap = meta.singleCardCap
  if (!isPlainObject(cap) || !isInt(cap.sumAbsMax) || !Array.isArray(cap.meters)) err('缺少合法的 singleCardCap')
  const capMeters = isPlainObject(cap) && Array.isArray(cap.meters) ? cap.meters : []
  for (const k of capMeters) if (!meterByKey[k]) err(`singleCardCap.meters 含未知维度 ${k}`)

  // ---------- B. 回合 / 选项 / 结算 ----------
  const referencedDanger = new Set()
  const checkDeltas = (where, deltas) => {
    if (!isPlainObject(deltas)) { err(`${where}: deltas 缺失`); return false }
    let ok = true
    for (const k of meterKeys) {
      if (typeof deltas[k] !== 'number' || !Number.isInteger(deltas[k])) { err(`${where}: deltas.${k} 不是整数`); ok = false }
    }
    for (const k of Object.keys(deltas)) {
      if (!meterKeys.includes(k)) { err(`${where}: deltas 含未知维度 ${k}`); ok = false }
    }
    return ok
  }
  const checkResult = (where, result) => {
    if (!isPlainObject(result)) { err(`${where}: 缺少 result`); return }
    if (result.type === 'merge') {
      if (typeof result.text !== 'string' || !result.text.trim()) err(`${where}: merge 缺 text`)
    } else if (result.type === 'danger') {
      if (!/^E\d\d$/.test(result.code || '')) err(`${where}: danger.code 非法 (${result.code})`)
      const card = dangerCards[result.code]
      if (!card) err(`${where}: 引用了不存在的危险卡 ${result.code}`)
      else {
        if (card.name !== result.name) err(`${where}: 危险卡 ${result.code} 名称与图鉴不一致`)
        if (card.narration !== result.narration) err(`${where}: 危险卡 ${result.code} 旁白与图鉴不一致`)
      }
      referencedDanger.add(result.code)
      if (result.endingHint && !endings[result.endingHint]) err(`${where}: endingHint 指向未定义结局 ${result.endingHint}`)
    } else {
      err(`${where}: result.type 非法 (${result.type})`)
    }
  }
  const checkChoice = (where, choice, { needReply, needResult }) => {
    if (!isPlainObject(choice)) { err(`${where}: 选项缺失`); return }
    if (typeof choice.text !== 'string' || !choice.text.trim()) err(`${where}: 选项 text 为空`)
    checkDeltas(where, choice.deltas)
    if (needReply && (typeof choice.reply !== 'string' || !choice.reply.trim())) err(`${where}: 缺少 reply`)
    if (needResult) {
      if (!choice.result) err(`${where}: 缺少 result`)
      else checkResult(where, choice.result)
    }
  }
  rounds.forEach((round, i) => {
    const where = `round[${i}]`
    if (!isPlainObject(round)) { err(`${where}: 不是对象`); return }
    if (round.index !== i + 1) err(`${where}: index 应为 ${i + 1}，实际 ${round.index}`)
    if (round.id !== `r${String(i + 1).padStart(2, '0')}`) err(`${where}: id 应为 r${String(i + 1).padStart(2, '0')}`)
    if (typeof round.question !== 'string' || !round.question.trim()) err(`${where}: question 为空`)
    if (!isPlainObject(round.choices)) { err(`${where}: choices 缺失`); return }
    const hasFollowup = Boolean(round.followup)
    checkChoice(`${where}.left`, round.choices.left, { needReply: true, needResult: true })
    checkChoice(`${where}.right`, round.choices.right, {
      needReply: !hasFollowup,
      needResult: !hasFollowup,
    })
    if (hasFollowup) {
      const f = round.followup
      if (!isPlainObject(f.choices)) { err(`${where}.followup: choices 缺失`); return }
      if (typeof f.question !== 'string' || !f.question.trim()) err(`${where}.followup: question 为空`)
      if (!f.id) err(`${where}.followup: 缺少 id`)
      checkChoice(`${where}.followup.left`, f.choices.left, { needReply: true, needResult: true })
      checkChoice(`${where}.followup.right`, f.choices.right, { needReply: true, needResult: true })
      // 追问也同样受单卡上限约束（三维绝对值合计 ≤ 上限）
      if (isPlainObject(cap)) {
        const sum = (d) => capMeters.reduce((a, k) => a + Math.abs((d && d[k]) || 0), 0)
        const fs = sum(f.choices.left && f.choices.left.deltas) + sum(f.choices.right && f.choices.right.deltas)
        if (fs > cap.sumAbsMax) err(`${where}.followup: 三维绝对值合计 ${fs} 超过上限 ${cap.sumAbsMax}`)
      }
    }
    // 主选项单卡上限
    if (isPlainObject(cap) && isPlainObject(round.choices) && round.choices.left && round.choices.right) {
      const s = engine.capSum(pack, round)
      if (s > cap.sumAbsMax) err(`${where}: 三维绝对值合计 ${s} 超过上限 ${cap.sumAbsMax}`)
    }
  })
  for (const [code, card] of Object.entries(dangerCards)) {
    if (!isPlainObject(card)) { err(`危险卡 ${code} 结构非法`); continue }
    if (card.code !== code) err(`危险卡图鉴 key(${code}) 与 code(${card.code}) 不一致`)
    if (!card.name || !card.narration) err(`危险卡 ${code} 缺少 name/narration`)
    if (!referencedDanger.has(code)) warn(`危险卡 ${code} 未被任何选项引用`)
  }
  for (const code of referencedDanger) if (!dangerCards[code]) err(`未定义的危险卡 ${code}`)

  // ---------- C. 规则层：BFS 可达性（用真实引擎） ----------
  const reachability = {
    endings: {},
    winReachable: false,
    layers: [],
    maxLayerSize: 0,
    transitions: 0,
    statesSeen: 0,
    removedThresholdViolations: [],
    observedMeterStates: 0,
  }
  const observed = [] // [{meters, where}]
  const recordObserved = (meters, where) => observed.push({ meters: { ...meters }, where })
  let fatal = false
  if (errors.length === 0) {
    try {
      const startState = engine.start(pack)
      let layer = new Map([[metersKey(pack, startState.meters), { meters: startState.meters, path: '' }]])
      reachability.statesSeen += 1
      reachability.layers.push(1)
      recordObserved(startState.meters, 'initial')

      const noteEnding = (code, path) => {
        if (!code) return
        if (!reachability.endings[code]) reachability.endings[code] = { reachable: true, examplePath: path }
        if (code === meta.winEnding) reachability.winReachable = true
      }
      const tryEnding = (s, path, where) => {
        const code = s.lastStep && s.lastStep.endingCode
        if (code) noteEnding(code, path)
        return code
      }

      for (let i = 0; i < rounds.length; i++) {
        const round = rounds[i]
        const nextLayer = new Map()
        for (const st of layer.values()) {
          for (const side of ['left', 'right']) {
            const s1 = engine.chooseSide(pack, { ...engine.start(pack), roundIndex: i + 1, meters: st.meters, dangerCodes: [], phase: 'choosing', endingCode: null, lastStep: null, pending: null, log: [] }, side)
            reachability.transitions += 1
            recordObserved(s1.meters, `R${i + 1} ${side} 结算后`)
            if (s1.phase === 'followup') {
              for (const fside of ['left', 'right']) {
                const s2 = engine.chooseFollowup(pack, s1, fside)
                reachability.transitions += 1
                recordObserved(s2.meters, `R${i + 1} ${side}/${fside} 追问结算后`)
                const path = `${st.path}${pathLabel(round.index, side, fside)} `
                const code = tryEnding(s2, path)
                if (!code) {
                  if (i + 1 >= rounds.length) err(`R${round.index}: 最后一回合结束后没有结局`)
                  else {
                    const key = metersKey(pack, s2.meters)
                    if (!nextLayer.has(key)) nextLayer.set(key, { meters: s2.meters, path })
                  }
                }
              }
            } else if (s1.phase === 'result') {
              const path = `${st.path}${pathLabel(round.index, side, null)} `
              const code = tryEnding(s1, path)
              if (!code) {
                if (i + 1 >= rounds.length) err(`R${round.index}: 最后一回合结束后没有结局`)
                else {
                  const key = metersKey(pack, s1.meters)
                  if (!nextLayer.has(key)) nextLayer.set(key, { meters: s1.meters, path })
                }
              }
            } else {
              err(`R${round.index}: chooseSide 返回了意外阶段 ${s1.phase}`)
            }
          }
        }
        layer = nextLayer
        if (layer.size) {
          reachability.statesSeen += layer.size
          reachability.maxLayerSize = Math.max(reachability.maxLayerSize, layer.size)
          reachability.layers.push(layer.size)
        }
        if (layer.size === 0) break
      }

      // 每个定义结局必须可达
      for (const code of definedEndings) {
        if (!reachability.endings[code]) err(`结局 ${code} 不可达（所有路径都到不了）`)
      }
      for (const code of Object.keys(reachability.endings)) {
        if (!endings[code]) err(`可达性模拟触发了未定义结局 ${code}`)
      }

      // “已删除阈值”安全：三维维度上，任何未绑定失败线的边界都不得被触达
      const observedUnique = new Map()
      for (const { meters: mm, where } of observed) {
        const key = metersKey(pack, mm)
        if (!observedUnique.has(key)) observedUnique.set(key, { meters: mm, where })
      }
      reachability.observedMeterStates = observedUnique.size
      for (const m of meters) {
        if (m.key === 'asset') continue // 资产是绝对金额，边界 0/2000 只用来表示“清空/上限”
        for (const boundary of [m.min, m.max]) {
          // 该维度在边界处是否被失败线覆盖：构造一个“只有该维度在边界”的判断
          let bound = false
          if (m.fail) {
            if (m.fail.op === '>=' ) bound = boundary >= m.fail.value
            else if (m.fail.op === '>' ) bound = boundary > m.fail.value
            else if (m.fail.op === '<=' ) bound = boundary <= m.fail.value
            else if (m.fail.op === '<' ) bound = boundary < m.fail.value
            else if (m.fail.op === '==' ) bound = boundary === m.fail.value
          }
          if (bound) continue
          for (const { meters: mm, where } of observedUnique.values()) {
            if (mm[m.key] === boundary) {
              err(`触达了未绑定失败线的阈值：${m.zh}=${boundary}（${where}）`)
              reachability.removedThresholdViolations.push({ meter: m.key, boundary, where })
              break
            }
          }
        }
      }
    } catch (e) {
      fatal = true
      err(`可达性模拟异常: ${e && e.message}`)
    }
  } else {
    warn('结构/数值错误未清空前，跳过可达性模拟')
  }

  const report = {
    ok: errors.length === 0,
    pack: { id: pack.id, schemaVersion: pack.schemaVersion, title: meta.title, totalRounds: rounds.length },
    stats: {
      rounds: rounds.length,
      followups: rounds.filter((r) => r.followup).length,
      dangerCards: Object.keys(dangerCards).length,
      endings: definedEndings.length,
      meters: meters.length,
    },
    reachability,
    errors,
    warnings,
  }
  return { ok: errors.length === 0, errors, warnings, report, fatal }
}

// ---------- CLI ----------
const isMain = process.argv[1] && /validate\.mjs$/.test(process.argv[1])
if (isMain) {
  const args = process.argv.slice(2)
  let packPath = null
  let reportPath = null
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--report') reportPath = args[++i]
    else if (!packPath) packPath = args[i]
  }
  if (!packPath) {
    console.error('用法: node validate.mjs <pack.json> [--report report.json]')
    process.exit(1)
  }
  const pack = JSON.parse(readFileSync(packPath, 'utf8'))
  const res = validatePack(pack)
  if (reportPath) {
    mkdirSync(dirname(resolve(reportPath)), { recursive: true })
    writeFileSync(reportPath, JSON.stringify(res.report, null, 2) + '\n', 'utf8')
  }
  console.log(`[validate] ${res.ok ? 'PASS' : 'FAIL'}  ${pack.id}  rounds=${res.report.stats.rounds} followups=${res.report.stats.followups} dangers=${res.report.stats.dangerCards} endings=${res.report.stats.endings}`)
  if (res.report && res.report.reachability) {
    const r = res.report.reachability
    const codes = Object.keys(r.endings).sort()
    console.log(`  reachable endings: ${codes.map((c) => `${c}(${r.endings[c].examplePath.trim()})`).join(' | ') || '无'}`)
    console.log(`  statesSeen=${r.statesSeen} maxLayer=${r.maxLayerSize} transitions=${r.transitions}`)
  }
  if (res.errors.length) {
    console.error('\n错误:')
    for (const e of res.errors) console.error('  - ' + e)
  }
  if (res.warnings.length) {
    console.warn('\n警告:')
    for (const w of res.warnings) console.warn('  - ' + w)
  }
  if (reportPath) console.log(`  → ${reportPath}`)
  process.exit(res.ok ? 0 : 1)
}
