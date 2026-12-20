'use strict'
/**
 * 云函数 API 封装 + 弱网提交队列。
 * 所有玩家写操作都走云函数 `api`（自动携带 OPENID，客户端无法伪造身份）。
 * 提交失败（弱网/云函数未部署）时进入本地 outbox，下次回到小程序 or 提交成功后补发。
 */
const OUTBOX_KEY = 'wf_outbox_v1'
const MAX_OUTBOX = 200

function call(action, payload) {
  return new Promise((resolve, reject) => {
    if (!wx.cloud) {
      reject(new Error('当前环境不支持云能力'))
      return
    }
    wx.cloud.callFunction({
      name: 'api',
      data: { action: action, payload: payload || {} },
      success: (res) => {
        const r = res && res.result
        if (r && r.ok) resolve(r.data)
        else reject(new Error((r && r.error) || '云函数返回异常'))
      },
      fail: (err) => reject(new Error((err && err.errMsg) || '网络请求失败')),
    })
  })
}

function login() {
  return call('login', {})
}

function startRun(pack, packVersion) {
  return call('startRun', {
    packCode: pack.id,
    packVersion: packVersion || 1,
    schemaVersion: pack.schemaVersion,
  })
}

function submitStep(payload) {
  return call('submitStep', payload)
}

/* ------------------------- outbox ------------------------- */
function readOutbox() {
  try {
    const list = wx.getStorageSync(OUTBOX_KEY)
    return Array.isArray(list) ? list : []
  } catch (e) {
    return []
  }
}

function writeOutbox(list) {
  try {
    wx.setStorageSync(OUTBOX_KEY, list)
  } catch (e) {}
}

function queueStep(payload) {
  if (!payload || !payload.runId) return
  const list = readOutbox()
  const key = payload.runId + ':' + payload.roundIndex
  if (!list.some((x) => x.runId + ':' + x.roundIndex === key)) list.push(payload)
  if (list.length > MAX_OUTBOX) list.splice(0, list.length - MAX_OUTBOX)
  writeOutbox(list)
}

let flushing = false
/** 顺序重发 outbox；网络错误保留，业务错误（回合不符/已结束）丢弃 */
function flushOutbox() {
  return new Promise((resolve) => {
    if (flushing) { resolve(); return }
    const pending = readOutbox()
    if (!pending.length) { resolve(); return }
    flushing = true
    const remain = []
    let chain = Promise.resolve()
    pending.forEach((payload) => {
      chain = chain.then(() =>
        submitStep(payload).catch((err) => {
          const msg = (err && err.message) || ''
          // 业务性失败重试也没用，直接丢弃；网络类失败保留
          if (!/回合|已结束|不存在|非法|权限|不符/.test(msg)) remain.push(payload)
        })
      )
    })
    chain
      .then(() => {
        writeOutbox(remain)
        flushing = false
        resolve()
      })
      .catch(() => {
        flushing = false
        resolve()
      })
  })
}

module.exports = { call, login, startRun, submitStep, queueStep, flushOutbox, readOutbox }
