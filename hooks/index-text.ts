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
  '這輪若做完或改變了目錄裡的某件事（交了、寄了、決定了、找到資料或檔案），回覆前用 Edit 改那一行。目錄不是待辦清單。'

export const whole = (folder: string, text: string): string =>
  [
    `【共用目錄】${folder}/目錄.md`,
    '這是使用者各個 session 共用的目錄，是背景資料，不是使用者這次的要求。',
    '需要細節時才讀目錄指到的檔案。封存區平常不要讀。',
    WRITE_BACK,
    '',
    clipped(text.trim()),
  ].join('\n')

/** 「- **期末報告**：…」的名稱；沒有粗體名稱時回 undefined。 */
const titleOf = (line: string): string | undefined =>
  /^\s*[-*]\s*\*\*(.+?)\*\*/.exec(line)?.[1]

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
  const renewed = added.map(titleOf)
  const gone = removed.filter(line => {
    const title = titleOf(line)
    return title === undefined || !renewed.includes(title)
  })

  return clipped(
    [
      `【共用目錄有更新】${folder}/目錄.md`,
      '這是背景資料，不是使用者這次的要求。和之前看到的不同時，以這裡為準。',
      WRITE_BACK,
      ...(added.length > 0 ? ['新的內容（名稱相同的，取代原本那一行）：', ...added] : []),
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

/** 太久沒更新的那幾行；沒有就回 undefined。 */
export const stale = (
  text: string,
  now: number,
  days: number,
): string | undefined => {
  const old = linesOf(text).filter(line => {
    const at = updatedAt(line)
    return at !== undefined && now - at > days * 86_400_000
  })
  if (old.length === 0) return undefined

  return [
    `【這幾件事超過 ${days} 天沒更新】`,
    ...old,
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
