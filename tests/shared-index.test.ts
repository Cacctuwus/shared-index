import { expect, test } from 'claude-code/testing'

// 這個檔案裡的課程、計畫、日期和路徑都是虛構的測試資料。
// All courses, projects, dates and paths in this file are made-up test data.

type Files = Record<string, string>

const INDEX = 'C:/work/共用/目錄.md'
const ARCHIVE = 'C:/work/共用/封存/目錄.md'
/** 檔案在，但是讀不到。 */
const LOCKED = '（讀不到）'
const PAGE = '# 目錄\n- 英文：期末 12/28\n- 歷史：期末 12/23\n- 地理：期末那週\n- 讀書會：第三次'

/** 在 Windows 上跑測試時，/home/… 會被補上磁碟代號，拿掉才比得起來。 */
const at = (path: string) => path.replace(/\\/g, '/').replace(/^[a-z]:(?=\/home\/)/i, '')

// 這些 hook 站在插件下面，代替真正的檔案系統和對話。
const engine = (on: any, root: string | (() => string), files: Files, isCloud = false) => {
  on('env.get', (_: unknown, e: { name: string }) => ({
    value: isCloud && e.name === 'CLAUDE_CODE_REMOTE' ? 'true' : undefined,
  }))
  on('session.root', () => ({ value: typeof root === 'string' ? root : root() }))
  on('fs.exists', (_: unknown, e: { path: string }) => ({
    value: files[at(e.path)] !== undefined,
  }))
  on('fs.read', (_: unknown, e: { path: string }) => {
    const text = files[at(e.path)]
    if (text === undefined) throw new Error('read failed: ENOENT')
    if (text === LOCKED) throw new Error('read failed: EBUSY')
    return { value: text }
  })
  on('classic.SessionStart', () => ({}))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text, context: e.context }))

  on('turn.complete', (_: unknown, e: any) => ({ text: e.text }))

  const kept = new Map<string, unknown>()
  on('store.get', (_: unknown, e: { key: string }) => ({ value: kept.get(e.key) }))
  on('store.set', (_: unknown, e: { key: string; value: unknown }) => {
    kept.set(e.key, e.value)
    return { value: undefined }
  })
  const clock = { now: Date.parse('2026-12-17T08:00:00') }
  on('clock.now', () => ({ value: clock.now }))
  return clock
}

const askAll = async ($: any, text: string, kind = 'composer'): Promise<string> => {
  const result = await $.prompt.submit({ text, origin: { kind }, wait: false })
  return (result.context ?? []).join('\n')
}

/** 每一輪都有的現在時間另外測，這裡先拿掉。 */
const ask = async ($: any, text: string, kind?: string): Promise<string> =>
  (await askAll($, text, kind)).replace(/【現在時間】[^\n]*\n?/, '')

const done = ($: any, reason: string) =>
  $.turn.complete({ text: '好', reason, turnId: 't1', durationMs: 1 })

test('第一句話看到整份目錄，第二句不重複', async ($, on) => {
  engine(on, 'C:\\work\\英文', { [INDEX]: PAGE })
  expect(await ask($, '你好')).toContain('英文：期末 12/28')
  expect(await ask($, '再問一句')).toBe('')
})

test('別的 session 改了目錄，只收到改過的那幾行', async ($, on) => {
  const files: Files = { [INDEX]: PAGE }
  engine(on, 'C:\\work\\英文', files)
  await ask($, '你好')
  files[INDEX] = PAGE.replace('期末 12/23', '期末改到 12/30')
  const update = await ask($, '歷史哪天考')
  expect(update).toContain('期末改到 12/30')
  expect(update).toContain('歷史：期末 12/23')
  expect(update).not.toContain('英文')
  expect(await ask($, '謝謝')).toBe('')
})

test('整份和更新都提醒寫回，並說明目錄不是待辦', async ($, on) => {
  const files: Files = { [INDEX]: PAGE }
  engine(on, 'C:\\work\\英文', files)
  const first = await ask($, '你好')
  expect(first).toContain('回覆前用 Edit 改那一行')
  expect(first).toContain('不是待辦')
  expect(first).toContain('不是使用者這次的要求')
  files[INDEX] = PAGE.replace('期末 12/23', '期末改到 12/30')
  expect(await ask($, '再問')).toContain('回覆前用 Edit 改那一行')
})

