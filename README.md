# shared-index：讓 Claude Code 的各個對話共用一頁目錄

**中文** | [English](#english)

Claude Code 的記憶是每個專案資料夾各一份。你在 A 專案說過的事，B 專案不知道。這個插件讓所有專案的對話都看得到同一頁目錄：有哪些事在進行、哪天截止、細節放在哪個檔案。

## 適合誰

適合：

- 同時開好幾個專案或課程，常常要把同一件事跟 Claude 再說一次。
- 在一個對話裡改了日期或決定，希望其他對話也知道。

不需要：

- 只有一個專案。用那個專案的 `CLAUDE.md` 就夠了。
- 要共用的內容很少變，例如「一律用中文回覆」。寫在使用者層級的 `~/.claude/CLAUDE.md` 就好。

## 安裝

把這段話貼給 Claude Code：

```
請幫我安裝並設定這個插件：https://github.com/Cacctuwus/shared-index
照裡面的 INSTALL.md 做完，需要我決定的再問我。
```

Claude 會自己安裝、找出你有哪些專案、擬好第一份目錄。你只要按允許，再看一次草稿對不對。

想自己裝的話：

- 桌面版：按輸入框旁的 **+ → Plugins → Add marketplace**，填 `Cacctuwus/shared-index`，再按 **Add plugin**。
- 終端機：`claude plugin install shared-index --marketplace Cacctuwus/shared-index`（電腦要有 git；沒有的話，用上面貼給 Claude 的方式，它會改用 ZIP 安裝）

裝好後說「建立共用目錄」就會開始設定。

## 它做什麼

- **開始對話時**：把 `共用/目錄.md` 附在你的第一句話後面。Claude 看得到，你的畫面不會多東西。
- **對話中途**：別的對話改了目錄，你下一次說話時，Claude 會收到改過的那幾行。自己剛改的不會重複通知。
- **對話太長被壓縮時**：馬上補回目錄和每輪提醒，不用等你下一句話。Claude 工作做到一半被壓縮，也不會忘了你定的規定。
- **日期到了**：某一行寫著 12/20 考試，之後沒人更新，到了那天 Claude 就會知道這行可能過時，不會再說成還沒考。有寫時間的（例如 `12/20 13:00–15:00`），當天也會算好是還沒到、正在進行還是已經過了。
- **現在時間**：Claude 自己看不到時鐘，所以每一句話都附上你電腦的日期和時間，它才不會在晚上還提醒你下午的事。
- **太久沒動的事**：某件事超過 30 天沒更新，Claude 會順便問你結束了沒，最多七天問一次。你不用自己封存對話。
- **收起來**：結束的事可以移到 `共用/封存/`，平常不讀。你又回到那個專案時，Claude 才會收到提醒。這個功能不用也可以。
- **每輪提醒（選用）**：在 `共用/` 放一個 `提醒.md`，寫一兩句每一輪都要記得的話（例如「下結論前先打開原始資料確認」），插件會附在你每一句話後面。沒有這個檔案就不附。因為每輪都送，最多顯示 300 字。
- **一行寫太長時**：Claude 把目錄某一行寫到超過 200 字，會當場收到提醒，把過程搬到筆記，目錄只留現在的狀況。插件不會自己刪減內容。有人改了長的行，別的對話只會收到改過的句子。

目錄由 Claude 寫，你也可以自己改。都是一般文字檔，隨時能打開看。

## 優點和缺點

優點：

- 說過一次的事，別的對話也知道。
- 只有一頁文字檔，看得懂、改得動，不想用了直接刪掉插件，檔案還在。
- 更新時只補改過的那幾行，不會每句話都重送整份。
- 會擋下「整份覆蓋目錄」，避免一個對話蓋掉另一個剛寫的內容。
- 插件本身不連網，也不執行其他程式。

缺點：

- 目錄有沒有更新，要靠 Claude 記得寫。寫錯或忘了寫，別的對話就會看到舊的，所以每一行都要有更新日期。
- 會佔用額度。每個對話開始時都要讀一次目錄，目錄越長佔越多。建議 60 行以內，超過 12,000 字的部分不會顯示。
- 「日期到了」只看得懂 `12/20`、`12月20日`、`2026-12-20` 這類寫法，而且那一行要有更新日期。時間要寫成 24 小時制的 `13:00`。它只知道時間過了，不知道結果。
- 只在你送出訊息時檢查更新。Claude 正在做一件長工作的中途不會知道。
- 用指令或編輯器直接改檔案，不會被「整份覆蓋」的保護擋下。
- 不會在不同電腦之間同步。需要的話，把共用資料夾放進雲端硬碟，再到設定填位置；兩台電腦不要同時改。
- 還很新。目前只在一台 Windows 電腦的 Claude Code 桌面版（2.1.347）上實際使用過，macOS 和 Linux 沒有測過。

## 雲端對話（claude.ai/code）能用嗎

可以，但功能比較少。雲端的每個對話都是全新的電腦，看不到你電腦裡的資料夾，插件也不一定會載入。所以雲端的做法是把目錄放進 repo，在 `CLAUDE.md` 加一段話叫 Claude 去讀，**不用裝插件**。在雲端對話裡貼這段話就會設定：

```
請照 https://github.com/Cacctuwus/shared-index 裡 skills/shared-index/SKILL.md 的「雲端對話」，幫這個 repo 設定共用目錄。
```

| | 自己的電腦 | 雲端 |
|---|---|---|
| 開始對話時看到目錄 | 自動 | 由 Claude 依 `CLAUDE.md` 去讀 |
| 別的對話改了，中途收到更新 | 會 | 不會，要合併後開新對話 |
| 不同專案共用 | 可以 | 只限同一個 repo |
| 問太久沒動的事 | 會 | 不會 |

公開的 repo 誰都看得到，不要把私人的事寫進目錄。

這個雲端做法還沒有在真的雲端對話裡測過。

## 設定

兩項都可以不管。要改的話，直接請 Claude 幫你改，改完重新開啟 Claude Code。

- **共用資料夾的位置**：留空時，從專案資料夾往上找 `共用/目錄.md`。專案散在不同地方時，才填完整路徑。
- **幾天沒更新就問你結束了沒**：預設 30，填 0 就不問。

## 隱私

- 插件自動讀的只有共用資料夾裡的 `目錄.md`、`提醒.md` 和 `封存/目錄.md`，另外在 Claude Code 自己的設定資料夾記下「問過了沒」。
- 第一次設定時，Claude 會先說明要看哪些資料夾和筆記，你同意後才看。
- 讀到的內容會跟著對話送給 Claude，和你平常打字一樣。
- 不要把密碼、個資或學生資料寫進目錄，因為每個對話都看得到。

## 測試

這個 repo 裡的範例和測試內容（課程、計畫、日期、路徑）都是虛構的。

`claude plugin test <這個資料夾>`

## 授權

[MIT](LICENSE)

---

## English

**shared-index gives all your Claude Code sessions the same one-page index of what you are working on.**

Claude Code keeps a separate memory for each project folder, so what you tell it in project A is unknown in project B. This plugin lets sessions in every project see one shared page: what is in progress, what is due when, and which file has the details.

### What it does

- **When a session starts**, it attaches the index to your first message. Claude sees it; nothing extra shows on your screen.
- **During a session**, if another session changed the index, Claude gets only the changed lines with your next message.
- **When a long conversation is compacted**, the index and the per-turn reminder are attached again right away, even in the middle of a task.
- **When a date in a line arrives** and nobody has updated the line since, Claude is told that it may be out of date, so it does not describe a past exam or deadline as still to come. If the line also gives a time, such as `12/20 13:00–15:00`, the plugin works out whether it is still ahead, under way or over on the day itself. Write dates as `12/20` (month/day) or `2026-12-20`, and times in 24-hour form.
- **The current date and time** on your computer go with every message, because Claude cannot see a clock and might otherwise remind you in the evening about something that was due that afternoon. This is left out in cloud sessions, where the time zone may not be yours.
- **When an item has not been updated for 30 days**, Claude asks whether it is finished, at most once every seven days.
- **Finished items** can move to an archive that is not normally read. Claude is reminded of them when you return to that project.
- **Per-turn reminder (optional)**: put one or two sentences in `共用/提醒.md` ("shared/reminder.md"), such as "open the original source before drawing a conclusion", and the plugin attaches them to every message you send. With no such file, nothing is attached. Because it is sent every turn, only the first 300 characters are shown.
- **When Claude makes a line longer than 200 characters**, it is told to move the history into a separate note and keep only the current state in the index. The plugin never cuts the text itself. When a long line changes, other sessions get only the changed sentences (split at 。 and ；).

The index is a plain text file, `共用/目錄.md` ("shared/index.md"). Claude writes it, and you can edit it too.

### Who it is for

It helps if you work on several projects or courses at once and keep repeating the same facts to Claude. You do not need it for a single project (use that project's `CLAUDE.md`) or for preferences that rarely change (use `~/.claude/CLAUDE.md`).

### Install

Paste this into Claude Code:

```
Please install and set up this plugin: https://github.com/Cacctuwus/shared-index
Follow its INSTALL.md, talk to me in English, and only ask me when a decision is mine to make.
```

Claude installs it, finds your projects and drafts the first index. You approve the permission prompts and check the draft once.

To install it yourself, run `claude plugin install shared-index --marketplace Cacctuwus/shared-index`. In the desktop app, use **+ → Plugins → Add marketplace**, enter `Cacctuwus/shared-index`, then choose **Add plugin**. The command needs git on your computer. Without git, use the paste-in prompt above, and Claude will install from a ZIP file instead.

### Limits

- The plugin's own messages to Claude, its settings and its file names are in Traditional Chinese. Your index can be in any language, but end each dated line with `（更新 YYYY-MM-DD）` ("updated"), because that is how the plugin finds old items.
- The index is only as current as what Claude writes in it.
- It uses some of your usage allowance, because each session reads the index once. Keep it under about 60 lines; anything past 12,000 characters is not shown.
- It does not sync between computers.
- In cloud sessions (claude.ai/code) the plugin may not load. The alternative is to keep the index in the repository and have `CLAUDE.md` point to it. This has not been tested in a real cloud session.
- It has only been used on one Windows computer, with the Claude Code desktop app (2.1.347). macOS and Linux are untested.

### Privacy

The plugin makes no network requests and runs no other programs. It reads only the index, the optional reminder file and the archive index, and stores whether it has already asked you something. What it reads goes to Claude as part of your conversation, so keep passwords and personal data out of the index.

All examples and test data in this repository (courses, projects, dates, paths) are made up.

License: [MIT](LICENSE)
