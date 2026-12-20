const engine = require('../../lib/engine')
const store = require('../../lib/store')
const api = require('../../lib/api')
const packLib = require('../../lib/pack')

const DRAG_THRESHOLD = 70 // px，超过即视为一次滑动选择
const EXIT_MS = 170 // 卡牌滑出动画时长
const POSTER_KEY = 'wf_poster_data'

const ENDING_ART = {
  W1: '/assets/art/final_free.svg',
  G1: '/assets/art/dead_king_unknow.svg',
  G3: '/assets/art/dead_king_classic.svg',
  G7: '/assets/art/dead_king_drown.svg',
}
const DEFAULT_ENDING_ART = '/assets/art/dead_king_classic.svg'
const PORTRAIT_NORMAL = '/assets/art/svg_merchant.svg'
const PORTRAIT_FOLLOWUP = '/assets/art/svg_merchant_2.svg'

Page({
  data: {
    loading: true,
    loadError: '',
    view: 'choosing', // choosing | followup | result | ended
    roundNo: 1,
    totalRounds: 20,
    act: '',
    roundTitle: '',
    carry: '',
    question: '',
    leftText: '',
    rightText: '',
    isFollowup: false,
    followupTitle: '',
    portrait: PORTRAIT_NORMAL,
    meters: [],
    dragX: 0,
    dragRot: 0,
    dragging: false,
    flying: '',
    result: null,
    ending: null,
  },

  onLoad(query) {
    this.query = query || {}
    this.pack = null
    this.packVersion = 1
    this.state = null
    this.runId = null
    this.startedAt = null
    this.touch = null
    this.timer = null
    this.locked = false
    this.pendingLatency = null
    this.unsent = []
    this.roundShownAt = 0

    if (wx.showShareMenu) {
      wx.showShareMenu({ menus: ['shareAppMessage'] })
    }

    packLib
      .loadPack()
      .then((loaded) => {
        this.pack = loaded.pack
        this.packVersion = loaded.version || 1
        this.loadOrStart()
      })
      .catch((err) => {
        this.setData({ loading: false, loadError: '关卡加载失败：' + ((err && err.message) || '未知错误') })
      })
  },

  onShow() {
    api.flushOutbox()
  },

  onUnload() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  },

  /* ------------------------- 启动 / 读档 ------------------------- */

  loadOrStart() {
    const saved = store.loadSave()
    const isNew = !!this.query.new
    if (!isNew && saved && saved.packCode === packLib.PACK_CODE && saved.state && saved.state.phase !== 'ended') {
      try {
        this.state = engine.restore(this.pack, saved.state)
        this.runId = saved.runId || null
        this.startedAt = saved.startedAt || Date.now()
        // 如果存档停在“结果”页但没有对应回合记录，直接从当前回合继续
        if (this.state.phase === 'result' && !this.state.lastStep) {
          this.state = engine.continueGame(this.pack, this.state)
        }
        this.continueFromSave()
        return
      } catch (e) {
        console.warn('读档失败，重新开始', e)
      }
    }
    this.startNewGame()
  },

  continueFromSave() {
    if (this.state.phase === 'choosing' || this.state.phase === 'followup') {
      this.locked = false
      this.render()
      return
    }
    if (this.state.phase === 'ended') {
      this.render()
      return
    }
    // phase === 'result'：直接渲染结果页（继续按钮可点）
    this.locked = false
    this.render()
  },

  startNewGame() {
    this.state = engine.start(this.pack)
    this.runId = null
    this.startedAt = Date.now()
    this.pendingLatency = null
    this.unsent = []
    this.locked = false
    this.persist()
    this.render()
    const token = this.startedAt
    api
      .startRun(this.pack, this.packVersion)
      .then((res) => {
        // 只在仍处于同一局时挂 runId（防止玩家极快重开导致串局）
        if (res && res.runId && this.startedAt === token) {
          this.runId = res.runId
          this.persist()
          this.flushUnsent()
        }
      })
      .catch((err) => {
        console.warn('startRun 失败（离线可继续玩，本局不计入云端战绩）', err)
      })
  },

  /* ------------------------- 渲染数据 ------------------------- */

  buildMeters(meters, deltas) {
    const pack = this.pack
    return pack.meta.meters.map((m) => {
      const value = meters[m.key]
      const span = m.max - m.min || 1
      const pct = Math.max(0, Math.min(100, Math.round(((value - m.min) / span) * 100)))
      const delta = deltas ? deltas[m.key] || 0 : 0
      let danger = false
      if (m.fail) {
        if (m.fail.op === '>=') danger = value >= m.fail.value
        else if (m.fail.op === '<=') danger = value <= m.fail.value
        else if (m.fail.op === '>') danger = value > m.fail.value
        else if (m.fail.op === '<') danger = value < m.fail.value
      }
      return {
        key: m.key,
        zh: m.zh,
        value: value,
        pct: pct,
        danger: danger,
        deltaText: delta === 0 ? '' : (delta > 0 ? '↑' + delta : '↓' + Math.abs(delta)),
        deltaClass: delta > 0 ? 'trend--up' : 'trend--down',
      }
    })
  },

  buildResult(state) {
    const pack = this.pack
    const ls = state.lastStep
    if (!ls) return null
    const result = ls.result
    const endingCode = ls.endingCode
    const endingDef = endingCode ? engine.endingInfo(pack, endingCode) : null
    let hitText = ''
    if (ls.endingHit) {
      const h = ls.endingHit
      hitText = h.zh + (h.op === '>=' ? ' 触顶' : ' 触底') + ' · ' + h.value
    } else if (endingCode === pack.meta.winEnding) {
      hitText = '走完 ' + pack.meta.totalRounds + ' 回合，四维未破'
    }
    const choiceLine = ls.followup
      ? '「' + ls.main.text + '」 → 「' + ls.followup.text + '」'
      : '「' + ls.main.text + '」'
    const deltas = pack.meta.meters
      .map((m) => ({ key: m.key, zh: m.zh, val: ls.deltaTotal[m.key] || 0 }))
      .filter((x) => x.val !== 0)
      .map((x) => ({
        key: x.key,
        zh: x.zh,
        text: (x.val > 0 ? '+' : '') + x.val,
        cls: x.val > 0 ? 'delta--up' : 'delta--down',
      }))
    return {
      choiceLine: choiceLine,
      reply: ls.reply || '',
      danger: result && result.type === 'danger'
        ? { code: result.code, name: result.name, narration: result.narration }
        : null,
      mergeText: result && result.type === 'merge' ? result.text : '',
      ending: endingCode && endingDef
        ? {
            code: endingCode,
            name: endingDef.name,
            isWin: endingDef.type === 'win',
            text: endingDef.text,
            condition: endingDef.condition || '',
            hitText: hitText,
          }
        : null,
      deltas: deltas,
    }
  },

  buildEnding() {
    const pack = this.pack
    const state = this.state
    const code = state.endingCode
    const def = engine.endingInfo(pack, code) || { code: code, name: code, text: '', condition: '', type: 'fail' }
    const hit = state.endingHit
    const isWin = def.type === 'win'
    return {
      code: code,
      name: def.name,
      text: def.text,
      condition: def.condition || '',
      isWin: isWin,
      label: isWin ? '通关' : '结局',
      sub: isWin
        ? '四维未破，走完全程'
        : hit
          ? hit.zh + (hit.op === '>=' ? ' 触顶' : ' 触底')
          : '',
      art: ENDING_ART[code] || DEFAULT_ENDING_ART,
      roundsDone: state.log ? state.log.length : state.roundIndex,
      totalRounds: pack.meta.totalRounds,
      dangerCount: (state.dangerCodes || []).length,
    }
  },

  render() {
    const pack = this.pack
    const state = this.state
    if (!pack || !state) return
    const total = pack.meta.totalRounds
    const meters = this.buildMeters(state.meters, null)

    if (state.phase === 'ended') {
      this.setData({
        loading: false,
        view: 'ended',
        roundNo: total,
        totalRounds: total,
        meters: meters,
        ending: this.buildEnding(),
        result: null,
        dragX: 0,
        dragRot: 0,
        dragging: false,
        flying: '',
      })
      return
    }

    const round = engine.currentRound(pack, state)
    if (!round) return
    const isFollowup = state.phase === 'followup'
    const card = isFollowup ? round.followup : round

    let deltas = null
    if (state.phase === 'result' && state.lastStep) deltas = state.lastStep.deltaTotal
    else if (isFollowup && state.pending && state.pending.mainDeltas) deltas = state.pending.mainDeltas

    if (state.phase === 'choosing') this.roundShownAt = Date.now()

    this.setData({
      loading: false,
      view: state.phase,
      roundNo: state.roundIndex,
      totalRounds: total,
      act: round.act || '',
      roundTitle: round.title || '',
      carry: isFollowup ? '' : round.carry || '',
      question: card.question || '',
      leftText: card.choices.left.text,
      rightText: card.choices.right.text,
      isFollowup: isFollowup,
      followupTitle: isFollowup ? round.followup.title : '',
      portrait: isFollowup ? PORTRAIT_FOLLOWUP : PORTRAIT_NORMAL,
      meters: this.buildMeters(state.meters, deltas),
      dragX: 0,
      dragRot: 0,
      dragging: false,
      flying: '',
      result: state.phase === 'result' ? this.buildResult(state) : null,
      ending: null,
    })
  },

  /* ------------------------- 存档 / 云端同步 ------------------------- */

  persist() {
    if (!this.state) return
    store.saveSave({
      packCode: packLib.PACK_CODE,
      packVersion: this.packVersion || 1,
      runId: this.runId || null,
      startedAt: this.startedAt || Date.now(),
      updatedAt: Date.now(),
      state: this.state,
    })
  },

  flushUnsent() {
    if (!this.runId || !this.unsent || !this.unsent.length) return
    const list = this.unsent.splice(0)
    list.forEach((payload) => {
      const full = Object.assign({ runId: this.runId }, payload)
      api
        .submitStep(full)
        .then(() => api.flushOutbox())
        .catch(() => api.queueStep(full))
    })
  },

  submitStepRemote(step, latencyMs) {
    if (!step) return
    const payload = {
      roundIndex: step.roundIndex,
      side: step.side,
      followupSide: step.followupSide || null,
      latencyMs: Math.max(0, Math.min(600000, Math.round(latencyMs || 0))),
    }
    if (!this.runId) {
      this.unsent.push(payload)
      return
    }
    const full = Object.assign({ runId: this.runId }, payload)
    api
      .submitStep(full)
      .then(() => api.flushOutbox())
      .catch(() => api.queueStep(full))
  },

  /* ------------------------- 交互 ------------------------- */

  onChooseLeft() {
    this.commitSide('left')
  },

  onChooseRight() {
    this.commitSide('right')
  },

  commitSide(side) {
    if (this.locked) return
    const state = this.state
    if (!state) return
    if (state.phase !== 'choosing' && state.phase !== 'followup') return
    let latencyMs = null
    if (state.phase === 'choosing') {
      latencyMs = Math.max(0, Date.now() - (this.roundShownAt || Date.now()))
      this.pendingLatency = latencyMs
    }
    this.locked = true
    this.setData({
      flying: side,
      dragging: false,
      dragX: side === 'left' ? -620 : 620,
      dragRot: side === 'left' ? -12 : 12,
    })
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      this.applyChoice(side)
    }, EXIT_MS)
  },

  applyChoice(side) {
    const pack = this.pack
    let next
    try {
      if (this.state.phase === 'choosing') {
        next = engine.chooseSide(pack, this.state, side)
      } else if (this.state.phase === 'followup') {
        next = engine.chooseFollowup(pack, this.state, side)
      } else {
        this.locked = false
        return
      }
    } catch (e) {
      console.error('选择失败', e)
      this.locked = false
      wx.showToast({ title: '操作失败，请重试', icon: 'none' })
      this.render()
      return
    }
    this.state = next

    if (next.phase === 'followup') {
      // 进入追问：先展示追问卡，不提交、不推进回合；但要落盘（刷新页面能恢复追问状态）
      this.persist()
      this.locked = false
      this.render()
      return
    }

    // 进入结果页：存档、同步这一步、渲染
    this.persist()
    this.submitStepRemote(next.lastStep, this.pendingLatency)
    this.pendingLatency = null
    this.locked = false
    this.render()
  },

  onContinue() {
    if (!this.state || this.state.phase !== 'result') return
    let next
    try {
      next = engine.continueGame(this.pack, this.state)
    } catch (e) {
      console.warn('continueGame 失败', e)
      return
    }
    this.state = next
    this.persist()
    this.locked = false
    this.render()
    // 赢得或失败都已在提交该回合时同步至云端；这里只需刷新 outbox
    if (next.phase === 'ended') api.flushOutbox()
  },

  onTouchStart(e) {
    if (this.locked) return
    const state = this.state
    if (!state || (state.phase !== 'choosing' && state.phase !== 'followup')) return
    const t = e.touches && e.touches[0]
    if (!t) return
    this.touch = { x: t.clientX, dx: 0 }
    this.setData({ dragging: true })
  },

  onTouchMove(e) {
    if (!this.touch) return
    const t = e.touches && e.touches[0]
    if (!t) return
    const dx = t.clientX - this.touch.x
    this.touch.dx = dx
    this.setData({
      dragX: dx,
      dragRot: Math.max(-12, Math.min(12, dx / 18)),
    })
  },

  onTouchEnd() {
    if (!this.touch) return
    const dx = this.touch.dx
    this.touch = null
    this.setData({ dragging: false })
    if (Math.abs(dx) >= DRAG_THRESHOLD) {
      this.commitSide(dx < 0 ? 'left' : 'right')
    } else {
      this.setData({ dragX: 0, dragRot: 0 })
    }
  },

  onRestart() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    store.clearSave()
    this.locked = false
    this.startNewGame()
  },

  onPoster() {
    const ending = this.data.ending
    if (!ending || !this.state) return
    const pack = this.pack
    const state = this.state
    const data = {
      title: '三十天温柔狩猎',
      subtitle: '王权式反诈卡牌',
      packTitle: pack.meta.title,
      endingCode: ending.code,
      endingName: ending.name,
      endingText: ending.text,
      isWin: ending.isWin,
      rounds: ending.roundsDone,
      totalRounds: pack.meta.totalRounds,
      dangerCount: ending.dangerCount,
      meters: pack.meta.meters.map((m) => ({ zh: m.zh, value: state.meters[m.key], max: m.max })),
      date: formatDate(new Date()),
    }
    try {
      wx.setStorageSync(POSTER_KEY, data)
    } catch (e) {}
    wx.navigateTo({ url: '/pages/poster/poster' })
  },

  onBackHome() {
    wx.navigateBack({
      delta: 1,
      fail: () => wx.reLaunch({ url: '/pages/index/index' }),
    })
  },

  onShareAppMessage() {
    const total = this.pack ? this.pack.meta.totalRounds : 20
    const ending = this.data.ending
    const title = ending
      ? '我在《三十天温柔狩猎》走到了结局「' + ending.name + '」，你敢试试吗？'
      : '我在《三十天温柔狩猎》第 ' + this.data.roundNo + '/' + total + ' 回合，你能撑到最后吗？'
    return { title: title, path: '/pages/index/index' }
  },
})

function formatDate(d) {
  const p = (n) => (n < 10 ? '0' + n : '' + n)
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}