test('壓縮或重開之後，再給一次整份', async ($, on) => {
  engine(on, 'C:\\work\\英文', { [INDEX]: PAGE })
  await ask($, '你好')
  await $.classic.SessionStart({ source: 'compact' })
  expect(await ask($, '繼續')).toContain('英文：期末 12/28')
})

test('工作做到一半壓縮了：當場補回目錄和每輪提醒，不等下一句話', async ($, on) => {
  const files: Files = { [INDEX]: PAGE, 'C:/work/共用/提醒.md': '先查原始資料。' }
  engine(on, 'C:\\work\\英文', files)
  await ask($, '你好')
  files[INDEX] = PAGE.replace('期末 12/23', '期末改到 12/30')
  const back = (await $.classic.SessionStart({ source: 'compact' })).additionalContext?.join('\n')
  expect(back).toContain('英文：期末 12/28')
  expect(back).toContain('期末改到 12/30')
  expect(back).toContain('【每輪提醒】先查原始資料。')
  // 補的那次萬一沒送到，下一句話還有；再下一句就不重複。
  expect(await ask($, '繼續')).toContain('英文：期末 12/28')
  expect(await ask($, '再繼續')).toBe('【每輪提醒】先查原始資料。')
})

test('剛開對話或沒有目錄時，不另外補', async ($, on) => {
  const files: Files = { [INDEX]: PAGE }
  engine(on, 'C:\\work\\英文', files)
  expect((await $.classic.SessionStart({ source: 'startup' })).additionalContext ?? []).toEqual([])
  delete files[INDEX]
  expect((await $.classic.SessionStart({ source: 'compact' })).additionalContext ?? []).toEqual([])
})

/** 只留「日期到了」那一段。 */
const due = (context: string) => {
  const from = context.indexOf('【這幾件事的日期到了】')
  return from < 0 ? '' : context.slice(from)
}

test('寫下之後日期才到的，說可能過時；已經更新過的和還沒到的不說', async ($, on) => {
  engine(on, 'C:\\work\\英文', {
    [INDEX]: [
      '# 目錄',
      '- **昨天考的**：期末 12/16（更新 2026-12-10）',
      '- **今天考的**：12月17日 10:00（更新 2026-12-16）',
      '- **考完有更新**：12/16 考完了，等成績（更新 2026-12-16）',
      '- **以後的事**：期末 12/27，寒假 1/11 開始（更新 2026-12-10）',
      '- **路徑和分數不算**：小考 20/20 →`報告/12/16.md`（更新 2026-12-10）',
      '- **沒寫更新日期**：12/16 剪頭髮',
    ].join('\n'),
  })
  const note = due(await ask($, '你好'))
  expect(note).toContain('昨天考的（12/16）')
  expect(note).toContain('今天考的（今天 10:00，還沒到）')
  expect(note).not.toContain('考完有更新')
  expect(note).not.toContain('以後的事')
  expect(note).not.toContain('路徑和分數')
  expect(note).not.toContain('剪頭髮')
  expect(due(await ask($, '再問'))).toBe('')
})

test('對話開了好幾天，日期到的那天才說，改好就不說', async ($, on) => {
  const page = '# 目錄\n- **甲**：12/18 交（更新 2026-12-10）\n- **乙**：1/2 報到（更新 2026-12-10）'
  const files: Files = { [INDEX]: page }
  const clock = engine(on, 'C:\\work\\英文', files)
  expect(due(await ask($, '你好'))).toBe('')
  clock.now = Date.parse('2026-12-19T12:00:00')
  expect(due(await ask($, '早安'))).toContain('甲（12/18）')
  expect(due(await ask($, '再問'))).toBe('')
  files[INDEX] = page.replace('12/18 交（更新 2026-12-10）', '12/18 交了（更新 2026-12-19）')
  expect(due(await ask($, '交了'))).toBe('')
  // 跨年：1/2 是明年的。
  clock.now = Date.parse('2027-01-03T12:00:00')
  const later = due(await ask($, '新年快樂'))
  expect(later).toContain('乙（1/2）')
  expect(later).not.toContain('甲')
})

