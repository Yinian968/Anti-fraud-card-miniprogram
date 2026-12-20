'use strict'
/**
 * 王权式反诈卡牌 · 纯逻辑引擎（不依赖 wx / DOM）
 *
 * 单源文件：小程序 `miniprogram/lib/engine.js`，并通过
 * `content/scripts/sync-shared.mjs` 复制到云函数 `cloudfunctions/api/engine.js`，
 * 校验器 `content/scripts/validate.mjs` 也直接 require 这份，保证三处规则完全一致。
 *
 * 规则全部从 pack.meta 读取（不写死关卡）：
 *   - 每次选择（含追问）后：deltas → 夹到 [min,max] → 立即按 meta.judgeOrder 判失败线
 *   - 触线立即结束（phase='result' 且 endingCode 命中，continue 后 phase='ended'）
 *   - 走完最后一回合且未触线 → meta.winEnding
 *   - 危险卡 E 只是记录（state.dangerCodes），不结束游戏
 *
 * 回合流程（四态）：
 *   choosing ──chooseSide──▶ followup ──chooseFollowup──▶ result ──continueGame──▶ choosing/ended
 *                  └──────────────────────────────────────▶ result
 */

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function cloneMeters(pack, meters) {
  const out = {}
  for (const m of pack.meta.meters) out[m.key] = meters && meters[m.key] !== undefined ? meters[m.key] : m.init
  return out
}

function emptyDeltas(pack) {
  const out = {}
  for (const m of pack.meta.meters) out[m.key] = 0
  return out
}

function addDeltas(pack, a, b) {
  const out = emptyDeltas(pack)
  for (const m of pack.meta.meters) out[m.key] = (a?.[m.key] || 0) + (b?.[m.key] || 0)
  return out
}

/** 应用一次数值变化：只认 meta 里定义的维度，其余忽略；结果夹在 [min, max] */
function applyDeltas(pack, meters, deltas) {
  const next = {}
  for (const m of pack.meta.meters) {
    const delta = deltas && deltas[m.key] !== undefined ? Number(deltas[m.key]) || 0 : 0
    next[m.key] = clamp((meters[m.key] !== undefined ? meters[m.key] : m.init) + delta, m.min, m.max)
  }
  return next
}

function isFailHit(fail, value) {
  if (fail.op === '>=') return value >= fail.value
  if (fail.op === '<=') return value <= fail.value
  if (fail.op === '>') return value > fail.value
  if (fail.op === '<') return value < fail.value
  if (fail.op === '==') return value === fail.value
  throw new Error(`[engine] 未知失败线操作符: ${fail.op}`)
}

/** 按 meta.judgeOrder 返回第一条触线的失败线；都没触返回 null */
function judgeFail(pack, meters) {
  const hits = {}
  for (const m of pack.meta.meters) {
    if (!m.fail) continue
    if (isFailHit(m.fail, meters[m.key])) {
      hits[m.fail.ending] = {
        ending: m.fail.ending,
        meter: m.key,
        zh: m.zh,
        value: meters[m.key],
        failValue: m.fail.value,
        op: m.fail.op,
      }
    }
  }
  for (const code of pack.meta.judgeOrder || []) {
    if (hits[code]) return hits[code]
  }
  return null
}

function createState(pack, patch) {
  return Object.assign(
    {
      schemaVersion: pack.schemaVersion,
      packCode: pack.id,
      roundIndex: 1,
      totalRounds: pack.meta.totalRounds,
      meters: cloneMeters(pack, {}),
      dangerCodes: [],
      phase: 'choosing',
      endingCode: null,
      endingHit: null,
      lastStep: null,
      pending: null,
      log: [],
    },
    patch || {}
  )
}

/** 新开一局 */
function start(pack) {
  return createState(pack)
}

