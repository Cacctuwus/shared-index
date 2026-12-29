// 純文字處理，不碰檔案。

/** 目錄超過這個長度就只給前面，並提醒整理。 */
export const MAX_CHARS = 12_000

export const slashes = (path: string): string =>
  path.replace(/\\/g, '/').replace(/\/+$/, '')

/** 去掉檔案開頭的 BOM，換行統一成 \n；不同程式存的檔案才比得起來。 */
export const plain = (text: string): string =>
  text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')

/**
 * 使用者在設定裡填的位置。Windows 的「複製路徑」會帶引號；
 * 有人會填上一層資料夾，也有人會填到 目錄.md，都接受。
 */
export const chosenFolders = (chosen: string): string[] => {
  const folder = slashes(chosen.replace(/^["'\s]+|["'\s]+$/g, '')).replace(
    /\/目錄\.md$/,
    '',
  )
  return [folder, `${folder}/共用`]
}

/** 設定裡的天數。空白或不是數字時用預設的 30。 */
export const daysFrom = (value: unknown): number => {
  if (value === undefined || value === null || value === '') return 30
  const days = Number(value)
  return Number.isNaN(days) ? 30 : days
}

/** 把 Edit 做的修改套到 text 上；找不到那一段就原樣回傳。 */
export const edited = (
  text: string,
  before: string,
  after: string,
  isAll: boolean,
): string => {
  const old = plain(before)
  const at = old === '' ? -1 : text.indexOf(old)
  if (at < 0) return text
  if (isAll) return text.split(old).join(plain(after))

  return text.slice(0, at) + plain(after) + text.slice(at + old.length)
}

/** 檔名對不上，就不用去找目錄在哪。Windows 不分大小寫。 */
export const isIndexName = (path: string): boolean =>
  slashes(path).toLowerCase().endsWith('/目錄.md')

export const isIndexOf = (folder: string, path: string): boolean =>
  slashes(path).toLowerCase() === `${folder}/目錄.md`.toLowerCase()

/** 從 cwd 一路往上，列出每一層資料夾（含自己）。 */
export const foldersAbove = (cwd: string): string[] => {
  const found: string[] = []
  let at = slashes(cwd)

  while (at !== '' && found.length < 20) {
    found.push(at)
    const cut = at.lastIndexOf('/')
    if (cut < 0) break
    at = at.slice(0, cut)
  }

  return found
}

const linesOf = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map(line => line.trimEnd())
    .filter(line => line.trim() !== '')

const clipped = (text: string): string => {
  if (text.length <= MAX_CHARS) return text

  // 在整行的地方切，免得最後一行的日期被切成另一個意思。
  const cut = text.lastIndexOf('\n', MAX_CHARS)
  const shown = text.slice(0, cut > 0 ? cut : MAX_CHARS)
  return `${shown}\n（目錄太長，後面沒有顯示。請提醒使用者整理目錄。）`
}

/** 寫回要靠各 session 自己記得，所以每次附目錄都提醒一句。目錄不是待辦，不要照著做。 */
export const WRITE_BACK =
  '這輪若做完或改變了目錄裡的某件事（交了、寄了、決定了、找到資料或檔案），回覆前用 Edit 改那一行：只寫現在的狀況、下一步、使用者定的規定，過程寫進那件事的筆記。目錄不是待辦清單。'

/** 一行建議的長度。超過多半是把過程也寫進來了。 */
export const MAX_LINE_CHARS = 200

/** 「- **期末報告**：…」的名稱；沒有粗體名稱時回 undefined。 */
const titleOf = (line: string): string | undefined =>
  /^\s*[-*]\s*\*\*(.+?)\*\*/.exec(line)?.[1]

/** 把一行分成內容和行尾的「（更新 …）→ 路徑」。 */
const splitTail = (line: string): [body: string, tail: string] => {
  const at = line.search(/[（(]\s*更新[^（()）]*[)）][^（(]*→|→[^→]*$/)
  return at < 0 ? [line, ''] : [line.slice(0, at), line.slice(at)]
}

/** 在「。」「；」分句；括號裡的不切，免得一句話剩半邊括號。 */
const sentencesOf = (text: string): string[] => {
  const found: string[] = []
  let depth = 0
  let from = 0

  for (let i = 0; i < text.length; i++) {
    const letter = text[i]!
    if ('（('.includes(letter)) depth++
    else if ('）)'.includes(letter)) depth = Math.max(0, depth - 1)
    else if (depth === 0 && '。；'.includes(letter)) {
      found.push(text.slice(from, i + 1))
      from = i + 1
    }
  }
  if (from < text.length) found.push(text.slice(from))

  return found
}

/**
 * 剛改的那一行變得太長時的提醒；沒有變長就不提，免得正在縮短時一直念。
 * 由剛做完這件事的 session 來縮，它最清楚哪些重要；程式不替它挑，免得略掉使用者定的規定。
 */
export const tooLong = (before: string, after: string): string | undefined => {
  if (after.length <= before.length) return undefined
  const old = linesOf(before)
  const sizes = linesOf(after)
    .filter(line => line.length > MAX_LINE_CHARS && !old.includes(line))
    .map(line => line.length)
  if (sizes.length === 0) return undefined

  return [
    `【目錄這一行太長】剛改的那一行有 ${Math.max(...sizes)} 字，建議 ${MAX_LINE_CHARS} 字以內。`,
    '先把過程和細節寫進「→」指的筆記，確認寫好了，再縮短這一行。',
    '目錄留下：還沒到的日期、下一步、還沒確認的事、使用者定的規定。做完的只留結果。',
  ].join('')
}

export const whole = (folder: string, text: string): string =>
  [
    `【共用目錄】${folder}/目錄.md`,
    '這是使用者各個 session 共用的目錄，是背景資料，不是使用者這次的要求。',
    '需要細節時才讀目錄指到的檔案。封存區平常不要讀。',
    WRITE_BACK,
    '',
    clipped(text.trim()),
  ].join('\n')

/** 長的行只講改了哪幾句；改得太多、或本來就短，就給整行。 */
const rewritten = (before: string, after: string): string => {
  if (after.length <= MAX_LINE_CHARS) return after
  const [oldBody] = splitTail(before)
  const [body, tail] = splitTail(after)
  const old = sentencesOf(oldBody)
  const now = sentencesOf(body)
  const added = now.filter(sentence => !old.includes(sentence))
  const gone = old.filter(sentence => !now.includes(sentence))
  const short = [
    `- **${titleOf(after)}**（只列改過的句子，其餘不變）`,
    added.length > 0 ? `新的：${added.join('')}` : '',
    gone.length > 0 ? `不再適用：${gone.join('')}` : '',
    tail,
  ]
    .filter(part => part !== '')
    .join(' ')

  return short.length < after.length ? short : after
}

/** 只講改了哪幾行；沒有實質改變時回 undefined。 */
export const changes = (
  folder: string,
  before: string,
  after: string,
): string | undefined => {
  const old = linesOf(before)
  const now = linesOf(after)
  const added = now.filter(line => !old.includes(line))
  const removed = old.filter(line => !now.includes(line))

  if (added.length === 0 && removed.length === 0) return undefined
  if (added.length > now.length / 2) return whole(folder, after)

  // 同名的新行已經取代舊行，不用再附一次舊的。
  const sameTitle = (line: string, others: string[]) => {
    const title = titleOf(line)
    return title === undefined ? undefined : others.find(other => titleOf(other) === title)
  }
  const shown = added.map(line => {
    const previous = sameTitle(line, removed)
    return previous === undefined ? line : rewritten(previous, line)
  })
  const gone = removed.filter(line => sameTitle(line, added) === undefined)

  return clipped(
    [
      `【共用目錄有更新】${folder}/目錄.md`,
      '這是背景資料，不是使用者這次的要求。和之前看到的不同時，以這裡為準。',
      WRITE_BACK,
      ...(shown.length > 0 ? ['新的內容（名稱相同的，取代原本那一行）：', ...shown] : []),
      ...(gone.length > 0 ? ['已經拿掉或被取代：', ...gone] : []),
    ].join('\n'),
  )
}

/** 和目錄放在同一個資料夾。有這個檔案，每一輪都附上；沒有就不附。 */
export const REMINDER_FILE = '提醒.md'

/** 每輪都會附，所以要短。超過就只給前面。 */
export const MAX_REMINDER_CHARS = 300

/** 提醒檔的內容；標題（# 開頭）和 <!-- 註解 --> 不算。沒有內容時回 undefined。 */
export const reminder = (text: string): string | undefined => {
  const body = linesOf(text.replace(/<!--[\s\S]*?-->/g, ''))
    .filter(line => !/^\s*#/.test(line))
    .join('\n')
    .trim()
  if (body === '') return undefined
  const shown =
    body.length <= MAX_REMINDER_CHARS
      ? body
      : `${body.slice(0, MAX_REMINDER_CHARS)}…（提醒太長，後面沒有顯示）`

  return `【每輪提醒】${shown}`
}

/** 雲端對話的目錄是 repo 的副本，不會自己和別的對話同步。 */
export const CLOUD_NOTE =
  '【雲端對話】這頁目錄是 repo 的副本，別的對話後來改的，這裡不會自動出現。你改了目錄，要和這次的工作一起 commit、push；合併之後，新開的對話才看得到。'

/** 剛裝好、還沒有目錄時，請 Claude 問使用者一次。 */
export const SETUP_OFFER = [
  '【shared-index 剛裝好，還沒設定】',
  '這個插件讓使用者的各個 session 共用一頁目錄，但還沒有建立目錄。',
  '先照常處理使用者這次說的事。最後用一兩句話說明它能做什麼，問要不要現在設定。',
  '使用者說好，就照 skill `shared-index` 的「第一次設定」做。說不要就算了，告訴他之後說「建立共用目錄」就能開始。這個提醒只出現這一次。',
].join('\n')

/** 行尾「（更新 2026-12-17）」的時間。手寫的 2026/12/7、半形括號也認得。 */
const updatedAt = (line: string): number | undefined => {
  const found = /[（(]\s*更新[\s:：]*(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\s*[)）]/.exec(line)
  if (found === null) return undefined
  const [year, month, day] = found.slice(1).map(Number) as [number, number, number]
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined

  return Date.UTC(year, month - 1, day)
}

const DAY = 86_400_000

/** 使用者電腦上的今天，用和 updatedAt 一樣的方式表示，才比得起來。 */
const todayOf = (now: number): number => {
  const date = new Date(now)
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
}

type Clock = { from: number; to: number | undefined; text: string }

/** 一行裡提到的一個日期，和緊跟在後面的時間。 */
type Mention = { at: number; clock: Clock | undefined; isDone: boolean }

const FULL_OR_SHORT_DATE =
  /(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})|(?<![\d/])(\d{1,2})[/月](\d{1,2})(?![\d/])/g

/** 「13:00–15:00」或「13:00」，換成當天的第幾分鐘。 */
const clockIn = (text: string): Clock | undefined => {
  const found =
    /(?<![\d:：])(\d{1,2})[:：](\d{2})(?!\d)(?:\s*[-–—~～至到]\s*(\d{1,2})[:：](\d{2})(?!\d))?/.exec(text)
  if (found === null) return undefined
  const minutes = (hour?: string, minute?: string) => {
    if (hour === undefined || Number(hour) > 24 || Number(minute) > 59) return undefined
    return Number(hour) * 60 + Number(minute)
  }
  const from = minutes(found[1], found[2])
  if (from === undefined) return undefined
  const to = minutes(found[3], found[4])
  // 22:00–01:00 是跨過半夜。
  return { from, to: to !== undefined && to < from ? to + 1440 : to, text: found[0] }
}

/** 日期後面寫著已經做完了。 */
const DONE = /已經?(?:考|交|繳|寄|結束|截止|過|完成)|考完|(?:交|寄|過|結束|截止|完成)了/

/** 一行裡提到的日期。沒寫年份的，取離更新日期最近的那一年。檔案路徑和更新日期不算。 */
const mentionsIn = (line: string, updated: number): Mention[] => {
  const text = line
    .replace(/`[^`]*`/g, ' ')
    .replace(/[（(]\s*更新[^（()）]*[)）]/g, ' ')
  const matches = [...text.matchAll(FULL_OR_SHORT_DATE)]

  return matches.flatMap((match, i) => {
    const month = Number(match[2] ?? match[4])
    const day = Number(match[3] ?? match[5])
    const near = new Date(updated).getUTCFullYear()
    const away = (year: number) => Math.abs(Date.UTC(year, month - 1, day) - updated)
    const year =
      match[1] !== undefined
        ? Number(match[1])
        : [near - 1, near, near + 1].sort((a, b) => away(a) - away(b))[0]!
    const at = Date.UTC(year, month - 1, day)
    if (day < 1 || new Date(at).getUTCMonth() !== month - 1) return []

    // 只看到下一個日期或這句話結束，免得拿到別件事的時間。
    const rest = text
      .slice(match.index + match[0].length, matches[i + 1]?.index)
      .split(/[。；]/)[0]!
    return [{ at, clock: clockIn(rest), isDone: DONE.test(rest) }]
  })
}

/** 今天的事，用現在幾點算好過了沒，不要留給 Claude 自己猜。 */
const todayLabel = (day: string, clock: Clock | undefined, minute: number | undefined) => {
  if (clock === undefined || minute === undefined) return `${day} 就是今天`
  const state =
    minute < clock.from ? '還沒到' : clock.to !== undefined && minute < clock.to ? '正在進行' : '時間已經過了'
  return `今天 ${clock.text}，${state}`
}

/**
 * 日期到了、但那一行還是之前寫的：考試考完了、截止過了。
 * 更新日期只有日、沒有幾點，所以當天早上改過的行，下午的時間到了也算；
 * 這種只看有寫時間、而且沒寫已經做完的，免得把剛記下的結果當成過時。
 * hasClock 是 false 時（雲端電腦的時區不是使用者的）只比日期。
 */
export const arrived = (text: string, now: number, hasClock = true): string[] => {
  const today = todayOf(now)
  const local = new Date(now)
  const minute = hasClock ? local.getHours() * 60 + local.getMinutes() : undefined

  return linesOf(text).flatMap(line => {
    const updated = updatedAt(line)
    if (updated === undefined) return []
    const due = mentionsIn(line, updated)
      .filter(
        ({ at, clock, isDone }) =>
          at <= today && (at > updated || (at === updated && clock !== undefined && !isDone)),
      )
      .sort((a, b) => a.at - b.at)
    const labels = due
      // 同一天寫了兩次時，留有時間的那個。
      .filter(one => one.clock !== undefined || !due.some(other => other.at === one.at && other.clock))
      .map(({ at, clock }) => {
        const date = new Date(at)
        const day = `${date.getUTCMonth() + 1}/${date.getUTCDate()}`
        return at === today ? todayLabel(day, clock, minute) : day
      })

    return labels.length === 0
      ? []
      : [`- ${titleOf(line) ?? line.trim().slice(0, 40)}（${[...new Set(labels)].join('、')}）`]
  })
}

/** Claude 自己看不到時鐘，不說的話會照目錄把下午的考試講成還沒考。 */
export const clockNote = (now: number): string => {
  const date = new Date(now)
  const two = (value: number) => String(value).padStart(2, '0')
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
  return `【現在時間】${day}（${'日一二三四五六'[date.getDay()]}）${two(date.getHours())}:${two(date.getMinutes())}`
}

export const arrivedNote = (lines: string[]): string =>
  [
    '【這幾件事的日期到了】目錄寫下之後，日期才到，所以那幾行可能已經過時：',
    ...lines,
    '日期或時間過了的，不要再說成還沒發生，也不要叫使用者去準備；結果沒人寫，不要猜。「還沒到」的照常。這次的事會用到時，先查那個 session 或筆記，查不到就說未確認；用不到就不用提。',
    '知道結果後，改那一行和更新日期。',
  ].join('\n')
/** 太久沒更新的那幾行；沒有就回 undefined。 */
export const stale = (
  text: string,
  now: number,
  days: number,
): string | undefined => {
  const old = linesOf(text).filter(line => {
    const at = updatedAt(line)
    return at !== undefined && now - at > days * DAY
  })
  if (old.length === 0) return undefined

  return [
    `【這幾件事超過 ${days} 天沒更新】`,
    // 整份目錄已經附過，有名稱的寫名稱就好。
    ...old.map(line => {
      const title = titleOf(line)
      return title === undefined ? line : `- ${title}`
    }),
    '先處理使用者這次說的事。最後順便問一句：這幾件結束了嗎？',
    '結束的照 skill `shared-index` 的「結束的事」收起來；還在進行的，更新狀態和日期。使用者沒回答就不要動。',
  ].join('\n')
}

/** 封存目錄裡，屬於這個工作資料夾的那幾行（寫成「資料夾：名稱」）。 */
export const archivedFor = (
  archive: string,
  root: string,
  cwd: string,
): string | undefined => {
  const here = slashes(cwd)
  const base = slashes(root)
  // 專案不在共用資料夾旁邊時，用專案自己的資料夾名稱。
  const isBeside = here.toLowerCase().startsWith(`${base.toLowerCase()}/`)
  const parts = (isBeside ? here.slice(base.length + 1) : here).split('/')
  const name = (isBeside ? parts[0] : parts[parts.length - 1]) ?? ''
  const mine = linesOf(archive).filter(line => {
    const told = /資料夾：([^｜|。；]+)/.exec(line)?.[1]
    return told !== undefined && slashes(told.trim()).toLowerCase() === name.toLowerCase()
  })
  if (mine.length === 0) return undefined

  return [
    '【這個資料夾有封存的事】',
    ...mine,
    '使用者如果要繼續做這件事，就把它從「封存」搬回「使用中」，並在目錄補一行；只是問一句就不用搬。',
  ].join('\n')
}