test('當天早上改過的行，下午的時間過了也要說；從還沒到變成過了會再說一次', async ($, on) => {
  const page = [
    '# 目錄',
    '- **甲**：期末 **12/17（四）13:00–15:00**，某教室，考試範圍已公布（更新 2026-12-17）',
    '- **乙**：12/17 11:00 已考完，等成績（更新 2026-12-17）',
    '- **丙**：12/17 寄出，等回信（更新 2026-12-17）',
    '- **丁**：報名 12/17 12:00–12/20 12:00（更新 2026-12-10）',
  ].join('\n')
  const files: Files = { [INDEX]: page }
  const clock = engine(on, 'C:\\work\\英文', files)
  const morning = due(await ask($, '早安'))
  expect(morning).toContain('甲（今天 13:00–15:00，還沒到）')
  expect(morning).toContain('丁（今天 12:00，還沒到）')
  expect(morning).not.toContain('乙')
  expect(morning).not.toContain('丙')

  clock.now = Date.parse('2026-12-17T14:00:00')
  expect(due(await ask($, '一'))).toContain('甲（今天 13:00–15:00，正在進行）')
  clock.now = Date.parse('2026-12-17T18:20:00')
  const evening = await askAll($, '二')
  expect(evening).toContain('【現在時間】2026-12-17（四）18:20')
  expect(evening).toContain('甲（今天 13:00–15:00，時間已經過了）')
  expect(evening).toContain('不要叫使用者去準備')
  expect(due(await ask($, '三'))).toBe('')

  // 隔天還是沒人更新。
  clock.now = Date.parse('2026-12-18T09:00:00')
  expect(due(await ask($, '四'))).toContain('甲（12/17）')
  files[INDEX] = page.replace('13:00–15:00**，某教室', '** 已考完')
  expect(due(await ask($, '五'))).not.toContain('甲')
})

test('每一句話和壓縮後都附現在時間；沒有目錄就不附', async ($, on) => {
  const files: Files = { [INDEX]: PAGE }
  engine(on, 'C:\\work\\英文', files)
  expect(await askAll($, '你好')).toContain('【現在時間】2026-12-17（四）08:00')
  expect(await askAll($, '再問')).toBe('【現在時間】2026-12-17（四）08:00')
  const back = (await $.classic.SessionStart({ source: 'compact' })).additionalContext?.join('\n')
  expect(back).toContain('【現在時間】2026-12-17（四）08:00')
  delete files[INDEX]
  await $.classic.SessionStart({ source: 'startup' })
  expect(await askAll($, '新的')).not.toContain('現在時間')
})

test('雲端：時區不是使用者的，不說現在幾點，也不判斷過了沒', async ($, on) => {
  const page = '# 目錄\n- **甲**：12/17 9:00 交（更新 2026-12-10）'
  const clock = engine(on, '/home/user/courses', { '/home/user/courses/共用/目錄.md': page }, true)
  clock.now = Date.parse('2026-12-17T18:00:00')
  const first = await askAll($, '你好', 'sdk')
  expect(first).toContain('甲（12/17 就是今天）')
  expect(first).not.toContain('現在時間')
})

test('封存的事只提醒自己那個資料夾', async ($, on) => {
  const files = {
    [INDEX]: PAGE,
    [ARCHIVE]: '- 網站改版｜資料夾：舊網站｜12/17 封存',
  }
  engine(on, 'C:\\work\\舊網站', files)
  expect(await ask($, '繼續')).toContain('網站改版')
})

test('其他資料夾看不到封存的事', async ($, on) => {
  const files = {
    [INDEX]: PAGE,
    [ARCHIVE]: '- 網站改版｜資料夾：舊網站｜12/17 封存',
  }
  engine(on, 'C:\\work\\英文', files)
  expect(await ask($, '你好')).not.toContain('網站改版')
})

test('剛裝好還沒有目錄：問一次要不要設定，之後不再問', async ($, on) => {
  engine(on, 'D:\\別的專案', {})
  expect(await ask($, '你好')).toContain('還沒設定')
  await done($, 'answer')
  expect(await ask($, '再問一句')).toBe('')
  await $.classic.SessionStart({ source: 'startup' })
  expect(await ask($, '新的對話')).toBe('')
})

test('第一次對話失敗（例如沒登入），下次會再問', async ($, on) => {
  engine(on, 'D:\\別的專案', {})
  expect(await ask($, '你好')).toContain('還沒設定')
  await done($, 'error')
  expect(await ask($, '你好')).toContain('還沒設定')
})

