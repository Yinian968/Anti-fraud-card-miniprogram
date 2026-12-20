'use strict'
/**
 * 云函数 api —— 玩家写操作统一入口
 *   action: login | startRun | submitStep | myRuns
 * 身份：wx-server-sdk 从调用上下文里取 OPENID，客户端无法伪造。
 * 规则一致性：本文件与小程序共用同一份 engine.js（由 content/scripts/sync-shared.mjs 同步）。
 */
const cloud = require('wx-server-sdk')
const engine = require('./engine')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const ok = (data) => ({ ok: true, data: data || {} })
const fail = (msg) => ({ ok: false, error: msg })

exports.main = async (event) => {
  const action = event && event.action
  try {
    const { OPENID } = cloud.getWXContext()
    if (!OPENID) return fail('未获取到用户身份（OPENID）')
    const payload = (event && event.payload) || {}
    switch (action) {
      case 'login':
        return await login(OPENID, payload)
      case 'startRun':
        return await startRun(OPENID, payload)
      case 'submitStep':
        return await submitStep(OPENID, payload)
      case 'myRuns':
        return await myRuns(OPENID, payload)
      default:
        return fail('未知 action: ' + action)
    }
  } catch (err) {
    console.error('[api] action=' + action + ' error:', err)
    return fail((err && err.message) || String(err))
  }
}

