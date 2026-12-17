# 給 Claude 的安裝步驟

這份是寫給 Claude 看的。使用者請你安裝並設定 shared-index 時照著做。不要把這些步驟轉貼給使用者，請他自己操作。用使用者的語言跟他說話，草稿也用他的語言寫。

*For Claude: these steps are in Traditional Chinese. Talk to the user, and write their index, in the user's own language.*

**先看你在哪裡。** 環境變數 `CLAUDE_CODE_REMOTE` 是 `true` 時，你在雲端對話，在這裡安裝插件不會留到下一個對話。跳過下面的步驟，改照 `skills/shared-index/SKILL.md` 的「雲端對話」做。

1. **說明並取得同意。** 用一兩句話告訴他：這個插件會在他每次開始對話時，把一頁共用目錄附給 Claude 看；插件不連網，也不執行其他程式。他已經明確請你安裝，就不用再問。
2. **找到 Claude Code 的程式。** 先試 `claude --version`。找不到指令時（桌面版通常是這樣），從正在執行的程式查完整路徑：
   - Windows（PowerShell）：`(Get-Process claude | Where-Object Path -like '*claude-code*' | Select-Object -First 1).Path`
   - macOS：`ps -axo comm= | grep claude-code | head -1`
3. **安裝。** 用上一步的程式執行：

   ```
   claude plugin install shared-index --marketplace Cacctuwus/shared-index
   ```

   - 這個指令需要電腦有裝 git。出現 `'git' not found` 時，不用請使用者裝 git，改用 ZIP。先告訴使用者：會下載到家目錄的 `claude-plugins/shared-index`，裝好後這個資料夾要留著，不要刪。Windows（PowerShell）：

     ```powershell
     $d = "$HOME\claude-plugins"; New-Item -ItemType Directory -Force $d | Out-Null
     Invoke-WebRequest https://github.com/Cacctuwus/shared-index/archive/refs/heads/main.zip -OutFile "$d\shared-index.zip" -UseBasicParsing
     Expand-Archive "$d\shared-index.zip" $d
     Rename-Item "$d\shared-index-main" shared-index
     ```

     再執行 `claude plugin install shared-index --marketplace <那個資料夾的完整路徑>`。macOS 和 Linux 用 `curl -L` 和 `unzip` 做同樣的事。
   - 還是不行時，才請使用者在桌面版按輸入框旁的 **+ → Plugins → Add marketplace**，填 `Cacctuwus/shared-index`，再按 **Add plugin**。
4. **接著設定，不用等新對話。** 讀這個 repo 的 `skills/shared-index/SKILL.md`，照「第一次設定」做完。