test('不能整份覆蓋目錄，其他檔案照常寫', async ($, on) => {
  engine(on, 'C:\\work\\英文', { [INDEX]: PAGE })
  on('tool.call', () => ({ result: {}, text: '寫好了' }))
  const write = (file_path: string) =>
    $.tool.call({ tool: 'Write', file_path, content: 'x' })
  expect(JSON.stringify(await write('C:\\work\\共用\\目錄.md'))).toContain('別的 session')
  expect(JSON.stringify(await write('C:\\work\\英文\\筆記.md'))).toContain('寫好了')
})

test('第一次建立目錄時可以寫', async ($, on) => {
  engine(on, 'C:\\work\\英文', {})
  on('tool.call', () => ({ result: {}, text: '寫好了' }))
  const made = await $.tool.call({ tool: 'Write', file_path: 'C:\\work\\共用\\目錄.md', content: PAGE })
  expect(JSON.stringify(made)).toContain('寫好了')
})

test('不是使用者說的話，不拿來問要不要設定', async ($, on) => {
  engine(on, 'D:\\別的專案', {})
  expect(await ask($, '排程', 'scheduled-trigger')).toBe('')
  expect(await ask($, '你好')).toContain('還沒設定')
})

const DATED =
  '# 目錄\n- 舊計畫：等回信（更新 2026-10-01）\n- 新計畫：進行中（更新 2026-12-10）'

test('太久沒更新的事會問，七天內不重複問', async ($, on) => {
  const clock = engine(on, 'C:\\work\\英文', { [INDEX]: DATED })
  const first = await ask($, '你好')
  const asked = first.slice(first.indexOf('天沒更新'))
  expect(first).toContain('超過 30 天沒更新')
  expect(asked).toContain('舊計畫')
  expect(asked).not.toContain('新計畫')
  await done($, 'answer')

  await $.classic.SessionStart({ source: 'startup' })
  expect(await ask($, '你好')).not.toContain('天沒更新')

  clock.now += 8 * 86_400_000
  await $.classic.SessionStart({ source: 'startup' })
  expect(await ask($, '你好')).toContain('天沒更新')
})

test('設成 0 就不問', { options: { staleDays: 0 } }, async ($, on) => {
  engine(on, 'C:\\work\\英文', { [INDEX]: DATED })
  expect(await ask($, '你好')).not.toContain('天沒更新')
})

test(
  '可以指定共用資料夾的位置',
  { options: { folder: 'E:\\研究\\共用' } },
  async ($, on) => {
    engine(on, 'D:\\別的專案', { 'E:/研究/共用/目錄.md': PAGE })
    expect(await ask($, '你好')).toContain('英文：期末 12/28')
  },
)

test('自己用 Edit 改的不再通知，別的 session 同時改的仍然通知', async ($, on) => {
  const files: Files = { [INDEX]: PAGE.replace(/\n/g, '\r\n') }
  engine(on, 'C:\\work\\英文', files)
  on('tool.call', (_: unknown, e: any) => {
    files[INDEX] = files[INDEX]!.replace(e.old_string, () => e.new_string)
    return { result: {}, text: '改好了' }
  })
  const edit = (old_string: string, new_string: string) =>
    $.tool.call({ tool: 'Edit', file_path: 'c:\\work\\共用\\目錄.md', old_string, new_string })

  await ask($, '你好')
  await edit('英文：期末 12/28', '英文：考完了 $& 滿分')
  expect(files[INDEX]).toContain('考完了')
  expect(await ask($, '謝謝')).toBe('')

  await edit('地理：期末那週', '地理：12/30')
  files[INDEX] = files[INDEX]!.replace('期末 12/23', '期末改到 12/30')
  const update = await ask($, '還有嗎')
  expect(update).toContain('歷史：期末改到 12/30')
  expect(update).not.toContain('地理')
  expect(update).not.toContain('英文')
})

const LONG =
  '- **甲課**：小考滿分。' +
  '已經做完的事一。已經做完的事二。'.repeat(12) +
  '報告 12/27 截止（還沒交；要印出來）。期末 1/5 考（更新 2026-12-16）→ `甲課/筆記.md`'
const RULE = `- **大家都要遵守**：${'規則內容。'.repeat(60)}`
const LONG_PAGE = `# 目錄\n${LONG}\n${RULE}\n- **乙課**：期末 12/28\n- **丙課**：進行中`

test('再長的行也完整送出，不替 Claude 挑重點', async ($, on) => {
  engine(on, 'C:\\work\\乙課', { [INDEX]: LONG_PAGE })
  expect(await ask($, '你好')).toContain(LONG_PAGE)
})