function cleanText(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

/* ------------------------- login ------------------------- */
async function login(openid, payload) {
  const nickname = cleanText(payload.nickname, 40)
  const avatarUrl = cleanText(payload.avatarUrl, 300)
  const now = new Date()
  const ref = db.collection('users').doc(openid)
  let existed = true
  try {
    await ref.get()
  } catch (e) {
    existed = false
  }
  if (!existed) {
    await ref.set({
      data: {
        _openid: openid,
        openid,
        nickname,
        avatarUrl,
        createdAt: now,
        lastLoginAt: now,
      },
    })
  } else {
    const data = { lastLoginAt: now }
    if (nickname) data.nickname = nickname
    if (avatarUrl) data.avatarUrl = avatarUrl
    await ref.update({ data })
  }
  return ok({ firstTime: !existed, serverTime: now.toISOString() })
}

/* ------------------------- 关卡读取 ------------------------- */
async function loadPackVersion(packCode, packVersion) {
  let pack
  try {
    pack = (await db.collection('packs').doc(packCode).get()).data
  } catch (e) {
    throw new Error('关卡不存在')
  }
  if (!pack || pack.status !== 'published') throw new Error('关卡未发布')
  const version = Number(packVersion) || pack.currentVersion
  const versionId = packCode + '_v' + version
  let vdoc
  try {
    vdoc = (await db.collection('pack_versions').doc(versionId).get()).data
  } catch (e) {
    throw new Error('关卡版本不存在')
  }
  if (!vdoc || vdoc.status !== 'published' || !vdoc.payload || !vdoc.payload.meta) {
    throw new Error('关卡版本不可用')
  }
  return { pack, version: vdoc.version, payload: vdoc.payload }
}

/* ------------------------- startRun ------------------------- */
async function startRun(openid, payload) {
  const packCode = String(payload.packCode || '')
  if (!/^[a-z][a-z0-9_]*$/.test(packCode)) throw new Error('packCode 非法')
  const { version, payload: packPayload } = await loadPackVersion(packCode, payload.packVersion)
  if (payload.schemaVersion && Number(payload.schemaVersion) !== packPayload.schemaVersion) {
    throw new Error('schemaVersion 与关卡包不一致')
  }
  const state = engine.start(packPayload)
  const now = new Date()
  const res = await db.collection('runs').add({
    data: {
      _openid: openid,
      packCode,
      packVersion: version,
      schemaVersion: packPayload.schemaVersion,
      status: 'playing',
      roundIndex: state.roundIndex,
      seq: 0,
      meters: state.meters,
      dangerCodes: [],
      endingCode: null,
      startedAt: now,
      updatedAt: now,
      endedAt: null,
    },
  })
  return ok({
    runId: res._id,
    packCode,
    packVersion: version,
    roundIndex: state.roundIndex,
    meters: state.meters,
  })
}

/* ------------------------- submitStep ------------------------- */
async function submitStep(openid, payload) {
  const runId = String(payload.runId || '')
  const roundIndex = Number(payload.roundIndex)
  const side = payload.side
  const followupSide = payload.followupSide || null
  if (!runId) throw new Error('缺少 runId')
  if (!Number.isInteger(roundIndex) || roundIndex < 1) throw new Error('roundIndex 非法')
  if (side !== 'left' && side !== 'right') throw new Error('side 非法')
  if (followupSide && followupSide !== 'left' && followupSide !== 'right') throw new Error('followupSide 非法')

  let run
  try {
    run = (await db.collection('runs').doc(runId).get()).data
  } catch (e) {
    throw new Error('对局不存在')
  }
  if (!run || run._openid !== openid) throw new Error('无权访问该对局')

  const stepId = runId + '_' + roundIndex
  // 幂等：同一步重复提交（弱网重试）直接返回已记录结果
  try {
    const existing = (await db.collection('run_steps').doc(stepId).get()).data
    if (existing) {
      return ok({
        duplicate: true,
        roundIndex: existing.roundIndex,
        seq: existing.seq,
        endingCode: existing.endingCode || null,
        meters: existing.metersAfter,
        status: existing.endingCode ? 'ended' : 'playing',
      })
    }
  } catch (e) {
    // 不存在，继续正常处理
  }

  if (run.status !== 'playing') throw new Error('对局已结束')
  if (run.roundIndex !== roundIndex) throw new Error('回合不符：当前应提交第 ' + run.roundIndex + ' 回合')
  const { payload: packPayload } = await loadPackVersion(run.packCode, run.packVersion)

  // 服务端独立重放（不信任客户端传来的数值）
  let state = engine.start(packPayload)
  state = Object.assign({}, state, {
    roundIndex: run.roundIndex,
    meters: run.meters,
    dangerCodes: run.dangerCodes || [],
    phase: 'choosing',
  })
  let s = engine.chooseSide(packPayload, state, side)
  if (s.phase === 'followup') {
    if (!followupSide) throw new Error('这一回合右滑后有追问，必须带 followupSide')
    s = engine.chooseFollowup(packPayload, s, followupSide)
  } else if (followupSide) {
    throw new Error('该回合没有追问，不应带 followupSide')
  }
  if (s.phase !== 'result' || !s.lastStep) throw new Error('结算失败')
  const ls = s.lastStep
  const endingCode = ls.endingCode || null
  const now = new Date()
  const nextRound = endingCode ? run.roundIndex : roundIndex + 1

  const runUpdate = {
    roundIndex: nextRound,
    seq: roundIndex,
    meters: s.meters,
    dangerCodes: s.dangerCodes,
    status: endingCode ? 'ended' : 'playing',
    endingCode: endingCode || run.endingCode || null,
    updatedAt: now,
  }
  if (endingCode) runUpdate.endedAt = now
  await db.collection('runs').doc(runId).update({ data: runUpdate })

  const stepDoc = {
    _openid: openid,
    runId,
    roundIndex,
    seq: roundIndex,
    cardId: ls.cardId,
    title: ls.title || '',
    act: ls.act || '',
    side: ls.side,
    followupSide: ls.followupSide || null,
    choiceText: ls.main ? ls.main.text : '',
    followupText: ls.followup ? ls.followup.text : '',
    reply: ls.reply || '',
    result: ls.result || null,
    dangerCodes: ls.dangerCodes || [],
    deltaTotal: ls.deltaTotal,
    metersBefore: ls.metersBefore,
    metersAfter: ls.metersAfter,
    endingCode,
    latencyMs: Math.max(0, Math.min(600000, Math.round(Number(payload.latencyMs) || 0))),
    createdAt: now,
  }
  await db.collection('run_steps').doc(stepId).set({ data: stepDoc })

  return ok({
    duplicate: false,
    roundIndex: nextRound,
    seq: roundIndex,
    endingCode,
    meters: s.meters,
    status: runUpdate.status,
  })
}

/* ------------------------- myRuns ------------------------- */
async function myRuns(openid, payload) {
  const limit = Math.max(1, Math.min(50, Number(payload.limit) || 20))
  const res = await db
    .collection('runs')
    .where({ _openid: openid })
    .orderBy('startedAt', 'desc')
    .limit(limit)
    .get()
  const runs = (res.data || []).map((r) => ({
    runId: r._id,
    packCode: r.packCode,
    packVersion: r.packVersion,
    status: r.status,
    roundIndex: r.roundIndex,
    seq: r.seq,
    endingCode: r.endingCode || null,
    meters: r.meters,
    startedAt: r.startedAt,
    endedAt: r.endedAt || null,
  }))
  return ok({ runs })
}
