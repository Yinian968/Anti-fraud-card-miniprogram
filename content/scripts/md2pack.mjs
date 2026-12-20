#!/usr/bin/env node
/**
 * md2pack.mjs —— 手写关卡 Markdown（level_02 模板）→ pack JSON（schema v1）
 *
 * 模板就是 `content/levels/level_02.md` 这份的格式：
 *   ## 0｜怎么读这张图 / ## 1｜四维账本 / ## 2｜主线棋盘 / ## 3｜结局 / ## 4｜手法索引
 * 规则（判定时机、判死顺序、失败线、单卡上限）都从 md 里读，不写死在代码里。
 *
 * 用法：
 *   node content/scripts/md2pack.mjs content/levels/level_02.md --out content/levels/level_02.pack.json
 *   node content/scripts/md2pack.mjs content/levels/level_02.md --out out.json --code level_03
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, resolve } from 'node:path'

/** 中文维度名 → 稳定 key（与小程序 / 云函数 / 校验器一致） */
export const METER_ZH = { 信任: 'trust', 警觉: 'alert', 信息: 'info', 资产: 'asset' }
export const METER_ZH_REV = { trust: '信任', alert: '警觉', info: '信息', asset: '资产' }
/** 资产是绝对金额，不参与“三维单卡上限” */
export const CAP_EXCLUDED = ['asset']
/** 四幕固定切分（md 不写幕标签，由回合号推） */
export const DEFAULT_ACTS = [
  { from: 1, to: 5, name: '钩子' },
  { from: 6, to: 10, name: '脱轨' },
  { from: 11, to: 15, name: '收割' },
  { from: 16, to: 20, name: '收网' },
]

export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`
  const keys = Object.keys(value).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`
}

export function payloadHash(pack) {
  return createHash('sha256').update(canonicalStringify(pack)).digest('hex')
}

const fail = (line, msg) => {
  throw new Error(`[md2pack] ${line ? `第 ${line} 行：` : ''}${msg}`)
}