test('把一行改得太長會提醒搬走細節；縮短或正常長度不提', async ($, on) => {
  const files: Files = { [INDEX]: PAGE }
  engine(on, 'C:\\work\\英文', files)
  on('tool.call', (_: unknown, e: any) => {
    files[INDEX] = files[INDEX]!.replace(e.old_string, () => e.new_string)
    return { result: {}, text: '改好了' }
  })
  const edit = async (old_string: string, new_string: string) =>
    JSON.stringify(
      await $.tool.call({ tool: 'Edit', file_path: 'C:\\work\\共用\\目錄.md', old_string, new_string }),
    )

  await ask($, '你好')
  expect(await edit('期末 12/28', '期末 12/29')).not.toContain('太長')
  const long = `期末 12/29，${'細節'.repeat(150)}`
  const hint = await edit('期末 12/29', long)
  expect(hint).toContain('目錄這一行太長')
  expect(hint).toContain('使用者定的規定')
  expect(hint).toContain('改好了')
  expect(await edit(long, long.slice(0, 250))).not.toContain('太長')
  expect(await edit('歷史：期末 12/23', '歷史：期末 12/23，交了')).not.toContain('太長')
  expect(await ask($, '謝謝')).toBe('')
})

test('長的行改了，只送改過的句子和不再適用的句子', async ($, on) => {
  const files: Files = { [INDEX]: LONG_PAGE }
  engine(on, 'C:\\work\\乙課', files)
  await ask($, '你好')
  files[INDEX] = LONG_PAGE.replace('12/27 截止', '延到 12/30').replace('2026-12-16', '2026-12-17')
  const update = await ask($, '再問')
  expect(update).toContain('新的：報告 延到 12/30（還沒交；要印出來）。')
  expect(update).toContain('不再適用：報告 12/27 截止（還沒交；要印出來）。')
  expect(update).toContain('（更新 2026-12-17）')
  expect(update).not.toContain('做完的事')
})

test('寫別的檔案時，不去找目錄在哪', async ($, on) => {
  const read: string[] = []
  const files = new Proxy({ [INDEX]: PAGE } as Files, {
    get: (all, path: string) => {
      read.push(path)
      return all[path]
    },
  })
  engine(on, 'C:\\work\\英文', files)
  on('tool.call', () => ({ result: {}, text: '寫好了' }))
  const write = (file_path: string) => $.tool.call({ tool: 'Write', file_path, content: 'x' })
  await write('C:\\work\\英文\\筆記.md')
  expect(read.length).toBe(0)
  expect(JSON.stringify(await write('C:\\work\\共用\\目錄.MD'))).toContain('別的 session')
  expect(read.length > 0).toBe(true)
})

test('Edit 失敗時，不當成已經改了', async ($, on) => {
  const files: Files = { [INDEX]: PAGE }
  engine(on, 'C:\\work\\英文', files)
  on('tool.call', () => ({ result: 'x', text: '失敗', isError: true }) as any)
  await ask($, '你好')
  await $.tool.call({
    tool: 'Edit', file_path: 'C:\\work\\共用\\目錄.md',
    old_string: '期末 12/23', new_string: '期末改到 12/30',
  }).catch(() => undefined)
  files[INDEX] = PAGE.replace('期末 12/23', '期末改到 12/30')
  expect(await ask($, '歷史')).toContain('期末改到 12/30')
})

test('太久沒更新：對話失敗不算問過，下一句再問', async ($, on) => {
  engine(on, 'C:\\work\\英文', { [INDEX]: DATED })
  expect(await ask($, '你好')).toContain('天沒更新')
  await done($, 'error')
  expect(await ask($, '你好')).toContain('天沒更新')
  await done($, 'answer')
  expect(await ask($, '再問')).toBe('')
})

test('第一句是排程送的，等使用者說話時才問', async ($, on) => {
  engine(on, 'C:\\work\\英文', { [INDEX]: DATED })
  expect(await ask($, '排程', 'scheduled-trigger')).not.toContain('天沒更新')
  await done($, 'answer')
  expect(await ask($, '你好')).toContain('天沒更新')
})

test('暫時讀到空的或讀不到，不會說整份被拿掉，也不會問要不要設定', async ($, on) => {
  const files: Files = { [INDEX]: PAGE }
  engine(on, 'C:\\work\\英文', files)
  await ask($, '你好')
  files[INDEX] = ''
  expect(await ask($, '一')).toBe('')
  delete files[INDEX]
  expect(await ask($, '二')).toBe('')
  files[INDEX] = PAGE
  expect(await ask($, '三')).toBe('')
})

