// app.js
const ENV_ID = 'demo-1216-d2gn0d2onbfff6954'

App({
  globalData: {
    env: ENV_ID,
  },
  onLaunch() {
    if (!wx.cloud) {
      console.error('当前基础库过低，无法使用云能力，请升级微信开发者工具基础库')
      return
    }
    wx.cloud.init({
      env: ENV_ID,
      traceUser: true,
    })
    // 静默登录（失败不影响离线游玩）
    try {
      const api = require('./lib/api')
      api.login().then(() => api.flushOutbox()).catch(() => {})
    } catch (e) {
      console.warn('login 跳过', e)
    }
  },
})
