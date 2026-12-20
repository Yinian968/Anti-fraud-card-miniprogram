'use strict'
/**
 * 本地存档（wx.storage）。存档结构：
 *   { packCode, packVersion, runId, startedAt, updatedAt, state }
 * state 就是 engine 的状态对象（可 JSON 序列化）。
 */
const SAVE_KEY = 'wf_save_v1'

function loadSave() {
  try {
    const save = wx.getStorageSync(SAVE_KEY)
    if (save && typeof save === 'object' && save.state) return save
  } catch (e) {}
  return null
}

function saveSave(save) {
  try {
    wx.setStorageSync(SAVE_KEY, save)
    return true
  } catch (e) {
    console.warn('保存存档失败', e)
    return false
  }
}

function clearSave() {
  try {
    wx.removeStorageSync(SAVE_KEY)
  } catch (e) {}
}

module.exports = { SAVE_KEY, loadSave, saveSave, clearSave }