test('檔案在但讀不到時，不說還沒設定', async ($, on) => {
  engine(on, 'C:\\work\\英文', { [INDEX]: LOCKED })
  expect(await ask($, '你好')).toBe('')
})

test('空的目錄可以整份寫入', async ($, on) => {
  engine(on, 'C:\\work\\英文', { [INDEX]: '\uFEFF\r\n' })
  on('tool.call', () => ({ result: {}, text: '寫好了' }))
  const made = await $.tool.call({ tool: 'Write', file_path: 'C:\\work\\共用\\目錄.md', content: PAGE })
  expect(JSON.stringify(made)).toContain('寫好了')
})

test('只有換行或 BOM 不同，不算有更新', async ($, on) => {
  const files: Files = { [INDEX]: PAGE }
  engine(on, 'C:\\work\\英文', files)
  await ask($, '你好')
  files[INDEX] = `\uFEFF${PAGE.replace(/\n/g, '\r\n')}`
  expect(await ask($, '再問')).toBe('')
})

test('磁碟根目錄也找得到', async ($, on) => {
  engine(on, 'C:\\', { 'C:/共用/目錄.md': PAGE })
  expect(await ask($, '你好')).toContain('英文：期末 12/28')
})

test('換到另一個大資料夾時，給那邊的整份目錄', async ($, on) => {
  const at = { root: 'C:\\work\\英文' }
  engine(on, () => at.root, { [INDEX]: PAGE, 'D:/研究/共用/目錄.md': '# 研究\n- 論文：二審' })
  await ask($, '你好')
  at.root = 'D:\\研究\\論文'
  const moved = await ask($, '換了')
  expect(moved).toContain('論文：二審')
  expect(moved).not.toContain('拿掉')
})

test('日期寫法不標準也認得，亂寫的不理會', async ($, on) => {
  const page = '# 目錄\n- 甲（更新 2026/9/1）\n- 乙(更新：2026-9-2)\n- 丙（更新 2026-13-45）\n- 丁（更新 上週）'
  engine(on, 'C:\\work\\英文', { [INDEX]: page })
  const first = await ask($, '你好')
  const asked = first.slice(first.indexOf('天沒更新'))
  expect(asked).toContain('甲')
  expect(asked).toContain('乙')
  expect(asked).not.toContain('丙')
  expect(asked).not.toContain('丁')
})

test('目錄太長時在整行的地方切斷，並提醒整理', async ($, on) => {
  const lines = Array.from({ length: 900 }, (_, i) => `- 第${i}件事：進行中的某件事情`)
  engine(on, 'C:\\work\\英文', { [INDEX]: lines.join('\n') })
  const first = await ask($, '你好')
  const shown = first.split('\n').filter(line => line.startsWith('- 第'))
  expect(first).toContain('目錄太長')
  expect(first.length).toBeLessThan(12_300)
  expect(shown.every(line => line.endsWith('某件事情'))).toBe(true)
})

test('專案散在別處時，封存提醒看專案資料夾名稱', { options: { folder: '"E:\\研究"' } }, async ($, on) => {
  engine(on, 'D:\\資料\\Survey', {
    'E:/研究/共用/目錄.md': PAGE,
    'E:/研究/共用/封存/目錄.md': '- 問卷｜資料夾：survey｜12/1 結束',
  })
  const first = await ask($, '你好')
  expect(first).toContain('英文：期末 12/28')
  expect(first).toContain('問卷')
})

test('設定裡填到 目錄.md 也找得到', { options: { folder: 'E:\\研究\\共用\\目錄.md' } }, async ($, on) => {
  engine(on, 'D:\\別的專案', { 'E:/研究/共用/目錄.md': PAGE })
  expect(await ask($, '你好')).toContain('英文：期末 12/28')
})

test('桌面版的排程訊息不會把問題問掉', async ($, on) => {
  engine(on, 'C:\\work\\英文', { [INDEX]: DATED })
  expect(await ask($, '<scheduled-task name="每日檢查">檢查信件</scheduled-task>', 'sdk')).not.toContain('天沒更新')
  await done($, 'answer')
  expect(await ask($, '你好', 'sdk')).toContain('天沒更新')
})