/** 从存档/云端恢复到可玩状态（只信任这几个字段） */
function restore(pack, saved) {
  const base = createState(pack)
  if (!saved) return base
  const s = saved
  return createState(pack, {
    roundIndex: Math.max(1, Math.min(pack.meta.totalRounds, Number(s.roundIndex) || 1)),
    meters: cloneMeters(pack, s.meters),
    dangerCodes: Array.isArray(s.dangerCodes) ? s.dangerCodes.slice() : [],
    phase: s.phase === 'ended' ? 'ended' : s.phase === 'followup' ? 'followup' : s.phase === 'result' ? 'result' : 'choosing',
    endingCode: s.endingCode || null,
    endingHit: s.endingHit || null,
    lastStep: s.lastStep || null,
    pending: s.pending || null,
    log: Array.isArray(s.log) ? s.log.slice() : [],
  })
}

function currentRound(pack, state) {
  if (!state || state.phase === 'ended') return null
  return pack.rounds[state.roundIndex - 1] || null
}

function currentFollowup(pack, state) {
  const round = currentRound(pack, state)
  return round ? round.followup || null : null
}

/** 结算时追加一条日志（不重复追加同一回合） */
function pushLog(state, entry) {
  const log = state.log.slice()
  if (!log.some((x) => x.roundIndex === entry.roundIndex)) log.push(entry)
  return log
}

function currentRoundFinalize(pack, state, build) {
  const round = currentRound(pack, state)
  const built = build()
  const statePatch = built.statePatch || {}
  const lastStep = Object.assign({}, built)
  delete lastStep.statePatch
  const logEntry = {
    roundIndex: round.index,
    cardId: round.id,
    title: round.title,
    side: lastStep.side,
    followupSide: lastStep.followupSide,
    endingCode: lastStep.endingCode || null,
    metersAfter: cloneMeters(pack, lastStep.metersAfter),
    dangerCodes: (lastStep.dangerCodes || []).slice(),
  }
  return Object.assign({}, state, statePatch, {
    lastStep,
    log: pushLog(state, logEntry),
  })
}

/**
 * 主选项（◁ left / ▷ right）。
 * 返回新 state（不改旧 state）：
 *  - 若该回合 ▷ 有追问且未触线：phase='followup'，等待 chooseFollowup
 *  - 否则 phase='result'，lastStep 含回复、结果（merge/danger）、是否触线/通关
 */
function chooseSide(pack, state, side) {
  if (!state || state.phase !== 'choosing') throw new Error(`[engine] chooseSide 阶段不对: ${state && state.phase}`)
  if (side !== 'left' && side !== 'right') throw new Error(`[engine] 未知选项方向: ${side}`)
  const round = currentRound(pack, state)
  if (!round) throw new Error('[engine] 没有当前回合')
  const choice = round.choices && round.choices[side]
  if (!choice) throw new Error(`[engine] 回合 ${round.id} 缺少 ${side} 选项`)

  const metersBefore = cloneMeters(pack, state.meters)
  const metersAfter = applyDeltas(pack, metersBefore, choice.deltas)
  const hit = judgeFail(pack, metersAfter)

  // 未触线 + ▷ + 有追问 → 进入追问（此时先只结算主选项，危险卡/结局都还没有）
  if (!hit && side === 'right' && round.followup) {
    return Object.assign({}, state, {
      phase: 'followup',
      meters: metersAfter,
      lastStep: null,
      pending: {
        side,
        metersBefore,
        mainText: choice.text,
        mainDeltas: addDeltas(pack, choice.deltas, null),
        metersAfterMain: metersAfter,
      },
    })
  }

  const dangerCodes = []
  if (choice.result && choice.result.type === 'danger') dangerCodes.push(choice.result.code)
  const win = !hit && state.roundIndex >= pack.meta.totalRounds
  const endingCode = hit ? hit.ending : win ? pack.meta.winEnding : null

  return currentRoundFinalize(pack, state, () => ({
    cardId: round.id,
    roundIndex: round.index,
    title: round.title,
    act: round.act,
    side,
    followupSide: null,
    main: { text: choice.text, deltas: addDeltas(pack, choice.deltas, null), reply: choice.reply || '' },
    followup: null,
    reply: choice.reply || '',
    result: choice.result || null,
    metersBefore,
    metersAfter,
    deltaTotal: addDeltas(pack, choice.deltas, null),
    dangerCodes,
    endingCode,
    endingHit: hit,
    win,
    statePatch: {
      phase: 'result',
      meters: metersAfter,
      dangerCodes: state.dangerCodes.concat(dangerCodes),
      endingCode,
      endingHit: hit,
      pending: null,
    },
  }))
}