function splitSections(lines) {
  const sections = {}
  let cur = null
  lines.forEach((raw, i) => {
    const m = raw.match(/^##\s+([0-4])｜(.*)$/)
    if (m) {
      cur = { title: m[2].trim(), lines: [], startLine: i + 1 }
      sections[m[1]] = cur
      return
    }
    if (cur) cur.lines.push({ text: raw, no: i + 1 })
  })
  return sections
}

function parseDeltas(text, lineNo) {
  const out = { trust: 0, alert: 0, info: 0, asset: 0 }
  const seen = new Set()
  for (const m of text.matchAll(/(信任|警觉|信息|资产)\s*([+-]\s*\d+)/g)) {
    const key = METER_ZH[m[1]]
    if (!key) fail(lineNo, `未知维度 ${m[1]}`)
    if (seen.has(key)) fail(lineNo, `维度 ${m[1]} 重复出现`)
    seen.add(key)
    out[key] = Number(m[2].replace(/\s+/g, ''))
  }
  if (!seen.size) fail(lineNo, `无法解析数值：〔${text}〕`)
  return out
}

function parseResult(text, lineNo) {
  if (text.startsWith('↩')) {
    return { type: 'merge', text: text.replace(/^↩\s*/, '').trim() }
  }
  const m = text.match(/^☠【(E\d\d)\s+([^】]+)】(.*)$/)
  if (!m) fail(lineNo, `无法识别的结算行：${text}`)
  let narration = m[3].trim()
  const hint = narration.match(/｜→\s*([GW]\d+)\s*(.*)$/)
  const result = { type: 'danger', code: m[1], name: m[2].trim(), narration: '' }
  if (hint) {
    result.narration = narration.slice(0, hint.index).trim()
    result.endingHint = hint[1]
    if (hint[2]) result.endingHintName = hint[2].trim()
  } else {
    result.narration = narration
  }
  return result
}

function parseChoice(line, lineNo) {
  const t = line.text.replace(/^\s*- /, '')
  const m = t.match(/^(◁|▷)「(.*)」〔([^〕]*)〕/)
  if (!m) fail(lineNo, `无法识别的选项行：${t}`)
  return {
    side: m[1] === '◁' ? 'left' : 'right',
    text: m[2].trim(),
    deltas: parseDeltas(m[3], lineNo),
    reply: null,
    result: null,
  }
}

function parseLedger(section) {
  const got = {}
  for (const { text, no } of section.lines) {
    if (!text.startsWith('- ')) continue
    const body = text.slice(2).trim()
    const [head, ...rest] = body.split('｜').map((s) => s.trim())
    if (head === '起始') {
      got.init = {}
      for (const item of rest) {
        const m = item.match(/^(\S+)\s+(-?\d+)$/)
        if (!m) fail(no, `起始值无法解析：${item}`)
        const key = METER_ZH[m[1]] || fail(no, `未知维度：${m[1]}`)
        got.init[key] = Number(m[2])
      }
    } else if (head === '范围') {
      got.range = {}
      for (const item of rest) {
        const m = item.match(/^(\S+)\s+(-?\d+)\s*[-~～]\s*(-?\d+)$/)
        if (!m) fail(no, `范围无法解析：${item}`)
        const key = METER_ZH[m[1]] || fail(no, `未知维度：${m[1]}`)
        got.range[key] = { min: Number(m[2]), max: Number(m[3]) }
      }
    } else if (head === '单卡上限') {
      const m = body.match(/≤\s*(\d+)/)
      if (!m) fail(no, `单卡上限无法解析：${body}`)
      got.sumAbsMax = Number(m[1])
    } else if (head === '破线') {
      got.failLines = []
      for (const item of rest) {
        const m = item.match(/^(\S+?)\s*=\s*(-?\d+)\s*→\s*([GW]\d+)/)
        if (!m) fail(no, `破线无法解析：${item}`)
        const key = METER_ZH[m[1]] || fail(no, `未知维度：${m[1]}`)
        got.failLines.push({ key, value: Number(m[2]), ending: m[3] })
      }
    } else if (head === '判死顺序') {
      got.judgeOrder = rest.join(' ').split(/[→\s]+/).filter(Boolean)
    } else if (head === '胜利') {
      const m = body.match(/→\s*([GW]\d+)/)
      if (!m) fail(no, `胜利结局无法解析：${body}`)
      got.winEnding = m[1]
    } else if (head === '判定时机') {
      if (!/立即/.test(body)) fail(no, '本模板只支持“选择后立即判定”的判定时机')
      got.judgeTiming = 'immediate'
    }
  }
  return got
}

function parseEndings(section) {
  const endings = {}
  for (const { text, no } of section.lines) {
    if (!text.startsWith('- ')) continue
    const body = text.slice(2).trim()
    const m = body.match(/^(🏆|☠)\s*([GW]\d+)\s+(.+?)（([^）]+)）｜(.+)$/)
    if (!m) fail(no, `结局行无法解析：${body}`)
    const code = m[2]
    if (endings[code]) fail(no, `结局编号重复：${code}`)
    endings[code] = {
      code,
      type: code.startsWith('W') ? 'win' : 'fail',
      name: m[3].trim(),
      condition: m[4].trim(),
      text: m[5].trim(),
    }
  }
  return endings
}

function parseMethodIndex(section) {
  const index = {}
  for (const { text, no } of section.lines) {
    if (!text.startsWith('- ')) continue
    const body = text.slice(2).trim()
    const m = body.match(/^(E\d\d)\s+([^｜]+)｜(.*)$/)
    if (!m) fail(no, `手法索引行无法解析：${body}`)
    if (index[m[1]]) fail(no, `手法索引编号重复：${m[1]}`)
    index[m[1]] = { code: m[1], name: m[2].trim(), note: m[3].trim() }
  }
  return index
}

function parseRounds(section) {
  const rounds = []
  let round = null
  let choice = null // 最近一次选项（主选项或追问选项）
  let inFollowup = false
  for (const { text, no } of section.lines) {
    if (!/^\s*- /.test(text)) continue
    const ind = (text.match(/^ */) || [''])[0].length
    const body = text.replace(/^\s*- /, '')

    const rm = body.match(/^【(\d\d)·([^】]+)】(.*)$/)
    if (rm) {
      const index = Number(rm[1])
      let carry = ''
      let question = ''
      let rest = rm[3]
      const cm = rest.match(/〔承接：([^〕]*)〕/)
      if (cm) { carry = cm[1].trim(); rest = rest.replace(cm[0], '') }
      const qm = rest.match(/「(.*)」/)
      if (!qm) fail(no, `回合 ${rm[1]} 缺少骗子台词`)
      question = qm[1].trim()
      round = {
        id: `r${String(index).padStart(2, '0')}`,
        index,
        title: rm[2].trim(),
        carry,
        question,
        choices: {},
        followup: null,
        indent: ind,
      }
      rounds.push(round)
      choice = null
      inFollowup = false
      continue
    }
    if (!round) {
      // 允许“主线棋盘”标题下的说明行（如 `- 剧情链（竖着一条…）`）出现在第一张牌之前
      if (rounds.length === 0 && !body.startsWith('【')) continue
      fail(no, '回合之外出现了牌面节点')
    }
    const rel = ind - round.indent

    const fm = body.match(/^【追问(\d\d)·([^】]+)】「(.*)」$/)
    if (fm && rel === 8) {
      round.followup = {
        id: `f${fm[1]}`,
        title: fm[2].trim(),
        question: fm[3].trim(),
        choices: {},
      }
      inFollowup = true
      choice = null
      continue
    }

    if (/^[◁▷]/.test(body)) {
      const parsed = parseChoice({ text }, no)
      if (inFollowup) {
        if (rel !== 12) fail(no, `追问选项缩进应为 +12，实际 +${rel}`)
        if (round.followup.choices[parsed.side]) fail(no, `追问 ${round.followup.id} 选项重复`)
        round.followup.choices[parsed.side] = parsed
        choice = parsed
      } else {
        if (rel !== 4) fail(no, `回合 ${round.index} 选项缩进应为 +4，实际 +${rel}`)
        if (round.choices[parsed.side]) fail(no, `回合 ${round.index} 选项重复`)
        round.choices[parsed.side] = parsed
        choice = parsed
      }
      continue
    }

    if (body.startsWith('「')) {
      if (!choice) fail(no, '回话之前没有选项')
      if (!inFollowup && rel === 8) { choice.reply = body.replace(/^「|」$/g, '').trim(); continue }
      if (inFollowup && rel === 16) { choice.reply = body.replace(/^「|」$/g, '').trim(); continue }
      fail(no, `回话缩进异常：+${rel}`)
    }

    if (body.startsWith('↩') || body.startsWith('☠')) {
      if (!choice) fail(no, '结算之前没有选项')
      if (!inFollowup && rel === 12) { choice.result = parseResult(body, no); continue }
      if (inFollowup && rel === 20) { choice.result = parseResult(body, no); continue }
      fail(no, `结算缩进异常：+${rel}`)
    }

    fail(no, `无法识别的节点：${body}`)
  }

  for (const r of rounds) {
    if (!r.choices.left || !r.choices.right) fail(null, `回合 ${r.index} 必须有两个主选项`)
    for (const side of ['left', 'right']) {
      const c = r.choices[side]
      if (c.reply === null && !(side === 'right' && r.followup)) fail(null, `回合 ${r.index} ${side} 缺少回话`)
      if (c.result === null && !(side === 'right' && r.followup)) fail(null, `回合 ${r.index} ${side} 缺少结算`)
    }
    if (r.followup) {
      for (const side of ['left', 'right']) {
        const c = r.followup.choices[side]
        if (!c) fail(null, `追问 ${r.followup.id} 缺少 ${side} 选项`)
        if (!c.reply) fail(null, `追问 ${r.followup.id} ${side} 缺少回话`)
        if (!c.result) fail(null, `追问 ${r.followup.id} ${side} 缺少结算`)
      }
    }
  }
  return rounds
}

/**
 * 解析一份关卡 md。
 * @param {string} mdText
 * @param {{ code?: string }} [opts]
 */
export function parseLevel(mdText, opts = {}) {
  const lines = mdText.split(/\r?\n/)
  const h1 = lines.find((l) => /^#\s+/.test(l)) || ''
  const titleFull = h1.replace(/^#\s+/, '').trim()
  const sections = splitSections(lines)
  for (const k of ['0', '1', '2', '3']) {
    if (!sections[k]) fail(null, `缺少章节 ## ${k}｜…`)
  }

  // —— 标题解析：`角色名 ·「身份」—— 骗术·类型（20 张）`
  let protagonist = { name: '', identity: '' }
  let scamType = ''
  const tm = titleFull.match(/^(.+?)\s*·「(.+?)」——\s*(.+?)(?:（\d+\s*张）)?$/)
  if (tm) {
    protagonist = { name: tm[1].trim(), identity: tm[2].trim() }
    scamType = tm[3].trim()
  }

  const ledger = parseLedger(sections['1'])
  const rounds = parseRounds(sections['2'])
  const endings = parseEndings(sections['3'])
  const methodIndex = sections['4'] ? parseMethodIndex(sections['4']) : {}

  // —— 维度配置 ——
  if (!ledger.init || !ledger.range || !ledger.failLines) {
    fail(null, '四维账本缺少 起始 / 范围 / 破线')
  }
  const meterOrder = ['trust', 'alert', 'info', 'asset']
  const meters = meterOrder.map((key) => {
    const init = ledger.init[key]
    const range = ledger.range[key]
    const fl = ledger.failLines.find((f) => f.key === key)
    if (init === undefined) fail(null, `缺少维度 ${key} 的起始值`)
    if (!range) fail(null, `缺少维度 ${key} 的范围`)
    let failCfg = null
    if (fl) {
      const op = fl.value === range.max ? '>=' : fl.value === range.min ? '<=' : null
      if (!op) fail(null, `维度 ${key} 的破线 ${fl.value} 不在范围边界上`)
      failCfg = { op, value: fl.value, ending: fl.ending }
    }
    return {
      key,
      zh: METER_ZH_REV[key],
      init: init,
      min: range.min,
      max: range.max,
      fail: failCfg,
      countInCap: !CAP_EXCLUDED.includes(key),
    }
  })

  if (!ledger.judgeOrder || !ledger.judgeOrder.length) fail(null, '缺少 判死顺序')
  if (!ledger.winEnding) fail(null, '缺少 胜利 结局')
  if (!ledger.sumAbsMax) fail(null, '缺少 单卡上限')

  const totalRounds = rounds.length
  const acts = DEFAULT_ACTS.map((a) => ({ ...a, to: Math.min(a.to, totalRounds) })).filter((a) => a.from <= totalRounds)
  for (const r of rounds) {
    const act = acts.find((a) => r.index >= a.from && r.index <= a.to)
    r.act = act ? act.name : ''
  }

  // —— 危险卡图鉴（按 E 码去重）——
  const dangerCards = {}
  let eOccurrences = 0
  const collect = (result, where) => {
    if (!result || result.type !== 'danger') return
    eOccurrences += 1
    const { code, name, narration, endingHint, endingHintName } = result
    const prev = dangerCards[code]
    if (prev && (prev.name !== name || prev.narration !== narration)) {
      fail(null, `危险卡 ${code} 在 ${where} 与之前的名字/旁白不一致`)
    }
    if (!prev) {
      dangerCards[code] = { code, name, narration, ...(endingHint ? { endingHint, endingHintName } : {}) }
    }
  }
  for (const r of rounds) {
    collect(r.choices.left.result, r.id + '.left')
    collect(r.choices.right.result, r.id + '.right')
    if (r.followup) {
      collect(r.followup.choices.left.result, r.followup.id + '.left')
      collect(r.followup.choices.right.result, r.followup.id + '.right')
    }
  }

  // —— 结局：失败线只能引用已定义的 G，且必须和判死顺序对得上 ——
  const failCodes = meters.filter((m) => m.fail).map((m) => m.fail.ending)
  for (const c of failCodes) if (!endings[c]) fail(null, `破线引用了未定义的结局 ${c}`)
  if (!endings[ledger.winEnding]) fail(null, `未定义的胜利结局 ${ledger.winEnding}`)
  for (const c of ledger.judgeOrder) if (!failCodes.includes(c)) fail(null, `判死顺序里的 ${c} 没有对应破线`)
  for (const c of failCodes) if (!ledger.judgeOrder.includes(c)) fail(null, `破线结局 ${c} 不在判死顺序里`)
  const expectedEndings = [...failCodes, ledger.winEnding].sort()
  const actualEndings = Object.keys(endings).sort()
  if (JSON.stringify(expectedEndings) !== JSON.stringify(actualEndings)) {
    fail(null, `结局表与规则不一致：规则要求 [${expectedEndings.join(',')}]，md 里有 [${actualEndings.join(',')}]`)
  }

  // —— 手法索引与危险卡对账 ——
  const usedCodes = Object.keys(dangerCards).sort()
  const indexCodes = Object.keys(methodIndex).sort()
  if (indexCodes.length) {
    if (JSON.stringify(usedCodes) !== JSON.stringify(indexCodes)) {
      fail(null, `手法索引与正文 E 卡不一致：正文 [${usedCodes.join(',')}]，索引 [${indexCodes.join(',')}]`)
    }
    for (const c of usedCodes) {
      if (methodIndex[c].name !== dangerCards[c].name) {
        fail(null, `手法索引 ${c} 名称与正文不一致：「${methodIndex[c].name}」vs「${dangerCards[c].name}」`)
      }
    }
  }

  const code = opts.code || (opts.fileName ? opts.fileName.replace(/\.md$/i, '') : 'level')
  const pack = {
    schemaVersion: 1,
    id: code,
    meta: {
      code,
      title: titleFull,
      protagonist,
      scamType,
      totalRounds,
      meters,
      judgeOrder: [...ledger.judgeOrder],
      judgeTiming: 'immediate',
      winEnding: ledger.winEnding,
      singleCardCap: {
        sumAbsMax: ledger.sumAbsMax,
        meters: meters.filter((m) => m.countInCap).map((m) => m.key),
      },
      acts,
    },
    rounds: rounds.map(({ indent, ...r }) => r),
    dangerCards,
    endings,
  }

  return {
    pack,
    warnings: [],
    stats: {
      rounds: rounds.length,
      followups: rounds.filter((r) => r.followup).length,
      dangerCards: usedCodes.length,
      eOccurrences,
      endings: Object.keys(endings).length,
      methodIndex: indexCodes.length,
    },
  }
}

/** 解析文件并输出 pack JSON */
export function convertFile(inPath, { outPath, code } = {}) {
  const md = readFileSync(inPath, 'utf8')
  const { pack, stats, warnings } = parseLevel(md, {
    code: code || undefined,
    fileName: inPath.split(/[\\/]/).pop(),
  })
  if (outPath) {
    mkdirSync(dirname(resolve(outPath)), { recursive: true })
    writeFileSync(outPath, JSON.stringify(pack, null, 2) + '\n', 'utf8')
  }
  return { pack, stats, warnings, hash: payloadHash(pack) }
}

// ---------- CLI ----------
if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('md2pack.mjs')) {
  const args = process.argv.slice(2)
  let inPath = null
  let outPath = null
  let code = null
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out') outPath = args[++i]
    else if (args[i] === '--code') code = args[++i]
    else if (!inPath) inPath = args[i]
  }
  if (!inPath) {
    console.error('用法: node md2pack.mjs <level.md> --out <pack.json> [--code level_xx]')
    process.exit(1)
  }
  try {
    const { pack, stats, hash, warnings } = convertFile(inPath, { outPath, code })
    console.log(`[md2pack] OK  ${pack.id}`)
    console.log(`  title: ${pack.meta.title}`)
    console.log(`  rounds=${stats.rounds} followups=${stats.followups} dangerCards=${stats.dangerCards} eOccurrences=${stats.eOccurrences} endings=${stats.endings}`)
    console.log(`  payloadHash: ${hash}`)
    if (outPath) console.log(`  → ${outPath}`)
    if (warnings.length) console.warn('  warnings:', warnings)
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
}
