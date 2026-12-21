import type { EngineInterface, Register } from 'claude-code'

import {
  archivedFor,
  changes,
  chosenFolders,
  CLOUD_NOTE,
  daysFrom,
  edited,
  foldersAbove,
  plain,
  reminder,
  REMINDER_FILE,
  SETUP_OFFER,
  slashes,
  stale,
  whole,
} from './index-text'

type Found = { folder: string; text: string }

const DAY = 86_400_000

/** 隔幾天才再問一次「這些事結束了嗎」。 */
const ASK_EVERY_DAYS = 7

/** 這些訊息不是使用者打的，不拿來問使用者問題。 */
const NOT_A_PERSON = [
  'peer',
  'peer-send-message',
  'scheduled-trigger',
  'task-notification',
  'plugin',
  'coordinator',
  'observer',
  'observer-activity',
  'projects-relay',
]

/** 桌面版的排程和其他 session 送來的訊息，來源和使用者打字一樣，只能看開頭。 */
const NOT_TYPED =
  /^\s*(<(scheduled-task|side-sessions-event|ci-monitor-event|cross-session-message)\b|Another Claude session sent|Background \(from the session)/

const readOrNothing = ($: EngineInterface, path: string) =>
  $.fs.read(path).then(plain, () => undefined)

const indexPaths = (root: string, chosen: string): string[] =>
  chosen !== ''
    ? chosenFolders(chosen)
    : foldersAbove(root).map(folder => `${folder}/共用`)

const find = async (
  $: EngineInterface,
  folders: string[],
): Promise<Found | undefined> => {
  for (const folder of folders) {
    const text = await readOrNothing($, `${folder}/目錄.md`)
    if (text !== undefined) return { folder, text }
  }

  return undefined
}

/** 檔案在，只是這次讀不到（例如雲端硬碟正在同步）。 */
const isUnreadable = async ($: EngineInterface, folders: string[]) => {
  for (const folder of folders) {
    if (await $.fs.exists(`${folder}/目錄.md`).catch(() => false)) return true
  }

  return false
}

/** 雲端對話：每次都是全新的電腦，檔案和「問過了沒」都不會留到下一個對話。 */
const isInCloud = ($: EngineInterface) =>
  $.env.get('CLAUDE_CODE_REMOTE').then(value => value === 'true', () => false)

export const register: Register = (on, options) => {
  const chosen = typeof options.folder === 'string' ? options.folder.trim() : ''
  const staleDays = daysFrom(options.staleDays)

  // 這個 session 上次看到的目錄。undefined 表示還沒看過。
  let seen: Found | undefined
  // 這段對話已經檢查過有沒有太久沒動的事。
  let isStaleChecked = false
  // 這一輪問了使用者什麼。成功回答之後才記下來，不然下次再問。
  let asking: { key: string; value: unknown } | undefined

  const forgetAsking = () => {
    asking = undefined
    isStaleChecked = false
  }

  // 開新對話、恢復、清空、壓縮之後，上下文裡可能已經沒有目錄，所以重新給一次。
  on('classic.SessionStart', ($, e, next) => {
    seen = undefined
    isStaleChecked = false
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    // 用專案資料夾，不用 cwd：Claude 在指令裡切換資料夾時，cwd 會跟著跑掉。
    const root = await $.session.root()
    const folders = indexPaths(root, chosen)
    const found = await find($, folders)
    // 別人寫到一半時可能讀到空的，等下次再看。
    const isBlank = found !== undefined && found.text.trim() === ''
    const isCloud = await isInCloud($)
    // 雲端記不住問過了沒，每個新對話都會再問，所以乾脆不問。
    // Claude 還在忙的時候插話，分不出是哪一輪回答的，也不問。
    const canAsk =
      !isCloud &&
      !NOT_A_PERSON.includes(e.origin.kind) &&
      !NOT_TYPED.test(e.text) &&
      e.turnId === undefined &&
      asking === undefined
    const notes: string[] = []

    if (found === undefined) {
      // 剛裝好、還沒有目錄：整台電腦只問一次要不要設定。
      if (!canAsk || seen !== undefined) return next(e)
      if ((await $.store.get('setupOffered')) === true) return next(e)
      if (await isUnreadable($, folders)) return next(e)
      asking = { key: 'setupOffered', value: true }
      notes.push(SETUP_OFFER)
    } else if (isBlank) {
      return next(e)
    } else if (seen === undefined || seen.folder !== found.folder) {
      notes.push(whole(found.folder, found.text))
      if (isCloud) notes.push(CLOUD_NOTE)
      // 已經有目錄的人，之後在別的資料夾開對話，也不用再問要不要設定。
      await $.store.set('setupOffered', true)

      const archive = await readOrNothing($, `${found.folder}/封存/目錄.md`)
      const top = found.folder.slice(0, found.folder.lastIndexOf('/'))
      const mine = archive && archivedFor(archive, top, root)
      if (mine) notes.push(mine)
    } else if (found.text !== seen.text) {
      const update = changes(found.folder, seen.text, found.text)
      if (update !== undefined) notes.push(update)
    }

    if (found !== undefined && canAsk && !isStaleChecked && staleDays > 0) {
      isStaleChecked = true
      const now = await $.clock.now()
      const key = `staleAsked:${found.folder}`
      const askedAt = Number((await $.store.get(key)) ?? 0)
      const old = stale(found.text, now, staleDays)
      if (old !== undefined && now - askedAt >= ASK_EVERY_DAYS * DAY) {
        asking = { key, value: now }
        notes.push(old)
      }
    }

    // 每輪都要記得的一兩句話（例如工作態度），放在最後。
    if (found !== undefined) {
      const text = await readOrNothing($, `${found.folder}/${REMINDER_FILE}`)
      const line = text && reminder(text)
      if (line) notes.push(line)
    }

    const isAskingNow = canAsk && asking !== undefined
    const result = await next(
      notes.length === 0 ? e : { ...e, context: [...(e.context ?? []), ...notes] },
    )
    if (result.drop !== undefined) {
      if (isAskingNow) forgetAsking()
    } else if (found !== undefined) {
      seen = found
    }

    return result
  })

  // 有成功回答才算問過；沒登入或中斷的那次不算，下次再問。
  on('turn.complete', async ($, e, next) => {
    if (asking !== undefined && e.agentId === undefined) {
      const { key, value } = asking
      if (e.reason === 'answer') {
        asking = undefined
        await $.store.set(key, value)
      } else {
        forgetAsking()
      }
    }

    return next(e)
  })

  // 整份覆蓋會蓋掉別的 session 剛寫的內容，所以已經有的目錄只能改其中幾行。
  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const found = await find($, indexPaths(await $.session.root(), chosen))
    const isIndex =
      found !== undefined &&
      found.text.trim() !== '' &&
      slashes(e.file_path).toLowerCase() === `${found.folder}/目錄.md`.toLowerCase()

    return isIndex
      ? { deny: '別的 session 可能剛改過共用目錄。請重新讀一次，再用 Edit 只改要改的那幾行。' }
      : next(e)
  })

  // 這個 session 自己改的那幾行，Claude 已經知道，下一句話就不用再告訴它。
  // 只把同一個修改套到「上次看到的」上面，所以別的 session 同時改的仍然會通知。
  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const result = await next(e)
    const isMine =
      seen !== undefined &&
      e.agentId === undefined &&
      result.deny === undefined &&
      result.isError !== true &&
      slashes(e.file_path).toLowerCase() === `${seen.folder}/目錄.md`.toLowerCase()

    if (isMine && seen !== undefined) {
      seen = {
        folder: seen.folder,
        text: edited(seen.text, e.old_string, e.new_string, e.replace_all === true),
      }
    }

    return result
  })
}
