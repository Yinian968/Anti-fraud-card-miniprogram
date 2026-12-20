'use strict'
/**
 * 云函数 qrcode —— 生成分享海报用的小程序码（wxacode.getUnlimited）
 * 入参：{ scene?: string(<=32), page?: string, envVersion?: 'release'|'trial'|'develop' }
 * 出参：{ ok: true, base64 } 或 { ok: false, error, errCode }
 */
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event) => {
  try {
    const scene = String((event && event.scene) || 'p=poster').slice(0, 32)
    const page = String((event && event.page) || 'pages/index/index')
    const envVersion = ['release', 'trial', 'develop'].indexOf(event && event.envVersion) >= 0
      ? event.envVersion
      : 'release'
    const res = await cloud.openapi.wxacode.getUnlimited({
      scene,
      page,
      checkPath: true,
      envVersion,
      width: 430,
      autoColor: false,
      lineColor: { r: 216, g: 180, b: 90 },
      isHyaline: false,
    })
    if (!res || !res.buffer) {
      return { ok: false, error: '小程序码接口没有返回图片' }
    }
    const base64 = Buffer.from(res.buffer).toString('base64')
    return { ok: true, base64 }
  } catch (err) {
    console.error('[qrcode] error:', err)
    return {
      ok: false,
      error: (err && (err.errMsg || err.message)) || String(err),
      errCode: err && err.errCode,
    }
  }
}