/**
 * 追问选项（仅当 phase='followup'）。内部同样“立即结算 + 立即判线”。
 */
function chooseFollowup(pack, state, side) {
  if (!state || state.phase !== 'followup') throw new Error(`[engine] chooseFollowup 阶段不对: ${state && state.phase}`)
  if (side !== 'left' && side !== 'right') throw new Error(`[engine] 未知追问方向: ${side}`)
  const round = currentRound(pack, state)
  if (!round || !round.followup) throw new Error('[engine] 当前回合没有追问')
  const pending = state.pending || {}
  const choice = round.followup.choices && round.followup.choices[side]
  if (!choice) throw new Error(`[engine] 追问 ${round.followup.id} 缺少 ${side} 选项`)

  const metersBefore = cloneMeters(pack, pending.metersBefore || state.meters)
  const metersAfter = applyDeltas(pack, state.meters, choice.deltas)
  const hit = judgeFail(pack, metersAfter)
  const dangerCodes = []
  if (choice.result && choice.result.type === 'danger') dangerCodes.push(choice.result.code)
  const win = !hit && state.roundIndex >= pack.meta.totalRounds
  const endingCode = hit ? hit.ending : win ? pack.meta.winEnding : null
  const mainDeltas = pending.mainDeltas || emptyDeltas(pack)

  return currentRoundFinalize(pack, state, () => ({
    cardId: round.id,
    roundIndex: round.index,
    title: round.title,
    act: round.act,
    side: pending.side || 'right',
    followupSide: side,
    main: { text: pending.mainText || '', deltas: mainDeltas, reply: '' },
    followup: { text: choice.text, deltas: addDeltas(pack, choice.deltas, null), reply: choice.reply || '' },
    reply: choice.reply || '',
    result: choice.result || null,
    metersBefore,
    metersAfter,
    deltaTotal: addDeltas(pack, mainDeltas, choice.deltas),
    dangerCodes,
    endingCode,
    endingHit: hit,
    win,
    statePatch: {
      phase: 'result',
      meters: metersAfter,
      dangerCodes: state.dangerCodes.concat(dangerCodes),
      endingCode,
      endingHit: hit,
      pending: null,
    },
  })) 
}

/**
 * 展示完“回复 + 结算”后继续：
 *  - 有 endingCode → phase='ended'
 *  - 否则进入下一回合 phase='choosing'
 */
function continueGame(pack, state) {
  if (!state || state.phase !== 'result') throw new Error(`[engine] continueGame 阶段不对: ${state && state.phase}`)
  if (state.endingCode) {
    return Object.assign({}, state, { phase: 'ended', lastStep: null, pending: null })
  }
  const next = state.roundIndex + 1
  if (next > pack.meta.totalRounds) {
    // 理论上不会发生（最后一回合必带结束），兜底直接判胜利
    const winCode = pack.meta.winEnding
    return Object.assign({}, state, {
      phase: 'ended',
      roundIndex: pack.meta.totalRounds,
      endingCode: winCode,
      endingHit: null,
      lastStep: null,
      pending: null,
    })
  }
  return Object.assign({}, state, { roundIndex: next, phase: 'choosing', lastStep: null, pending: null })
}

/** 取结局定义（含 W1） */
function endingInfo(pack, code) {
  return (code && pack.endings && pack.endings[code]) || null
}

/** 检查某个回合的两个主选项是否超过单卡上限（校验器/引擎共用） */
function capSum(pack, round) {
  const capMeters = pack.meta.singleCardCap ? pack.meta.singleCardCap.meters : []
  const sum = (deltas) => capMeters.reduce((acc, k) => acc + Math.abs(deltas && deltas[k] ? deltas[k] : 0), 0)
  return sum(round.choices.left.deltas) + sum(round.choices.right.deltas)
}

module.exports = {
  clamp,
  applyDeltas,
  judgeFail,
  start,
  restore,
  currentRound,
  currentFollowup,
  chooseSide,
  chooseFollowup,
  continueGame,
  endingInfo,
  capSum,
  addDeltas,
  emptyDeltas,
}