test('已經有目錄的人，在別的資料夾不會再被問要不要設定', async ($, on) => {
  const at = { root: 'C:\\work\\英文' }
  engine(on, () => at.root, { [INDEX]: PAGE })
  await ask($, '你好')
  at.root = 'D:\\別的專案'
  await $.classic.SessionStart({ source: 'startup' })
  expect(await ask($, '新的對話')).toBe('')
})

test('有粗體名稱的行改了，只給新的那行；整行拿掉的仍然會說', async ($, on) => {
  const page = '# 目錄\n- **甲**：12/20 交\n- **乙**：等回信\n- **丙**：進行中\n- **丁**：進行中'
  const files: Files = { [INDEX]: page }
  engine(on, 'C:\\work\\英文', files)
  await ask($, '你好')
  files[INDEX] = page.replace('12/20 交', '延到 12/27').replace('\n- **乙**：等回信', '')
  const update = await ask($, '再問')
  expect(update).toContain('延到 12/27')
  expect(update).not.toContain('12/20 交')
  expect(update).toContain('已經拿掉')
  expect(update).toContain('乙')
})

const REMINDER = 'C:/work/共用/提醒.md'

test('有提醒檔：每一輪都附上，標題和註解不算', async ($, on) => {
  engine(on, 'C:\\work\\英文', {
    [INDEX]: PAGE,
    [REMINDER]: '# 提醒\n<!-- 每輪都會附，寫短一點 -->\n下結論前先打開原始資料確認。',
  })
  const first = await ask($, '你好')
  expect(first).toContain('英文：期末 12/28')
  expect(first).toContain('【每輪提醒】下結論前先打開原始資料確認。')
  const second = await ask($, '再問一句')
  expect(second).toBe('【每輪提醒】下結論前先打開原始資料確認。')
  expect(await ask($, '排程', 'scheduled-trigger')).toContain('每輪提醒')
})

test('沒有提醒檔、或只有標題時，什麼都不附', async ($, on) => {
  const files: Files = { [INDEX]: PAGE }
  engine(on, 'C:\\work\\英文', files)
  await ask($, '你好')
  expect(await ask($, '再問')).toBe('')
  files[REMINDER] = '# 提醒\n\n'
  expect(await ask($, '三')).toBe('')
})

test('提醒太長時只給前面', async ($, on) => {
  engine(on, 'C:\\work\\英文', { [INDEX]: PAGE, [REMINDER]: '查'.repeat(1000) })
  await ask($, '你好')
  const second = await ask($, '再問')
  expect(second).toContain('提醒太長')
  expect(second.length).toBeLessThan(340)
})

const CLOUD_INDEX = '/home/user/courses/共用/目錄.md'

test('雲端：repo 裡的目錄看得到，並說明改了要 commit', async ($, on) => {
  const files: Files = { [CLOUD_INDEX]: PAGE }
  engine(on, '/home/user/courses', files, true)
  const first = await ask($, '你好', 'sdk')
  expect(first).toContain('英文：期末 12/28')
  expect(first).toContain('commit')
  files[CLOUD_INDEX] = PAGE.replace('期末 12/23', '期末改到 12/30')
  expect(await ask($, '再問', 'sdk')).toContain('期末改到 12/30')
})

test('雲端：不問要不要設定，也不問結束了沒（每次都是新電腦，記不住問過）', async ($, on) => {
  const files: Files = {}
  engine(on, '/home/user/courses', files, true)
  expect(await ask($, '你好', 'sdk')).toBe('')
  files[CLOUD_INDEX] = DATED
  const first = await ask($, '再問', 'sdk')
  expect(first).toContain('舊計畫')
  expect(first).not.toContain('天沒更新')
})

test('本機：不提 commit', async ($, on) => {
  engine(on, 'C:\\work\\英文', { [INDEX]: PAGE })
  expect(await ask($, '你好')).not.toContain('commit')
})

test('雲端：封存提醒和擋整份覆蓋照常', async ($, on) => {
  const files = { [CLOUD_INDEX]: PAGE, '/home/user/courses/共用/封存/目錄.md': '- 舊報告｜資料夾：英文｜12/1 結束' }
  engine(on, '/home/user/courses/英文', files, true)
  on('tool.call', () => ({ result: {}, text: '寫好了' }))
  expect(await ask($, '你好', 'sdk')).toContain('舊報告')
  const write = await $.tool.call({ tool: 'Write', file_path: CLOUD_INDEX, content: 'x' })
  expect(JSON.stringify(write)).toContain('別的 session')
})
