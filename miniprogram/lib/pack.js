'use strict'
/**
 * 关卡包加载：
 *   1) 云数据库只读拉取（packs → pack_versions，需按 README 配置安全规则）
 *   2) 本地缓存（wx.storage）
 *   3) 小程序包内兜底（data/level_02.pack.json）
 * 返回 { pack, version, hash, source: 'cloud' | 'cache' | 'bundled' }
 */
// 小程序 require 不能直接加载 .json 文件（会被当成 .js 解析报 module not defined），
// 所以包内兜底数据用 .js 模块：module.exports = { ...pack }（由 content/scripts/sync-shared.mjs 生成）
const BUNDLED_PACK = require('../data/level_02.pack.js')

const PACK_CODE = 'level_02'
const CACHE_KEY = 'wf_pack_cache_v1'

function getBundled() {
  return { pack: BUNDLED_PACK, version: 1, hash: '', source: 'bundled' }
}

function readCache() {
  try {
    const cache = wx.getStorageSync(CACHE_KEY)
    if (cache && cache.pack && cache.pack.meta && cache.pack.rounds) return cache
  } catch (e) {}
  return null
}

function writeCache(entry) {
  try {
    wx.setStorageSync(CACHE_KEY, entry)
  } catch (e) {}
}

function isPackLike(pack) {
  return !!(
    pack &&
    pack.schemaVersion === 1 &&
    pack.meta &&
    Array.isArray(pack.rounds) &&
    pack.rounds.length === pack.meta.totalRounds
  )
}

/** 从云数据库读取已发布关卡包（只读，安全规则见 docs/云开发操作清单.md） */
function fetchCloudPack() {
  if (!wx.cloud) return Promise.reject(new Error('无云能力'))
  const db = wx.cloud.database()
  return db
    .collection('packs')
    .where({ code: PACK_CODE, status: 'published' })
    .limit(1)
    .get()
    .then((res) => {
      const packDoc = res.data && res.data[0]
      if (!packDoc) throw new Error('packs 集合里没有已发布的 ' + PACK_CODE)
      return db
        .collection('pack_versions')
        .where({ packId: PACK_CODE, version: packDoc.currentVersion, status: 'published' })
        .limit(1)
        .get()
        .then((r2) => {
          const versionDoc = r2.data && r2.data[0]
          if (!versionDoc || !isPackLike(versionDoc.payload)) throw new Error('pack_versions 里没有可用版本')
          return {
            pack: versionDoc.payload,
            version: versionDoc.version,
            hash: versionDoc.payloadHash || '',
            source: 'cloud',
          }
        })
    })
}

/**
 * 加载关卡包：云端优先 → 缓存 → 包内兜底。
 * 永远 resolve（除非包内兜底也坏了）。
 */
function loadPack() {
  return fetchCloudPack()
    .then((entry) => {
      writeCache(entry)
      return entry
    })
    .catch(() => {
      const cache = readCache()
      if (cache && isPackLike(cache.pack)) return { pack: cache.pack, version: cache.version || 1, hash: cache.hash || '', source: 'cache' }
      return getBundled()
    })
}

module.exports = { PACK_CODE, loadPack, getBundled, fetchCloudPack, isPackLike }
