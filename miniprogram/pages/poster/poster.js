const POSTER_DATA_KEY = 'wf_poster_data'
const W = 750
const H = 1200

Page({
  data: {
    saving: false,
    qrState: '', // '' | 'ok' | 'fallback'
    error: '',
  },

  onLoad() {
    let data = null
    try {
      data = wx.getStorageSync(POSTER_DATA_KEY)
    } catch (e) {}
    if (!data || !data.endingName) {
      this.setData({ error: '没有可展示的战绩数据，请先完成一局游戏' })
      return
    }
    this.posterData = data
    if (wx.showShareMenu) wx.showShareMenu({ menus: ['shareAppMessage'] })
  },

  onReady() {
    if (!this.posterData) return
    this.initCanvas()
  },

  initCanvas() {
    wx.createSelectorQuery()
      .select('#posterCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        const info = res && res[0]
        if (!info || !info.node) {
          this.setData({ error: '画布初始化失败' })
          return
        }
        const canvas = info.node
        canvas.width = W
        canvas.height = H
        this.canvas = canvas
        this.ctx = canvas.getContext('2d')
        this.ctx.setTransform(1, 0, 0, 1, 0, 0)
        this.drawPoster(null)
        this.fetchQr()
      })
  },

  /* -------------------- 小程序码 -------------------- */
  fetchQr() {
    this.drawPoster(null)
    if (!wx.cloud) {
      this.setData({ qrState: 'fallback' })
      return
    }
    wx.cloud.callFunction({
      name: 'qrcode',
      data: {
        scene: 'p=poster',
        page: 'pages/index/index',
        envVersion: 'release',
      },
      success: (res) => {
        const r = res && res.result
        if (r && r.ok && r.base64) {
          this.loadQrImage(r.base64)
        } else {
          this.setData({ qrState: 'fallback' })
          this.drawPoster(null)
        }
      },
      fail: () => {
        this.setData({ qrState: 'fallback' })
        this.drawPoster(null)
      },
    })
  },

  loadQrImage(base64) {
    const fs = wx.getFileSystemManager()
    const filePath = wx.env.USER_DATA_PATH + '/wf_qrcode.png'
    try {
      fs.writeFileSync(filePath, base64, 'base64')
    } catch (e) {
      this.setData({ qrState: 'fallback' })
      return
    }
    const img = this.canvas.createImage()
    img.onload = () => {
      this.qrImage = img
      this.setData({ qrState: 'ok' })
      this.drawPoster(img)
    }
    img.onerror = () => {
      this.setData({ qrState: 'fallback' })
      this.drawPoster(null)
    }
    img.src = filePath
  },

  /* -------------------- 绘制 -------------------- */
  drawPoster(qrImage) {
    const ctx = this.ctx
    if (!ctx) return
    const d = this.posterData
    ctx.clearRect(0, 0, W, H)

    // 背景
    ctx.fillStyle = '#0a0806'
    ctx.fillRect(0, 0, W, H)
    const bg = ctx.createRadialGradient(W / 2, 420, 40, W / 2, 420, 760)
    bg.addColorStop(0, 'rgba(216, 180, 90, 0.13)')
    bg.addColorStop(0.55, 'rgba(216, 180, 90, 0.03)')
    bg.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 边框
    ctx.strokeStyle = 'rgba(216, 180, 90, 0.55)'
    ctx.lineWidth = 2
    this.strokeRoundRect(26, 26, W - 52, H - 52, 18)
    ctx.strokeStyle = 'rgba(216, 180, 90, 0.18)'
    ctx.lineWidth = 1
    this.strokeRoundRect(40, 40, W - 80, H - 80, 12)

    // 页眉
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#d8b45a'
    ctx.font = '600 24px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText('王 权 式 反 诈 卡 牌', W / 2, 108)
    ctx.fillStyle = '#f3ead2'
    ctx.font = 'bold 64px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText(d.title || '三十天温柔狩猎', W / 2, 178)
    ctx.fillStyle = 'rgba(216, 180, 90, 0.7)'
    ctx.fillRect(W / 2 - 90, 220, 180, 2)

    // 关卡名
    ctx.fillStyle = 'rgba(245, 239, 224, 0.62)'
    ctx.font = '26px "PingFang SC", "Microsoft YaHei", sans-serif'
    this.drawWrapped(d.packTitle || '', W / 2, 258, 600, 38, 2, 'center')

    // 结局
    ctx.fillStyle = d.isWin ? '#d8b45a' : '#e06a5e'
    ctx.font = '600 26px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText(d.isWin ? '通 关' : '结 局', W / 2, 372)
    ctx.fillStyle = '#f3ead2'
    ctx.font = 'bold 78px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText(d.endingName || '', W / 2, 444)

    // 结局文案
    ctx.fillStyle = 'rgba(245, 239, 224, 0.82)'
    ctx.font = '28px "PingFang SC", "Microsoft YaHei", sans-serif'
    this.drawWrapped(d.endingText || '', W / 2, 508, 580, 46, 4, 'center')

    // 数据面板
    const px = 80
    const py = 760
    const pw = W - 160
    const ph = 168
    ctx.fillStyle = 'rgba(245, 239, 224, 0.05)'
    this.fillRoundRect(px, py, pw, ph, 16)
    ctx.strokeStyle = 'rgba(216, 180, 90, 0.28)'
    ctx.lineWidth = 1
    this.strokeRoundRect(px, py, pw, ph, 16)

    ctx.textAlign = 'left'
    ctx.fillStyle = 'rgba(245, 239, 224, 0.65)'
    ctx.font = '24px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText('走过回合', px + 30, py + 42)
    ctx.fillText('危险卡', px + pw - 150, py + 42)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#f3ead2'
    ctx.font = 'bold 34px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText((d.rounds || 0) + ' / ' + (d.totalRounds || 20), px + pw / 2 - 10, py + 44)
    ctx.fillText(String(d.dangerCount || 0), px + pw - 30, py + 44)

    // 四维数值
    const meters = d.meters || []
    const colW = pw / Math.max(1, meters.length)
    meters.forEach((m, i) => {
      const cx = px + colW * i + colW / 2
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(245, 239, 224, 0.55)'
      ctx.font = '22px "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.fillText(m.zh, cx, py + 88)
      ctx.fillStyle = '#f3ead2'
      ctx.font = 'bold 32px "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.fillText(String(m.value), cx, py + 126)
      const bw = 86
      const bx = cx - bw / 2
      const by = py + 148
      ctx.fillStyle = 'rgba(245, 239, 224, 0.14)'
      this.fillRoundRect(bx, by, bw, 6, 3)
      const pct = Math.max(0, Math.min(1, (m.value - 0) / (m.max || 100)))
      ctx.fillStyle = '#d8b45a'
      this.fillRoundRect(bx, by, Math.max(2, bw * pct), 6, 3)
    })

    // 小程序码区
    const qx = 96
    const qy = 958
    const qs = 164
    if (qrImage) {
      ctx.drawImage(qrImage, qx, qy, qs, qs)
    } else {
      ctx.fillStyle = 'rgba(245, 239, 224, 0.06)'
      this.fillRoundRect(qx, qy, qs, qs, 10)
      ctx.strokeStyle = 'rgba(216, 180, 90, 0.45)'
      ctx.lineWidth = 1
      this.strokeRoundRect(qx, qy, qs, qs, 10)
      ctx.fillStyle = 'rgba(245, 239, 224, 0.5)'
      ctx.textAlign = 'center'
      ctx.font = '22px "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.fillText('小程序码', qx + qs / 2, qy + qs / 2 - 14)
      ctx.fillStyle = 'rgba(245, 239, 224, 0.35)'
      ctx.font = '18px "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.fillText('发布后可扫码', qx + qs / 2, qy + qs / 2 + 18)
    }

    ctx.textAlign = 'left'
    ctx.fillStyle = '#f3ead2'
    ctx.font = '600 30px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText('扫码开始你的', qx + qs + 34, qy + 56)
    ctx.fillText('反诈推演', qx + qs + 34, qy + 100)
    ctx.fillStyle = 'rgba(245, 239, 224, 0.5)'
    ctx.font = '22px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText('三十天温柔狩猎 · 一张牌一天', qx + qs + 34, qy + 140)
    ctx.fillStyle = 'rgba(245, 239, 224, 0.35)'
    ctx.font = '20px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText(d.date || '', qx + qs + 34, qy + 174)
  },

  drawWrapped(text, cx, y, maxWidth, lineHeight, maxLines, align) {
    const ctx = this.ctx
    const lines = []
    let line = ''
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (ch === '\n') {
        lines.push(line)
        line = ''
        continue
      }
      if (ctx.measureText(line + ch).width > maxWidth && line) {
        lines.push(line)
        line = ch
      } else {
        line += ch
      }
    }
    if (line) lines.push(line)
    const out = lines.slice(0, maxLines)
    if (lines.length > maxLines) out[maxLines - 1] = out[maxLines - 1].slice(0, -1) + '…'
    ctx.textAlign = align || 'center'
    out.forEach((ln, i) => ctx.fillText(ln, cx, y + i * lineHeight))
    return y + out.length * lineHeight
  },

  fillRoundRect(x, y, w, h, r) {
    const ctx = this.ctx
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
    ctx.fill()
  },

  strokeRoundRect(x, y, w, h, r) {
    const ctx = this.ctx
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
    ctx.stroke()
  },

  /* -------------------- 保存 -------------------- */
  onSave() {
    if (this.data.saving || !this.canvas) return
    this.setData({ saving: true })
    wx.canvasToTempFilePath({
      canvas: this.canvas,
      fileType: 'png',
      success: (res) => {
        wx.saveImageToPhotosAlbum({
          filePath: res.tempFilePath,
          success: () => {
            this.setData({ saving: false })
            wx.showToast({ title: '已保存到相册', icon: 'success' })
          },
          fail: (err) => {
            this.setData({ saving: false })
            this.handleAlbumFail(err)
          },
        })
      },
      fail: () => {
        this.setData({ saving: false })
        wx.showToast({ title: '生成图片失败', icon: 'none' })
      },
    })
  },

  handleAlbumFail(err) {
    const msg = (err && err.errMsg) || ''
    if (/auth|authorize|deny/i.test(msg)) {
      wx.showModal({
        title: '需要相册权限',
        content: '保存海报需要“添加到相册”权限，请在设置里打开。',
        confirmText: '去设置',
        success: (r) => {
          if (r.confirm) wx.openSetting({})
        },
      })
    } else {
      wx.showToast({ title: '保存失败', icon: 'none' })
    }
  },

  onShareAppMessage() {
    const d = this.posterData || {}
    return {
      title: '我在《三十天温柔狩猎》走到了结局「' + (d.endingName || '？') + '」，你敢试试吗？',
      path: '/pages/index/index',
    }
  },
})
