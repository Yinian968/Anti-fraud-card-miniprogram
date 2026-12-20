#!/usr/bin/env node
/**
 * sync-shared.mjs —— 把同一份引擎/关卡包同步到多个运行位置，避免手改多份。
 *   1. miniprogram/lib/engine.js  → cloudfunctions/api/engine.js
 *   2. content/levels/level_02.pack.json → miniprogram/data/level_02.pack.js
 *      （小程序 require 不能加载 .json，要包成 CommonJS 模块：module.exports = {...}）
 *
 * 用法：node content/scripts/sync-shared.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')

function packJsContent(packJsonText) {
  const pack = JSON.parse(packJsonText)
  return (
    '// 自动生成，请勿手改：由 content/scripts/sync-shared.mjs 从 content/levels/level_02.pack.json 生成\n' +
    '// 小程序 require 不支持 .json，所以兜底关卡包以 CommonJS 模块形式存在\n' +
    'module.exports = ' + packJsonText.trim() + '\n'
  )
}

const pairs = [
  {
    from: 'miniprogram/lib/engine.js',
    to: 'cloudfunctions/api/engine.js',
    transform: (text) => text,
  },
  {
    from: 'content/levels/level_02.pack.json',
    to: 'miniprogram/data/level_02.pack.js',
    transform: packJsContent,
  },
]

for (const { from, to, transform } of pairs) {
  const src = resolve(root, from)
  const dst = resolve(root, to)
  if (!existsSync(src)) {
    console.error(`缺少源文件：${from}`)
    process.exit(1)
  }
  mkdirSync(dirname(dst), { recursive: true })
  const content = transform(readFileSync(src, 'utf8'))
  if (existsSync(dst) && readFileSync(dst, 'utf8') === content) {
    console.log(`[sync-shared] 已是最新：${to}`)
  } else {
    writeFileSync(dst, content, 'utf8')
    console.log(`[sync-shared] 同步：${from} → ${to}`)
  }
}
