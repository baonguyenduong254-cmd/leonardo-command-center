# Leonardo Command Center

Leonardo manages local Antigravity profiles, shows provider quotas, and delegates tasks from local chats on Windows.

## Install the plugin

Use Windows with Node.js 22 or later available on your PATH. Run `codex plugin marketplace add baonguyenduong254-cmd/leonardo-command-center`. In the desktop app, open **Plugins**, choose the **Leonardo Command Center** source, and install the plugin. You can also run `codex plugin add leonardo-command-hub@leonardo-local`.

Open the dashboard from a supported desktop app surface, or mention **@Leonardo Command Center** in a local chat and ask to open it. The plugin executes on the Windows device. The app and workspace must support local plugins for the current chat. [Desktop-only plugin support](https://developers.openai.com/plugins/deploy/desktop-only)

## Manage profiles and quota

- In **Profiles**, search by profile or provider, choose an account pool, or select a status filter.
- Select **Sign in** on a profile to open the provider’s own sign-in window. Complete sign-in there, then select **Refresh quotas**.
- Each profile shows the quota remaining and when the provider resets the window, if available. Codex provides live quota. Claude and Copilot use timestamped Antigravity data. Gemini may have no quota data. Copilot and Gemini show whether a local session was found, and the provider verifies it when a task runs.
- Select **Manage** to pause dispatch or set a quota reserve. Leonardo stops assigning work when the tightest quota window is at or below the reserve. A nonzero reserve requires fresh quota data. A reserve of zero allows use up to the provider limit. The reserve applies to assignments from Leonardo.

## Dispatch a task

Open **Dispatch** to write a brief, choose **Work** or **Personal**, and send the request to your chat. You can also mention **@Leonardo Command Center** directly and describe the outcome you want. The chat plans the task, delegates scoped work, and verifies the results.

- **Advisory** uses the brief without attaching a project. Choose an account pool. State which adviser you authorize if you want Claude, Copilot, or Gemini.
- **Read project files** and **Edit project files** use a Codex profile from the pool assigned to a registered project. Edits require your authorization.

To register a project, clone the repository, open `command-center/codex-hub`, and run:

```powershell
.\Register-Project.ps1 -ProjectPath 'D:\Work\MyProject' -Pool company
```

Use `-Pool company` for **Work** or `-Pool personal` for **Personal**. You can authorize advisory providers per project with `-Advisers claude` for Work or `-Advisers copilot,gemini` for Personal. Only authorize providers that can receive the brief.

Leonardo keeps work within the selected account pool. The Windows Codex dispatch lock runs one profile at a time. If an edit is interrupted, check the project before retrying. Project registrations are stored in `%LOCALAPPDATA%\LeonardoCodexDesktopHub\projects.json`, with per-profile settings in the `profile-policies` directory next to it.

## Compatible Antigravity installation

Leonardo reads the profiles of the packaged Antigravity build for Windows. Its plugin configuration is under `%USERPROFILE%\.gemini\config\plugins\codex-hub` and its profile data is under `%LOCALAPPDATA%\LeonardoCodexHub\data`. The Antigravity installer at `Run.bat` in this repository uses a separate profile catalog.

## Build from source

In `command-center`, run `npm ci`, then `node codex-hub/build.mjs --repo`. The GitHub marketplace uses the checked-in build.
