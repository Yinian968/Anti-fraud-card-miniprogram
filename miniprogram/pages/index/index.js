const packLib = require('../../lib/pack')
const store = require('../../lib/store')
const api = require('../../lib/api')

Page({
  data: {
    ready: false,
    packTitle: '',
    totalRounds: 20,
    hasSave: false,
    progressText: '',
    savedInfo: null,
  },

  onLoad() {
    // 先用包内兜底数据渲染，云端最新包返回后再更新
    const bundled = packLib.getBundled()
    this.applyPack(bundled.pack)
    packLib
      .loadPack()
      .then((loaded) => {
        this.applyPack(loaded.pack)
      })
      .catch(() => {})
  },

  onShow() {
    this.syncSave()
    api.flushOutbox()
  },

  applyPack(pack) {
    this.pack = pack
    this.setData({
      ready: true,
      packTitle: pack.meta.title,
      totalRounds: pack.meta.totalRounds,
    })
    this.syncSave()
  },

  syncSave() {
    const save = store.loadSave()
    const total = this.data.totalRounds || 20
    let hasSave = false
    let progressText = ''
    if (save && save.packCode === packLib.PACK_CODE && save.state && save.state.phase !== 'ended') {
      hasSave = true
      progressText = '第 ' + save.state.roundIndex + ' / ' + total + ' 回合'
    }
    this.setData({ hasSave: hasSave, progressText: progressText })
  },

  onStartNew() {
    if (this.data.hasSave) {
      wx.showModal({
        title: '新的统治',
        content: '当前进度会被清除，确定重新开始吗？',
        confirmText: '重新开始',
        confirmColor: '#b5302a',
        success: (res) => {
          if (res.confirm) {
            store.clearSave()
            this.goGame(true)
          }
        },
      })
    } else {
      this.goGame(true)
    }
  },

  onContinue() {
    if (this.data.hasSave) this.goGame(false)
  },

  goGame(isNew) {
    wx.navigateTo({ url: '/pages/game/game' + (isNew ? '?new=1' : '') })
  },

  onAbout() {
    wx.showModal({
      title: '三十天温柔狩猎',
      content: '王权式反诈卡牌。左右滑动卡牌做出选择，每张牌结算后立刻判定——四维触到失败线即结束。走完全程且四维未破，才是完美防御。',
      showCancel: false,
      confirmText: '知道了',
    })
  },

  onShareAppMessage() {
    return {
      title: '《三十天温柔狩猎》——你能撑过 20 回合吗？',
      path: '/pages/index/index',
    }
  },
})
