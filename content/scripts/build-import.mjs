#!/usr/bin/env node
/**
 * build-import.mjs —— 把 pack JSON 变成云开发控制台可导入的 JSON Lines，
 * 同时同步一份离线兜底包到 `miniprogram/data/`。
 *
 * 用法：node content/scripts/build-import.mjs
 * 产出：
 *   content/import/packs.jsonl          （集合 packs，1 条文档）
 *   content/import/pack_versions.jsonl  （集合 pack_versions，1 条文档）
 *   miniprogram/data/level_02.pack.js （小程序离线兜底，CommonJS 模块）
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { payloadHash } from './md2pack.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const packPath = resolve(root, 'content/levels/level_02.pack.json')
if (!existsSync(packPath)) {
  console.error('未找到 content/levels/level_02.pack.json，请先运行 md2pack.mjs')
  process.exit(1)
}
const pack = JSON.parse(readFileSync(packPath, 'utf8'))
const hash = payloadHash(pack)
const now = new Date().toISOString()
const version = 1

const packDoc = {
  _id: pack.id,
  code: pack.id,
  title: pack.meta.title,
  schemaVersion: pack.schemaVersion,
  status: 'published',
  currentVersion: version,
  roundCount: pack.meta.totalRounds,
  createdAt: now,
  updatedAt: now,
}

const versionDoc = {
  _id: `${pack.id}_v${version}`,
  packId: pack.id,
  packCode: pack.id,
  version,
  schemaVersion: pack.schemaVersion,
  status: 'published',
  payload: pack,
  payloadHash: hash,
  skillId: null,
  model: null,
  promptHash: null,
  genJobId: null,
  createdBy: 'manual:level_02.md',
  createdAt: now,
  publishedAt: now,
}

mkdirSync(resolve(root, 'content/import'), { recursive: true })
// 微信云开发控制台的「导入 JSON」：文件选择器只认 .json 扩展名，
// 但内容必须是 JSON Lines（每行一个 JSON 对象，不是对象数组）——所以两组文件内容完全相同。
const packsLines = JSON.stringify(packDoc) + '\n'
const versionsLines = JSON.stringify(versionDoc) + '\n'
writeFileSync(resolve(root, 'content/import/packs.jsonl'), packsLines, 'utf8')
writeFileSync(resolve(root, 'content/import/pack_versions.jsonl'), versionsLines, 'utf8')
writeFileSync(resolve(root, 'content/import/packs.json'), packsLines, 'utf8')
writeFileSync(resolve(root, 'content/import/pack_versions.json'), versionsLines, 'utf8')

mkdirSync(resolve(root, 'miniprogram/data'), { recursive: true })
// 小程序 require 不支持 .json：把兜底包写成 CommonJS 模块
writeFileSync(
  resolve(root, 'miniprogram/data/level_02.pack.js'),
  '// 自动生成，请勿手改：由 content/scripts/build-import.mjs 生成\n' +
    '// 小程序 require 不支持 .json，所以兜底关卡包以 CommonJS 模块形式存在\n' +
    'module.exports = ' + JSON.stringify(pack, null, 2) + '\n',
  'utf8'
)
// 旧的 .json 兜底文件（小程序 require 会报 module not defined），删掉避免误用
try {
  const stale = resolve(root, 'miniprogram/data/level_02.pack.json')
  if (existsSync(stale)) unlinkSync(stale)
} catch (e) {}

console.log('[build-import] OK')
console.log(`  ${pack.id} v${version}  hash=${hash}`)
console.log('  → content/import/packs.json / packs.jsonl（内容均为 JSON Lines）')
console.log('  → content/import/pack_versions.json / pack_versions.jsonl')
console.log('  → miniprogram/data/level_02.pack.js')
